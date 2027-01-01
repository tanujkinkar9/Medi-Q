const test = require('node:test')
const assert = require('node:assert/strict')
const jwt = require('jsonwebtoken')
const mongoose = require('mongoose')
const { MongoMemoryReplSet } = require('mongodb-memory-server')
const request = require('supertest')
const { app } = require('../index')
const { backfillActiveQueuePhones } = require('../scripts/backfillActiveQueuePhones')
const Clinic = require('../models/Clinic')
const Queue = require('../models/Queue')
const QueueCounter = require('../models/QueueCounter')
const User = require('../models/User')
const { getServiceDate } = require('../utils/queue')

test('active phone numbers are unique per clinic and day, with confirmed staff override', {
    timeout: 60000
}, async (t) => {
    const replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } })
    const originalJwtSecret = process.env.JWT_SECRET
    process.env.JWT_SECRET = 'queue-integration-test-secret'
    await mongoose.connect(replicaSet.getUri())
    t.after(async () => {
        await mongoose.disconnect()
        await replicaSet.stop()
        if (originalJwtSecret === undefined) {
            delete process.env.JWT_SECRET
        } else {
            process.env.JWT_SECRET = originalJwtSecret
        }
    })
    await Promise.all([
        Clinic.createIndexes(),
        Queue.createIndexes(),
        QueueCounter.createIndexes(),
        User.createIndexes()
    ])

    const clinic = await Clinic.create({
        name: 'Queue Integration Clinic',
        slug: 'queue-integration-clinic',
        timezone: 'UTC'
    })
    const secondClinic = await Clinic.create({
        name: 'Other Queue Clinic',
        slug: 'other-queue-clinic',
        timezone: 'UTC'
    })
    assert.equal(clinic.averageConsultationMinutes, 15)
    assert.equal(secondClinic.averageConsultationMinutes, 15)
    const serviceDate = getServiceDate(clinic.timezone)
    const joinUrl = `/api/clinics/${clinic.slug}/queue`
    await Queue.create([
        {
            clinicId: clinic._id,
            serviceDate,
            name: 'Legacy First Patient',
            phone: '+1 (415) 555-0140',
            token: 'MQ-700',
            status: 'waiting'
        },
        {
            clinicId: clinic._id,
            serviceDate,
            name: 'Legacy Second Patient',
            phone: '14155550140',
            token: 'MQ-701',
            status: 'waiting'
        }
    ])
    await backfillActiveQueuePhones(Queue)
    assert.equal(await Queue.countDocuments({
        clinicId: clinic._id,
        serviceDate,
        normalizedPhone: '14155550140'
    }), 2)
    const legacyDuplicate = await request(app)
        .post(joinUrl)
        .send({ name: 'New Patient', phone: '14155550140' })
    assert.equal(legacyDuplicate.status, 409)
    await Queue.updateMany({
        clinicId: clinic._id,
        serviceDate,
        normalizedPhone: '14155550140'
    }, { $set: { status: 'done' } })

    const previousServiceDate = new Date(`${serviceDate}T00:00:00.000Z`)
    previousServiceDate.setUTCDate(previousServiceDate.getUTCDate() - 1)
    await Queue.create({
        clinicId: clinic._id,
        serviceDate: previousServiceDate.toISOString().slice(0, 10),
        name: 'Previous Day Patient',
        phone: '14155550150',
        normalizedPhone: '14155550150',
        phoneUniqueKey: '14155550150',
        token: 'MQ-699',
        status: 'waiting'
    })
    const nextDayJoin = await request(app)
        .post(joinUrl)
        .send({ name: 'Today Patient', phone: '+1 (415) 555-0150' })
    assert.equal(nextDayJoin.status, 201)
    await Queue.updateMany({
        clinicId: clinic._id,
        serviceDate,
        normalizedPhone: '14155550150'
    }, { $set: { status: 'done' } })

    const parallelJoins = await Promise.all([
        request(app).post(joinUrl).send({
            name: 'First Patient',
            phone: '+1 (415) 555-0130'
        }),
        request(app).post(joinUrl).send({
            name: 'Second Patient',
            phone: '14155550130'
        })
    ])

    assert.deepEqual(parallelJoins.map(({ status }) => status).sort(), [201, 409])
    const duplicateResponse = parallelJoins.find(({ status }) => status === 409)
    assert.deepEqual(Object.keys(duplicateResponse.body), ['message'])
    assert.doesNotMatch(JSON.stringify(duplicateResponse.body), /MQ-\d|First Patient|Second Patient|14155550130/)
    assert.equal(await Queue.countDocuments({
        clinicId: clinic._id,
        serviceDate,
        normalizedPhone: '14155550130',
        status: { $in: ['waiting', 'in-consultation'] }
    }), 1)

    const sameNumberOtherClinic = await request(app)
        .post(`/api/clinics/${secondClinic.slug}/queue`)
        .send({ name: 'Other Clinic Patient', phone: '14155550130' })
    assert.equal(sameNumberOtherClinic.status, 201)

    const staff = await User.create({
        name: 'Clinic Receptionist',
        email: 'queue-receptionist@example.com',
        password: 'not-used-by-token-test',
        role: 'receptionist',
        clinicId: clinic._id
    })
    const authCookie = `token=${jwt.sign(
        { id: staff._id.toString(), role: staff.role },
        process.env.JWT_SECRET,
        { algorithm: 'HS256' }
    )}`
    const clinicAdmin = await User.create({
        name: 'Clinic Administrator',
        email: 'queue-admin@example.com',
        password: 'not-used-by-token-test',
        role: 'clinic-admin',
        clinicId: clinic._id
    })
    const adminAuthCookie = `token=${jwt.sign(
        { id: clinicAdmin._id.toString(), role: clinicAdmin.role },
        process.env.JWT_SECRET,
        { algorithm: 'HS256' }
    )}`
    const walkInUrl = '/api/queue/walk-in'
    const unconfirmedWalkIn = await request(app)
        .post(walkInUrl)
        .set('Cookie', authCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Walk-in Patient', phone: '+1 (415) 555-0130' })
    assert.equal(unconfirmedWalkIn.status, 409)
    assert.equal(unconfirmedWalkIn.body.confirmationRequired, true)
    assert.doesNotMatch(JSON.stringify(unconfirmedWalkIn.body), /MQ-\d|First Patient|Second Patient/)

    const confirmedWalkIn = await request(app)
        .post(walkInUrl)
        .set('Cookie', authCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
            name: 'Walk-in Patient',
            phone: '+1 (415) 555-0130',
            confirmDuplicate: true
        })
    assert.equal(confirmedWalkIn.status, 201)
    assert.equal(confirmedWalkIn.body.queueEntry.normalizedPhone, '14155550130')
    assert.equal(confirmedWalkIn.body.queueEntry.phoneUniqueKey, undefined)

    const confirmedWalkInWithoutDuplicate = await request(app)
        .post(walkInUrl)
        .set('Cookie', authCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
            name: 'Another Walk-in Patient',
            phone: '4155550160',
            confirmDuplicate: true
        })
    assert.equal(confirmedWalkInWithoutDuplicate.status, 201)
    assert.equal(confirmedWalkInWithoutDuplicate.body.queueEntry.phoneUniqueKey, '4155550160')

    await Queue.updateMany({
        clinicId: clinic._id,
        serviceDate,
        normalizedPhone: '14155550130'
    }, { $set: { status: 'done' } })
    await Queue.updateMany({
        clinicId: clinic._id,
        serviceDate,
        normalizedPhone: '4155550160'
    }, { $set: { status: 'done' } })
    const rejoinedAfterCompletion = await request(app)
        .post(joinUrl)
        .send({ name: 'First Patient', phone: '+14155550130' })
    assert.equal(rejoinedAfterCompletion.status, 201)

    const updatedSettings = await request(app)
        .patch('/api/admin/clinic/settings')
        .set('Cookie', adminAuthCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ averageConsultationMinutes: 11 })
    assert.equal(updatedSettings.status, 200)
    assert.equal(updatedSettings.body.averageConsultationMinutes, 11)
    const retrievedSettings = await request(app)
        .get('/api/admin/clinic/settings')
        .set('Cookie', adminAuthCookie)
    assert.equal(retrievedSettings.status, 200)
    assert.equal(retrievedSettings.body.averageConsultationMinutes, 11)
    const invalidSettings = await request(app)
        .patch('/api/admin/clinic/settings')
        .set('Cookie', adminAuthCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ averageConsultationMinutes: 10 })
    assert.equal(invalidSettings.status, 400)

    await Queue.updateMany({
        clinicId: clinic._id,
        serviceDate,
        normalizedPhone: '14155550130'
    }, { $set: { status: 'done' } })
    const baseTime = Date.now() + 10000
    await Queue.create([
        {
            clinicId: clinic._id,
            serviceDate,
            name: 'Consulting Patient',
            phone: '4155550131',
            normalizedPhone: '4155550131',
            phoneUniqueKey: '4155550131',
            token: 'MQ-900',
            status: 'in-consultation',
            createdAt: new Date(baseTime - 3000)
        },
        {
            clinicId: clinic._id,
            serviceDate,
            name: 'Waiting Patient',
            phone: '4155550132',
            normalizedPhone: '4155550132',
            phoneUniqueKey: '4155550132',
            token: 'MQ-901',
            status: 'waiting',
            createdAt: new Date(baseTime - 2000)
        },
        {
            clinicId: clinic._id,
            serviceDate,
            name: 'Status Patient',
            phone: '4155550133',
            normalizedPhone: '4155550133',
            phoneUniqueKey: '4155550133',
            token: 'MQ-902',
            status: 'waiting',
            createdAt: new Date(baseTime - 1000)
        }
    ])

    const publicQueue = await request(app).get(`/api/clinics/${clinic.slug}/queue`)
    assert.equal(publicQueue.status, 200)
    assert.deepEqual(publicQueue.body.queue.map((entry) => entry.estimatedWaitMinutes), [0, 11, 22])
    const patientStatus = await request(app)
        .get(`/api/clinics/${clinic.slug}/queue/MQ-902`)
    assert.equal(patientStatus.status, 200)
    assert.equal(patientStatus.body.estimatedWaitMinutes, 22)
    assert.equal(patientStatus.body.averageConsultationMinutes, 11)
    const staffQueue = await request(app)
        .get('/api/queue/staff')
        .set('Cookie', authCookie)
    assert.equal(staffQueue.status, 200)
    assert.deepEqual(staffQueue.body.map((entry) => entry.estimatedWaitMinutes), [0, 11, 22])
})
