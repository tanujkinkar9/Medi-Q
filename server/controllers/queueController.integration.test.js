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
    await Clinic.create({
        name: 'Suspended Queue Clinic',
        slug: 'suspended-queue-clinic',
        status: 'suspended'
    })
    assert.equal(clinic.averageConsultationMinutes, 15)
    assert.equal(secondClinic.averageConsultationMinutes, 15)
    const publicClinics = await request(app).get('/api/clinics/public')
    assert.equal(publicClinics.status, 200)
    assert.deepEqual(publicClinics.body.clinics.map(({ slug }) => slug), [
        'other-queue-clinic',
        'queue-integration-clinic'
    ])
    assert.deepEqual(Object.keys(publicClinics.body.clinics[0]).sort(), ['name', 'slug'])
    let clinicListThrottled
    for (let attempt = 0; attempt < 60; attempt += 1) {
        clinicListThrottled = await request(app).get('/api/clinics/public')
    }
    assert.equal(clinicListThrottled.status, 429)
    const serviceDate = getServiceDate(clinic.timezone)
    const joinUrl = `/api/clinics/${clinic.slug}/queue`
    await Queue.create([
        {
            clinicId: clinic._id,
            serviceDate,
            name: 'Legacy First Patient',
            phone: '98765 43210',
            token: 'MQ-700',
            status: 'waiting'
        },
        {
            clinicId: clinic._id,
            serviceDate,
            name: 'Legacy Second Patient',
            phone: '9876543210',
            token: 'MQ-701',
            status: 'waiting'
        }
    ])
    await backfillActiveQueuePhones(Queue)
    assert.equal(await Queue.countDocuments({
        clinicId: clinic._id,
        serviceDate,
        normalizedPhone: '9876543210'
    }), 2)
    const legacyDuplicate = await request(app)
        .post(joinUrl)
        .send({ name: 'New Patient', phone: '9876543210' })
    assert.equal(legacyDuplicate.status, 409)
    await Queue.updateMany({
        clinicId: clinic._id,
        serviceDate,
        normalizedPhone: '9876543210'
    }, { $set: { status: 'done' } })

    const previousServiceDate = new Date(`${serviceDate}T00:00:00.000Z`)
    previousServiceDate.setUTCDate(previousServiceDate.getUTCDate() - 1)
    await Queue.create({
        clinicId: clinic._id,
        serviceDate: previousServiceDate.toISOString().slice(0, 10),
        name: 'Previous Day Patient',
        phone: '9876543215',
        normalizedPhone: '9876543215',
        phoneUniqueKey: '9876543215',
        token: 'MQ-699',
        status: 'waiting'
    })
    const nextDayJoin = await request(app)
        .post(joinUrl)
        .send({ name: 'Today Patient', phone: '9876543215' })
    assert.equal(nextDayJoin.status, 201)
    await Queue.updateMany({
        clinicId: clinic._id,
        serviceDate,
        normalizedPhone: '9876543215'
    }, { $set: { status: 'done' } })

    const parallelJoins = await Promise.all([
        request(app).post(joinUrl).send({
            name: 'First Patient',
            phone: '9876543211'
        }),
        request(app).post(joinUrl).send({
            name: 'Second Patient',
            phone: '9876543211'
        })
    ])

    assert.deepEqual(parallelJoins.map(({ status }) => status).sort(), [201, 409])
    const duplicateResponse = parallelJoins.find(({ status }) => status === 409)
    assert.deepEqual(Object.keys(duplicateResponse.body), ['message'])
    assert.doesNotMatch(JSON.stringify(duplicateResponse.body), /MQ-\d|First Patient|Second Patient|9876543211/)
    assert.equal(await Queue.countDocuments({
        clinicId: clinic._id,
        serviceDate,
        normalizedPhone: '9876543211',
        status: { $in: ['waiting', 'in-consultation'] }
    }), 1)

    const sameNumberOtherClinic = await request(app)
        .post(`/api/clinics/${secondClinic.slug}/queue`)
        .send({ name: 'Other Clinic Patient', phone: '9876543211' })
    assert.equal(sameNumberOtherClinic.status, 201)
    for (const phone of ['987654321', '98765432100', '98765abc10']) {
        const invalidPatientPhone = await request(app)
            .post(joinUrl)
            .send({ name: 'Invalid Phone Patient', phone })
        assert.equal(invalidPatientPhone.status, 400)
        assert.match(invalidPatientPhone.body.message, /exactly 10 digits and start with 6-9/i)
    }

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
    const doctor = await User.create({
        name: 'Clinic Doctor',
        email: 'queue-doctor@example.com',
        password: 'not-used-by-token-test',
        role: 'doctor',
        clinicId: clinic._id
    })
    const secondDoctor = await User.create({
        name: 'Second Clinic Doctor',
        email: 'queue-doctor-two@example.com',
        password: 'not-used-by-token-test',
        role: 'doctor',
        clinicId: clinic._id
    })
    const doctorAuthCookie = `token=${jwt.sign(
        { id: doctor._id.toString(), role: doctor.role },
        process.env.JWT_SECRET,
        { algorithm: 'HS256' }
    )}`
    const adminAuthCookie = `token=${jwt.sign(
        { id: clinicAdmin._id.toString(), role: clinicAdmin.role },
        process.env.JWT_SECRET,
        { algorithm: 'HS256' }
    )}`
    const breakStart = await request(app)
        .post('/api/queue/break')
        .set('Cookie', doctorAuthCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ durationMinutes: 15 })
    assert.equal(breakStart.status, 200)
    assert.ok(Math.abs(
        new Date(breakStart.body.breakUntil).getTime() - Date.now() - 15 * 60000
    ) < 2000)
    assert.equal((await User.findById(doctor._id).lean()).breakUntil.getTime(),
        new Date(breakStart.body.breakUntil).getTime())
    const oneOfTwoDoctorsOnBreak = await request(app)
        .get(`/api/clinics/${clinic.slug}/queue`)
    assert.equal(oneOfTwoDoctorsOnBreak.body.clinicBreakUntil, null)
    const endedEarly = await request(app)
        .delete('/api/queue/break')
        .set('Cookie', doctorAuthCookie)
        .set('Origin', 'http://localhost:5173')
    assert.equal(endedEarly.status, 200)
    assert.equal(endedEarly.body.breakUntil, null)
    assert.equal((await User.findById(doctor._id).lean()).breakUntil, null)
    for (const durationMinutes of [0, 181, 1.5]) {
        const invalidBreak = await request(app)
            .post('/api/queue/break')
            .set('Cookie', doctorAuthCookie)
            .set('Origin', 'http://localhost:5173')
            .send({ durationMinutes })
        assert.equal(invalidBreak.status, 400)
    }
    const walkInUrl = '/api/queue/walk-in'
    const unconfirmedWalkIn = await request(app)
        .post(walkInUrl)
        .set('Cookie', authCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Walk-in Patient', phone: '9876543211' })
    assert.equal(unconfirmedWalkIn.status, 409)
    assert.equal(unconfirmedWalkIn.body.confirmationRequired, true)
    assert.doesNotMatch(JSON.stringify(unconfirmedWalkIn.body), /MQ-\d|First Patient|Second Patient/)

    const confirmedWalkIn = await request(app)
        .post(walkInUrl)
        .set('Cookie', authCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
            name: 'Walk-in Patient',
            phone: '9876543211',
            confirmDuplicate: true
        })
    assert.equal(confirmedWalkIn.status, 201)
    assert.equal(confirmedWalkIn.body.queueEntry.normalizedPhone, '9876543211')
    assert.equal(confirmedWalkIn.body.queueEntry.phoneUniqueKey, undefined)

    const confirmedWalkInWithoutDuplicate = await request(app)
        .post(walkInUrl)
        .set('Cookie', authCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
            name: 'Another Walk-in Patient',
            phone: '6876543212',
            confirmDuplicate: true
        })
    assert.equal(confirmedWalkInWithoutDuplicate.status, 201)
    assert.equal(confirmedWalkInWithoutDuplicate.body.queueEntry.phoneUniqueKey, '6876543212')

    const invalidWalkInPhone = await request(app)
        .post(walkInUrl)
        .set('Cookie', authCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Invalid Walk-in Patient', phone: '98765abc10' })
    assert.equal(invalidWalkInPhone.status, 400)
    assert.match(invalidWalkInPhone.body.message, /exactly 10 digits and start with 6-9/i)

    await Queue.updateMany({
        clinicId: clinic._id,
        serviceDate,
        normalizedPhone: '9876543211'
    }, { $set: { status: 'done' } })
    await Queue.updateMany({
        clinicId: clinic._id,
        serviceDate,
        normalizedPhone: '6876543212'
    }, { $set: { status: 'done' } })
    const rejoinedAfterCompletion = await request(app)
        .post(joinUrl)
        .send({ name: 'First Patient', phone: '9876543211' })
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

    const firstBreakUntil = new Date(Date.now() + 30 * 60000)
    const secondBreakUntil = new Date(Date.now() + 10 * 60000)
    await User.updateOne({ _id: doctor._id }, { $set: { breakUntil: firstBreakUntil } })
    await User.updateOne({ _id: secondDoctor._id }, { $set: { breakUntil: secondBreakUntil } })
    const bothDoctorsOnBreak = await request(app)
        .get(`/api/clinics/${clinic.slug}/queue`)
    assert.equal(new Date(bothDoctorsOnBreak.body.clinicBreakUntil).getTime(),
        secondBreakUntil.getTime())
    await User.updateOne({ _id: doctor._id }, { $unset: { breakUntil: 1 } })
    await User.updateOne({ _id: secondDoctor._id }, { $unset: { breakUntil: 1 } })

    await User.updateOne({ _id: doctor._id }, {
        $set: { breakUntil: new Date(Date.now() + 5 * 60000) }
    })
    const calledNext = await request(app)
        .post('/api/queue/next')
        .set('Cookie', doctorAuthCookie)
        .set('Origin', 'http://localhost:5173')
    assert.equal(calledNext.status, 200)
    assert.equal(calledNext.body.queueEntry.consultationDoctorId, doctor._id.toString())
    assert.equal((await User.findById(doctor._id).lean()).breakUntil, null)
    const completedCalledNext = await request(app)
        .patch(`/api/queue/${calledNext.body.queueEntry._id}/status`)
        .set('Cookie', doctorAuthCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ status: 'done' })
    assert.equal(completedCalledNext.status, 200)

    await Queue.updateMany({
        clinicId: clinic._id,
        serviceDate,
        normalizedPhone: '9876543211'
    }, { $set: { status: 'done' } })
    const baseTime = Date.now() + 10000
    await Queue.create([
        {
            clinicId: clinic._id,
            serviceDate,
            name: 'Consulting Patient',
            phone: '6876543213',
            normalizedPhone: '6876543213',
            phoneUniqueKey: '6876543213',
            token: 'MQ-900',
            status: 'in-consultation',
            createdAt: new Date(baseTime - 3000),
            consultationStartedAt: new Date(Date.now() - 10 * 60000),
            consultationDoctorId: doctor._id
        },
        {
            clinicId: clinic._id,
            serviceDate,
            name: 'Waiting Patient',
            phone: '6876543214',
            normalizedPhone: '6876543214',
            phoneUniqueKey: '6876543214',
            token: 'MQ-901',
            status: 'waiting',
            createdAt: new Date(baseTime - 2000)
        },
        {
            clinicId: clinic._id,
            serviceDate,
            name: 'Status Patient',
            phone: '6876543215',
            normalizedPhone: '6876543215',
            phoneUniqueKey: '6876543215',
            token: 'MQ-902',
            status: 'waiting',
            createdAt: new Date(baseTime - 1000)
        }
    ])

    const secondDoctorBreak = await request(app)
        .post('/api/queue/break')
        .set('Cookie', `token=${jwt.sign(
            { id: secondDoctor._id.toString(), role: secondDoctor.role },
            process.env.JWT_SECRET,
            { algorithm: 'HS256' }
        )}`)
        .set('Origin', 'http://localhost:5173')
        .send({ durationMinutes: 10 })
    assert.equal(secondDoctorBreak.status, 200)
    const ownConsultationBreak = await request(app)
        .post('/api/queue/break')
        .set('Cookie', doctorAuthCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ durationMinutes: 15 })
    assert.equal(ownConsultationBreak.status, 409)

    const publicQueue = await request(app).get(`/api/clinics/${clinic.slug}/queue`)
    assert.equal(publicQueue.status, 200)
    assert.equal(publicQueue.body.clinicBreakUntil, null)
    assert.deepEqual(publicQueue.body.queue.map((entry) => entry.estimatedWaitMinutes), [0, 1, 12])
    assert.equal(publicQueue.body.queue[0].consultationRemainingMinutes, 1)
    assert.equal(publicQueue.body.queue[0].consultationStartedAt, undefined)
    const patientStatus = await request(app)
        .get(`/api/clinics/${clinic.slug}/queue/MQ-902`)
    assert.equal(patientStatus.status, 200)
    assert.equal(patientStatus.body.estimatedWaitMinutes, 12)
    assert.equal(patientStatus.body.averageConsultationMinutes, 11)
    const currentConsultationStatus = await request(app)
        .get(`/api/clinics/${clinic.slug}/queue/MQ-900`)
    assert.equal(currentConsultationStatus.status, 200)
    assert.equal(currentConsultationStatus.body.consultationRemainingMinutes, 1)
    const staffQueue = await request(app)
        .get('/api/queue/staff')
        .set('Cookie', authCookie)
    assert.equal(staffQueue.status, 200)
    assert.deepEqual(staffQueue.body.queue.map((entry) => entry.estimatedWaitMinutes), [0, 1, 12])
})
