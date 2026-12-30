const mongoose = require('mongoose')
const Clinic = require('../models/Clinic')
const ClinicRequest = require('../models/ClinicRequest')
const Invitation = require('../models/Invitation')
const User = require('../models/User')
const { createInvitation, getInvitationUrl } = require('../utils/invitations')
const { slugify } = require('../utils/queue')

const isValidEmail = (email) =>
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254

const requestClinicSetup = async (req, res) => {
    const body = req.body || {}
    const clinicName = typeof body.clinicName === 'string' ? body.clinicName.trim() : ''
    const slug = slugify(typeof body.clinicCode === 'string' && body.clinicCode.trim()
        ? body.clinicCode
        : clinicName)
    const adminName = typeof body.adminName === 'string' ? body.adminName.trim() : ''
    const adminEmail = typeof body.adminEmail === 'string'
        ? body.adminEmail.trim().toLowerCase()
        : ''

    if (!clinicName || clinicName.length > 120 || !slug ||
        !adminName || adminName.length > 120 || !isValidEmail(adminEmail)) {
        return res.status(400).json({
            message: 'Enter a clinic name, clinic code, administrator name, and valid email address'
        })
    }

    try {
        await ClinicRequest.create({ clinicName, slug, adminName, adminEmail })
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                message: 'A request for this clinic and administrator email is already pending'
            })
        }
        throw error
    }
    return res.status(201).json({
        message: 'Your clinic setup request has been sent for review'
    })
}

const listClinicRequests = async (req, res) => {
    const requests = await ClinicRequest.find()
        .select('clinicName slug adminName adminEmail createdAt')
        .sort({ createdAt: 1 })
    return res.status(200).json(requests)
}

const approveClinicRequest = async (req, res) => {
    const { id } = req.params
    if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ message: 'Invalid clinic request ID' })
    }

    const session = await mongoose.startSession()
    try {
        let approvedClinic
        let approvedAdminEmail
        let invitationUrl
        let invitationExpiresAt
        await session.withTransaction(async () => {
            const request = await ClinicRequest.findById(id).session(session)
            if (!request) {
                const error = new Error('Pending clinic request not found')
                error.status = 404
                throw error
            }

            if (await Clinic.exists({ slug: request.slug }).session(session)) {
                const error = new Error('A clinic with that code already exists')
                error.status = 409
                throw error
            }
            if (await User.exists({ email: request.adminEmail }).session(session) ||
                await Invitation.exists({
                    email: request.adminEmail,
                    acceptedAt: null,
                    expiresAt: { $gt: new Date() }
                }).session(session)) {
                const error = new Error('An account or active invitation with that email already exists')
                error.status = 409
                throw error
            }

            const [clinic] = await Clinic.create([{
                name: request.clinicName,
                slug: request.slug
            }], { session })
            const invite = await createInvitation({
                name: request.adminName,
                email: request.adminEmail,
                role: 'clinic-admin',
                clinicId: clinic._id,
                session
            })
            const deletedRequest = await ClinicRequest.deleteOne({ _id: request._id }, { session })
            if (deletedRequest.deletedCount !== 1) {
                const error = new Error('Clinic request changed during approval')
                error.status = 409
                throw error
            }

            approvedClinic = clinic
            approvedAdminEmail = request.adminEmail
            invitationUrl = getInvitationUrl(invite.token)
            invitationExpiresAt = invite.invitation.expiresAt
        })

        return res.status(201).json({
            clinic: {
                id: approvedClinic._id,
                name: approvedClinic.name,
                slug: approvedClinic.slug
            },
            clinicAdmin: { email: approvedAdminEmail },
            invitationUrl,
            invitationExpiresAt
        })
    } catch (error) {
        if (error.status) {
            return res.status(error.status).json({ message: error.message })
        }
        if (error.code === 11000) {
            return res.status(409).json({ message: 'A clinic or account with these details already exists' })
        }
        throw error
    } finally {
        await session.endSession()
    }
}

const dismissClinicRequest = async (req, res) => {
    const { id } = req.params
    if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ message: 'Invalid clinic request ID' })
    }
    const request = await ClinicRequest.findByIdAndDelete(id)
    if (!request) {
        return res.status(404).json({ message: 'Pending clinic request not found' })
    }
    return res.status(200).json({ message: 'Clinic request dismissed' })
}

module.exports = {
    requestClinicSetup,
    listClinicRequests,
    approveClinicRequest,
    dismissClinicRequest
}
