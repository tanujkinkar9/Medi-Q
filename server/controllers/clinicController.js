const mongoose = require('mongoose')
const Clinic = require('../models/Clinic')
const Invitation = require('../models/Invitation')
const User = require('../models/User')
const { slugify } = require('../utils/queue')
const { createInvitation, getInvitationUrl } = require('../utils/invitations')

const createClinic = async (req, res) => {
    const body = req.body || {}
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    const slug = slugify(typeof body.slug === 'string' && body.slug.trim()
        ? body.slug
        : name)
    const adminEmail = typeof body.adminEmail === 'string'
        ? body.adminEmail.trim().toLowerCase()
        : ''

    if (!name || name.length > 120 || !slug ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail) ||
        adminEmail.length > 254) {
        return res.status(400).json({
            message: 'Provide a clinic name, valid URL slug, and clinic administrator email'
        })
    }

    const session = await mongoose.startSession()
    try {
        if (await User.exists({ email: adminEmail }) ||
            await Invitation.exists({ email: adminEmail, acceptedAt: null, expiresAt: { $gt: new Date() } })) {
            return res.status(409).json({ message: 'An account or active invitation with that email already exists' })
        }

        let createdClinic
        let inviteToken
        let invitationExpiresAt
        await session.withTransaction(async () => {
            const [clinic] = await Clinic.create([{ name, slug }], { session })
            const invite = await createInvitation({
                email: adminEmail,
                role: 'clinic-admin',
                clinicId: clinic._id,
                session
            })
            inviteToken = invite.token
            invitationExpiresAt = invite.invitation.expiresAt
            createdClinic = clinic
        })
        return res.status(201).json({
            clinic: {
                id: createdClinic._id,
                name: createdClinic.name,
                slug: createdClinic.slug
            },
            clinicAdmin: { email: adminEmail },
            invitationUrl: getInvitationUrl(inviteToken),
            invitationExpiresAt
        })
    } catch (error) {
        if (error.code === 11000) {
            const field = Object.keys(error.keyPattern || {})[0]
            const message = field === 'slug'
                ? 'A clinic with that URL slug already exists'
                : 'A user with that email already exists'
            return res.status(409).json({ message })
        }
        throw error
    } finally {
        await session.endSession()
    }
}

const listClinics = async (req, res) => {
    const clinics = await Clinic.find().select('name slug status createdAt').sort({ name: 1 })
    return res.status(200).json(clinics)
}

const getPublicClinic = async (req, res) => {
    const clinic = await Clinic.findOne({ slug: req.params.slug, status: 'active' })
        .select('name slug averageConsultationMinutes')
    if (!clinic) {
        return res.status(404).json({ message: 'Clinic not found' })
    }
    return res.status(200).json(clinic)
}

const listPublicClinics = async (req, res) => {
    const clinics = await Clinic.find({ status: 'active' })
        .select('name slug -_id')
        .sort({ name: 1 })
        .lean()
    return res.status(200).json({ clinics })
}

module.exports = { createClinic, listClinics, getPublicClinic, listPublicClinics }
