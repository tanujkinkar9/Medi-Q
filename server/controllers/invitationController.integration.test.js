const test = require('node:test')
const assert = require('node:assert/strict')
const mongoose = require('mongoose')
const { MongoMemoryReplSet } = require('mongodb-memory-server')
const request = require('supertest')
const { app } = require('../index')
const Clinic = require('../models/Clinic')
const User = require('../models/User')
const { createInvitation } = require('../utils/invitations')

test('accepts an invitation through the API only once', async (t) => {
    const replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } })
    await mongoose.connect(replicaSet.getUri())
    t.after(async () => {
        await mongoose.disconnect()
        await replicaSet.stop()
    })

    const clinic = await Clinic.create({ name: 'Integration Clinic', slug: 'integration-clinic' })
    const { token } = await createInvitation({
        name: 'Invited User',
        email: 'invited@example.com',
        role: 'doctor',
        clinicId: clinic._id
    })
    const url = `/api/auth/invitations/${token}/accept`
    const body = {
        name: 'Invited User',
        password: 'a-secure-password-123'
    }

    const accepted = await request(app).post(url).send(body)
    assert.equal(accepted.status, 201)
    assert.equal(accepted.body.email, 'invited@example.com')

    const reused = await request(app).post(url).send(body)
    assert.equal(reused.status, 404)
    assert.equal(await User.countDocuments({ email: 'invited@example.com' }), 1)
})
