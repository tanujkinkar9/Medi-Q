const test = require('node:test')
const assert = require('node:assert/strict')
const bcrypt = require('bcrypt')
const Clinic = require('../models/Clinic')
const User = require('../models/User')
const { loginUser } = require('./authController')

const response = () => ({
    statusCode: null,
    body: null,
    cookieValue: null,
    cookieOptions: null,
    status(code) {
        this.statusCode = code
        return this
    },
    json(body) {
        this.body = body
        return this
    },
    cookie(name, value, options) {
        assert.equal(name, 'token')
        this.cookieValue = value
        this.cookieOptions = options
        return this
    }
})

test('staff login returns the clinic details needed by protected dashboards', async (t) => {
    const originalUserFindOne = User.findOne
    const originalClinicFindOne = Clinic.findOne
    const originalCompare = bcrypt.compare
    const originalSecret = process.env.JWT_SECRET
    const clinicId = '507f1f77bcf86cd799439011'
    const user = {
        _id: { toString: () => '507f1f77bcf86cd799439012' },
        clinicId: { toString: () => clinicId },
        name: 'Clinic Receptionist',
        email: 'reception@example.com',
        role: 'receptionist',
        active: true,
        password: 'stored-hash'
    }
    const clinic = {
        _id: { toString: () => clinicId },
        name: 'City Health Clinic',
        slug: 'city-health-clinic',
        timezone: 'Asia/Kolkata'
    }
    let clinicFilter
    User.findOne = async () => user
    Clinic.findOne = (filter) => {
        clinicFilter = filter
        return { select: async () => clinic }
    }
    bcrypt.compare = async () => true
    process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-hmac'
    t.after(() => {
        User.findOne = originalUserFindOne
        Clinic.findOne = originalClinicFindOne
        bcrypt.compare = originalCompare
        if (originalSecret === undefined) {
            delete process.env.JWT_SECRET
        } else {
            process.env.JWT_SECRET = originalSecret
        }
    })

    const res = response()
    await loginUser({
        body: { email: ' RECEPTION@EXAMPLE.COM ', password: 'a test passphrase' }
    }, res)

    assert.equal(clinicFilter._id, user.clinicId)
    assert.equal(clinicFilter.status, 'active')
    assert.equal(res.statusCode, 200)
    assert.ok(res.cookieValue)
    assert.equal(res.cookieOptions.httpOnly, true)
    assert.deepEqual(res.body.user.clinic, {
        id: clinicId,
        name: clinic.name,
        slug: clinic.slug,
        timezone: clinic.timezone
    })
})
