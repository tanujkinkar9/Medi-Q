const mongoose = require('mongoose')
const Clinic = require('../models/Clinic')
const User = require('../models/User')
const Invitation = require('../models/Invitation')
const { createInvitation, getInvitationUrl } = require('../utils/invitations')

const listStaff = async (req, res) => {
    const staff = await User.find({ clinicId: req.user.clinicId })
        .select('name email role active createdAt')
        .sort({ name: 1 })
    const invitations = await Invitation.find({
        clinicId: req.user.clinicId,
        acceptedAt: null,
        expiresAt: { $gt: new Date() }
    }).select('email role expiresAt createdAt').sort({ createdAt: -1 })
    return res.status(200).json({ staff, invitations })
}

const createStaff = async (req, res) => {
    const body = req.body || {}
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    const role = body.role

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
        !['doctor', 'receptionist'].includes(role)) {
        return res.status(400).json({
            message: 'Provide a valid email address and doctor or receptionist role'
        })
    }

    try {
        if (await User.exists({ email }) || await Invitation.exists({
            email,
            acceptedAt: null,
            expiresAt: { $gt: new Date() }
        })) {
            return res.status(409).json({ message: 'An account or active invitation with that email already exists' })
        }
        const { token, invitation } = await createInvitation({
            email,
            role,
            clinicId: req.user.clinicId
        })
        return res.status(201).json({
            invitation: {
                email: invitation.email,
                role: invitation.role,
                expiresAt: invitation.expiresAt,
                url: getInvitationUrl(token)
            }
        })
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ message: 'A user with that email already exists' })
        }
        throw error
    }
}

const updateStaffActive = async (req, res) => {
    const { id } = req.params
    const { active } = req.body || {}
    if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ message: 'Invalid staff account ID' })
    }
    if (typeof active !== 'boolean') {
        return res.status(400).json({ message: 'Active status must be true or false' })
    }
    if (id === req.user.id) {
        return res.status(409).json({ message: 'You cannot deactivate your own account' })
    }

    const member = await User.findOne({
        _id: id,
        clinicId: req.user.clinicId,
        role: { $in: ['doctor', 'receptionist'] }
    }).select('name email role active')
    if (!member) {
        return res.status(404).json({ message: 'Staff account not found' })
    }
    if (member.active !== active) {
        member.active = active
        await member.save()
    }
    return res.status(200).json({
        staff: {
            id: member._id,
            name: member.name,
            email: member.email,
            role: member.role,
            active: member.active
        }
    })
}

const revokeInvitation = async (req, res) => {
    const { id } = req.params
    if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ message: 'Invalid invitation ID' })
    }

    const invitation = await Invitation.findOneAndDelete({
        _id: id,
        clinicId: req.user.clinicId,
        acceptedAt: null,
        expiresAt: { $gt: new Date() }
    })
    if (!invitation) {
        return res.status(404).json({ message: 'Open invitation not found' })
    }
    return res.status(200).json({ message: 'Invitation revoked' })
}

const getClinicSettings = async (req, res) => {
    const clinic = await Clinic.findOne({ _id: req.user.clinicId, status: 'active' })
        .select('name slug averageConsultationMinutes')
    if (!clinic) {
        return res.status(404).json({ message: 'Clinic not found' })
    }
    return res.status(200).json({
        name: clinic.name,
        slug: clinic.slug,
        averageConsultationMinutes: clinic.averageConsultationMinutes
    })
}

const updateClinicSettings = async (req, res) => {
    const minutes = req.body?.averageConsultationMinutes
    if (!Number.isInteger(minutes) || minutes < 11 || minutes > 15) {
        return res.status(400).json({
            message: 'Average consultation time must be between 11 and 15 minutes'
        })
    }

    const clinic = await Clinic.findOneAndUpdate(
        { _id: req.user.clinicId, status: 'active' },
        { $set: { averageConsultationMinutes: minutes } },
        { returnDocument: 'after', runValidators: true }
    ).select('name slug averageConsultationMinutes')
    if (!clinic) {
        return res.status(404).json({ message: 'Clinic not found' })
    }
    return res.status(200).json({
        name: clinic.name,
        slug: clinic.slug,
        averageConsultationMinutes: clinic.averageConsultationMinutes
    })
}

module.exports = {
    listStaff,
    createStaff,
    updateStaffActive,
    revokeInvitation,
    getClinicSettings,
    updateClinicSettings
}
