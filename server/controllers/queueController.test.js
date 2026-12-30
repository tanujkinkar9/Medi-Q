const test = require('node:test')
const assert = require('node:assert/strict')
const Clinic = require('../models/Clinic')
const Queue = require('../models/Queue')
const {
    getQueue,
    getStaffQueue,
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
    t.after(() => {
        Clinic.findOne = originalClinicFindOne
        Queue.find = originalQueueFind
    })

    const res = response()
    await getQueue({ params: { slug: 'clinic-a' } }, res)

    assert.equal(res.statusCode, 200)
    assert.equal(queryFilter.clinicId, clinic._id)
    assert.equal(selectedFields, 'token status -_id')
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

test('staff queue query is scoped to the authenticated clinic', async (t) => {
    const originalQueueFind = Queue.find
    let queryFilter
    Queue.find = (filter) => {
        queryFilter = filter
        return { sort: async () => [] }
    }
    t.after(() => {
        Queue.find = originalQueueFind
    })

    const res = response()
    await getStaffQueue({
        user: {
            clinicId: 'clinic-a',
            clinic: { timezone: 'Asia/Kolkata' }
        }
    }, res)

    assert.equal(res.statusCode, 200)
    assert.equal(queryFilter.clinicId, 'clinic-a')
    assert.deepEqual(queryFilter.status.$in, ['waiting', 'in-progress'])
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
    assert.match(responseBody.message, /only cancel patients/i)
})
