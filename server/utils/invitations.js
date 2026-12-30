const crypto = require('crypto')
const Invitation = require('../models/Invitation')

const createInvitation = async ({ name, email, role, clinicId, session }) => {
    const token = crypto.randomBytes(32).toString('hex')
    const [invitation] = await Invitation.create([{
        ...(name ? { name } : {}),
        email,
        role,
        clinicId,
        tokenHash: crypto.createHash('sha256').update(token).digest('hex'),
        expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000)
    }], { session })
    return { invitation, token }
}

const getInvitationUrl = (token) => {
    const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173'
    return `${clientUrl.replace(/\/$/, '')}/accept-invite?token=${token}`
}

module.exports = { createInvitation, getInvitationUrl }
