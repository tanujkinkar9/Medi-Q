const test = require('node:test')
const assert = require('node:assert/strict')
const mongoose = require('mongoose')
const Clinic = require('../models/Clinic')
const Queue = require('../models/Queue')
const User = require('../models/User')
const {
    getQueue,
    getStaffQueue,
    callNext,
    startDoctorBreak,
    endDoctorBreak,
    updateStatus
} = require('./queueController')

const response = () => ({
    statusCode: null,
    body: null,
    status(code) {
        this.statusCode = code
        return this
    },
    json(body) {
        this.body = body
        return this
    }
})

test('public queue query is clinic-scoped and selects no patient identity fields', async (t) => {
    const originalClinicFindOne = Clinic.findOne
    const originalQueueFind = Queue.find
    const originalUserFind = User.find
    const clinic = { _id: 'clinic-a', name: 'Clinic A', slug: 'clinic-a', timezone: 'Asia/Kolkata' }
    let queryFilter
    let selectedFields

    Clinic.findOne = () => ({ select: async () => clinic })
    Queue.find = (filter) => {
        queryFilter = filter
        return {
            select(fields) {
                selectedFields = fields
                return this
            },
            sort: async () => [{ token: 'MQ-001', status: 'waiting' }]
        }
    }
    User.find = () => ({
        select: () => ({ lean: async () => [] })
    })
    t.after(() => {
        Clinic.findOne = originalClinicFindOne
        Queue.find = originalQueueFind
        User.find = originalUserFind
    })

    const res = response()
    await getQueue({ params: { slug: 'clinic-a' } }, res)

    assert.equal(res.statusCode, 200)
    assert.equal(queryFilter.clinicId, clinic._id)
    assert.equal(selectedFields, 'token status consultationStartedAt consultationDoctorId createdAt -_id')
    assert.deepEqual(res.body.queue, [{
        token: 'MQ-001',
        status: 'waiting',
        estimatedWaitMinutes: 0
    }])
    assert.deepEqual(Object.keys(res.body.queue[0]).sort(), [
        'estimatedWaitMinutes',
        'status',
        'token'
    ])
})

test('calling the next patient persists the consultation start time', async (t) => {
    const originalStartSession = mongoose.startSession
    const originalUserUpdateOne = User.updateOne
    const originalExists = Queue.exists
    const originalFindOneAndUpdate = Queue.findOneAndUpdate
    let update
    const session = {
        withTransaction: async (callback) => callback(),
        endSession: async () => {}
    }
    mongoose.startSession = async () => session
    User.updateOne = async () => ({ acknowledged: true })
    Queue.exists = () => ({ session: async () => null })
    Queue.findOneAndUpdate = async (filter, updateDocument) => {
        assert.equal(filter.clinicId, 'clinic-a')
        update = updateDocument
        return { token: 'MQ-001', status: 'in-consultation' }
    }
    t.after(() => {
        mongoose.startSession = originalStartSession
        User.updateOne = originalUserUpdateOne
        Queue.exists = originalExists
        Queue.findOneAndUpdate = originalFindOneAndUpdate
    })

    const res = response()
    await callNext({
        user: {
            id: 'doctor-a',
            clinicId: 'clinic-a',
            role: 'doctor',
            clinic: { timezone: 'Asia/Kolkata' }
        }
    }, res)

    assert.equal(res.statusCode, 200)
    assert.equal(update.$set.status, 'in-consultation')
    assert.ok(update.$set.consultationStartedAt instanceof Date)
    assert.equal(update.$set.consultationDoctorId, 'doctor-a')
})

