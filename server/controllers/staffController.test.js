const test = require('node:test')
const assert = require('node:assert/strict')
const User = require('../models/User')
const Invitation = require('../models/Invitation')
const { updateStaffActive, revokeInvitation } = require('./staffController')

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

test('clinic admin can deactivate only staff assigned to their clinic', async (t) => {
    const originalFindOne = User.findOne
    const member = {
        _id: '507f1f77bcf86cd799439011',
        name: 'Clinic Doctor',
        email: 'doctor@example.com',
        role: 'doctor',
        active: true,
        save: async () => {}
    }
    let filter
    User.findOne = (query) => {
        filter = query
        return { select: async () => member }
    }
    t.after(() => {
        User.findOne = originalFindOne
    })

    const res = response()
    await updateStaffActive({
        params: { id: member._id },
        body: { active: false },
        user: { id: '507f1f77bcf86cd799439012', clinicId: 'clinic-a' }
    }, res)

    assert.equal(filter.clinicId, 'clinic-a')
    assert.deepEqual(filter.role.$in, ['doctor', 'receptionist'])
    assert.equal(member.active, false)
    assert.equal(res.statusCode, 200)
    assert.equal(res.body.staff.active, false)
    assert.equal(Object.hasOwn(res.body.staff, 'password'), false)
})

test('clinic admin can revoke only open invitations in their clinic', async (t) => {
    const originalFindOneAndDelete = Invitation.findOneAndDelete
    let filter
    Invitation.findOneAndDelete = async (query) => {
        filter = query
        return { _id: query._id }
    }
    t.after(() => {
        Invitation.findOneAndDelete = originalFindOneAndDelete
    })

    const res = response()
    await revokeInvitation({
        params: { id: '507f1f77bcf86cd799439011' },
        user: { clinicId: 'clinic-a' }
    }, res)

    assert.equal(filter.clinicId, 'clinic-a')
    assert.equal(filter.acceptedAt, null)
    assert.ok(filter.expiresAt.$gt instanceof Date)
    assert.equal(res.statusCode, 200)
    assert.equal(res.body.message, 'Invitation revoked')
})
