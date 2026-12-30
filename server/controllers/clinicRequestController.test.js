const test = require('node:test')
const assert = require('node:assert/strict')
const mongoose = require('mongoose')
const Clinic = require('../models/Clinic')
const ClinicRequest = require('../models/ClinicRequest')
const Invitation = require('../models/Invitation')
const User = require('../models/User')
const {
    requestClinicSetup,
    approveClinicRequest,
    dismissClinicRequest
} = require('./clinicRequestController')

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

test('clinic setup requests are validated and saved for review without creating clinic access', async (t) => {
    const originalCreate = ClinicRequest.create
    let savedRequest
    ClinicRequest.create = async (request) => {
        savedRequest = request
    }
    t.after(() => {
        ClinicRequest.create = originalCreate
    })

    const res = response()
    await requestClinicSetup({
        body: {
            clinicName: 'Harbor Health Centre',
            clinicCode: 'Harbor Health',
            adminName: 'Clinic Owner',
            adminEmail: ' OWNER@EXAMPLE.COM '
        }
    }, res)

    assert.deepEqual(savedRequest, {
        clinicName: 'Harbor Health Centre',
        slug: 'harbor-health',
        adminName: 'Clinic Owner',
        adminEmail: 'owner@example.com'
    })
    assert.equal(res.statusCode, 201)
    assert.match(res.body.message, /sent for review/i)
})

test('invalid clinic setup requests are rejected before storage', async (t) => {
    const originalCreate = ClinicRequest.create
    ClinicRequest.create = async () => assert.fail('Invalid requests must not be stored')
    t.after(() => {
        ClinicRequest.create = originalCreate
    })

    const res = response()
    await requestClinicSetup({ body: { clinicName: 'Clinic' } }, res)
    assert.equal(res.statusCode, 400)
})

test('platform approval creates a clinic and a one-time admin invitation in one transaction', async (t) => {
    const originals = {
        startSession: mongoose.startSession,
        findById: ClinicRequest.findById,
        deleteOne: ClinicRequest.deleteOne,
        clinicExists: Clinic.exists,
        userExists: User.exists,
        invitationExists: Invitation.exists,
        clinicCreate: Clinic.create,
        invitationCreate: Invitation.create,
        clientUrl: process.env.CLIENT_URL
    }
    const clinicId = '507f1f77bcf86cd799439013'
    const clinicRequest = {
        _id: '507f1f77bcf86cd799439011',
        clinicName: 'Harbor Health Centre',
        slug: 'harbor-health',
        adminName: 'Clinic Owner',
        adminEmail: 'owner@example.com'
    }
    const session = {
        withTransaction: async (callback) => callback(),
        endSession: async () => {}
    }
    let createdInvitation
    mongoose.startSession = async () => session
    ClinicRequest.findById = () => ({ session: async () => clinicRequest })
    ClinicRequest.deleteOne = async () => ({ deletedCount: 1 })
    Clinic.exists = () => ({ session: async () => null })
    User.exists = () => ({ session: async () => null })
    Invitation.exists = () => ({ session: async () => null })
    Clinic.create = async ([clinicData]) => [{
        _id: clinicId,
        ...clinicData
    }]
    Invitation.create = async ([invitation]) => {
        createdInvitation = invitation
        return [invitation]
    }
    process.env.CLIENT_URL = 'https://app.example.com'
    t.after(() => {
        mongoose.startSession = originals.startSession
        ClinicRequest.findById = originals.findById
        ClinicRequest.deleteOne = originals.deleteOne
        Clinic.exists = originals.clinicExists
        User.exists = originals.userExists
        Invitation.exists = originals.invitationExists
        Clinic.create = originals.clinicCreate
        Invitation.create = originals.invitationCreate
        if (originals.clientUrl === undefined) {
            delete process.env.CLIENT_URL
        } else {
            process.env.CLIENT_URL = originals.clientUrl
        }
    })

    const res = response()
    await approveClinicRequest({ params: { id: clinicRequest._id } }, res)

    assert.equal(res.statusCode, 201)
    assert.deepEqual(res.body.clinic, {
        id: clinicId,
        name: clinicRequest.clinicName,
        slug: clinicRequest.slug
    })
    assert.deepEqual(res.body.clinicAdmin, { email: clinicRequest.adminEmail })
    assert.equal(createdInvitation.name, clinicRequest.adminName)
    assert.match(res.body.invitationUrl, /^https:\/\/app\.example\.com\/accept-invite\?token=/)
    assert.ok(res.body.invitationExpiresAt instanceof Date)
})

test('platform admins can dismiss a pending setup request', async (t) => {
    const originalFindByIdAndDelete = ClinicRequest.findByIdAndDelete
    ClinicRequest.findByIdAndDelete = async () => ({ _id: '507f1f77bcf86cd799439011' })
    t.after(() => {
        ClinicRequest.findByIdAndDelete = originalFindByIdAndDelete
    })

    const res = response()
    await dismissClinicRequest({
        params: { id: '507f1f77bcf86cd799439011' }
    }, res)

    assert.equal(res.statusCode, 200)
    assert.equal(res.body.message, 'Clinic request dismissed')
})
