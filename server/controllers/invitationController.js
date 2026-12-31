const crypto = require('crypto')
const bcrypt = require('bcrypt')
const mongoose = require('mongoose')
const Clinic = require('../models/Clinic')
const Invitation = require('../models/Invitation')
const User = require('../models/User')
const { hasValidPasswordLength } = require('../utils/password')

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex')

const findValidInvitation = (token, session) => {
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/i.test(token)) {
        return null
    }
    const query = Invitation.findOne({
        tokenHash: hashToken(token),
        acceptedAt: null,
        expiresAt: { $gt: new Date() }
    })
    return session ? query.session(session) : query
}

const getInvitation = async (req, res) => {
    const invitation = await findValidInvitation(req.params.token)
    if (!invitation) {
        return res.status(404).json({ message: 'Invitation is invalid or expired' })
    }
    const clinic = await Clinic.findById(invitation.clinicId).select('name status')
    if (!clinic || clinic.status !== 'active') {
        return res.status(404).json({ message: 'Invitation is no longer available' })
    }
    return res.status(200).json({
        name: invitation.name || '',
        email: invitation.email,
        role: invitation.role,
        clinicName: clinic.name,
        expiresAt: invitation.expiresAt
    })
}

const acceptInvitation = async (req, res) => {
    const token = req.params.token
    const body = req.body || {}
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    const password = typeof body.password === 'string' ? body.password : ''
    if (!name || name.length > 120 || !hasValidPasswordLength(password)) {
        return res.status(400).json({
            message: 'Enter your name and a password of at least 15 characters (72 UTF-8 bytes maximum)'
        })
    }
    if (!(await findValidInvitation(token))) {
        return res.status(404).json({ message: 'Invitation is invalid or expired' })
    }

    const session = await mongoose.startSession()
    try {
        let invitedUser
        const passwordHash = await bcrypt.hash(password, 12)
        await session.withTransaction(async () => {
            const invitation = await findValidInvitation(token, session)
            if (!invitation) {
                const error = new Error('Invitation is invalid, expired, or already used')
                error.status = 409
                throw error
            }
            if (!(await Clinic.exists({ _id: invitation.clinicId, status: 'active' }).session(session))) {
                const error = new Error('Clinic invitation is no longer available')
                error.status = 409
                throw error
            }

            const [user] = await User.create([{
                name,
                email: invitation.email,
                password: passwordHash,
                role: invitation.role,
                clinicId: invitation.clinicId
            }], { session })
            const result = await Invitation.updateOne(
                { _id: invitation._id, acceptedAt: null },
                { $set: { acceptedAt: new Date() } },
                { session }
            )
            if (result.modifiedCount !== 1) {
                const error = new Error('Invitation was already used')
                error.status = 409
                throw error
            }
            invitedUser = user
        })
        return res.status(201).json({
            message: 'Invitation accepted. You can now sign in.',
            email: invitedUser.email,
            role: invitedUser.role
        })
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ message: 'An account with this email already exists' })
        }
        if (error.status === 409) {
            return res.status(409).json({ message: error.message })
        }
        throw error
    } finally {
        await session.endSession()
    }
}

module.exports = { getInvitation, acceptInvitation }