test('doctor cannot start a break while they have a consultation', async (t) => {
    const originalStartSession = mongoose.startSession
    const originalFindOne = Queue.findOne
    const originalUpdateOne = User.updateOne
    let updatedUser = false
    const session = {
        withTransaction: async (callback) => callback(),
        endSession: async () => {}
    }
    mongoose.startSession = async () => session
    Queue.findOne = () => ({ session: async () => ({ _id: 'consultation' }) })
    User.updateOne = async () => { updatedUser = true }
    t.after(() => {
        mongoose.startSession = originalStartSession
        Queue.findOne = originalFindOne
        User.updateOne = originalUpdateOne
    })

    const res = response()
    await startDoctorBreak({
        body: { durationMinutes: 15 },
        user: {
            id: 'doctor-a',
            role: 'doctor',
            clinicId: 'clinic-a',
            clinic: { timezone: 'Asia/Kolkata' }
        }
    }, res)

    assert.equal(res.statusCode, 409)
    assert.equal(updatedUser, false)
})

test('ending a doctor break clears the persisted break time early', async (t) => {
    const originalUpdateOne = User.updateOne
    let update
    User.updateOne = async (filter, updateDocument) => {
        assert.equal(filter._id, 'doctor-a')
        update = updateDocument
    }
    t.after(() => {
        User.updateOne = originalUpdateOne
    })

    const res = response()
    await endDoctorBreak({
        user: { id: 'doctor-a', clinicId: 'clinic-a' }
    }, res)

    assert.equal(res.statusCode, 200)
    assert.deepEqual(update, { $set: { breakUntil: null } })
    assert.deepEqual(res.body, { breakUntil: null })
})

test('staff queue query is scoped to the authenticated clinic', async (t) => {
    const originalQueueFind = Queue.find
    const originalUserFind = User.find
    const originalUserFindById = User.findById
    let queryFilter
    Queue.find = (filter) => {
        queryFilter = filter
        return { sort: async () => [] }
    }
    User.find = () => ({ select: () => ({ lean: async () => [] }) })
    User.findById = () => ({ select: () => ({ lean: async () => null }) })
    t.after(() => {
        Queue.find = originalQueueFind
        User.find = originalUserFind
        User.findById = originalUserFindById
    })

    const res = response()
    await getStaffQueue({
        user: {
            id: 'doctor-a',
            clinicId: 'clinic-a',
            role: 'doctor',
            clinic: { timezone: 'Asia/Kolkata' }
        }
    }, res)

    assert.equal(res.statusCode, 200)
    assert.equal(queryFilter.clinicId, 'clinic-a')
    assert.deepEqual(queryFilter.status.$in, ['waiting', 'in-consultation'])
    assert.deepEqual(res.body.queue, [])
})

test('staff cannot update another clinic’s queue entry', async (t) => {
    const originalQueueFindOne = Queue.findOne
    let queryFilter
    Queue.findOne = async (filter) => {
        queryFilter = filter
        return null
    }
    t.after(() => {
        Queue.findOne = originalQueueFindOne
    })

    const res = response()
    await updateStatus({
        params: { id: '507f1f77bcf86cd799439011' },
        body: { status: 'done' },
        user: { clinicId: 'clinic-a', clinic: { timezone: 'Asia/Kolkata' } }
    }, res)

    assert.equal(queryFilter.clinicId, 'clinic-a')
    assert.equal(res.statusCode, 404)
})

test('reception staff cannot mark a patient as consulted', async (t) => {
    const originalQueueFindOne = Queue.findOne
    let responseBody
    Queue.findOne = async () => ({
        status: 'waiting',
        save: async () => assert.fail('Unauthorized status update must not save')
    })
    t.after(() => {
        Queue.findOne = originalQueueFindOne
    })

    const res = {
        statusCode: null,
        status(code) {
            this.statusCode = code
            return this
        },
        json(body) {
            responseBody = body
            return this
        }
    }
    await updateStatus({
        params: { id: '507f1f77bcf86cd799439011' },
        body: { status: 'done' },
        user: {
            id: 'receptionist-a',
            role: 'receptionist',
            clinicId: 'clinic-a',
            clinic: { timezone: 'Asia/Kolkata' }
        }
    }, res)

    assert.equal(res.statusCode, 403)
    assert.match(responseBody.message, /only doctors/i)
})
