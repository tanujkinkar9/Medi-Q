const jwt = require('jsonwebtoken')
const User = require('../models/User')
const Clinic = require('../models/Clinic')

const requireAuth = async (req, res, next) => {
    const token = req.cookies?.token

    if(!token){
        return res.status(401).json({
            message: 'Not logged in'
        })
    }

    let decoded
    try {
        decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] })
    } catch (error) {
        return res.status(401).json({message: 'Invalid or expired token'})
    }

    try {
        const user = await User.findById(decoded.id).select('name email role clinicId active breakUntil')
        if (!user || !user.active || user.role !== decoded.role) {
            return res.status(401).json({ message: 'Session is no longer valid' })
        }

        let clinic = null
        if (user.clinicId) {
            clinic = await Clinic.findById(user.clinicId)
                .select('name slug status timezone averageConsultationMinutes')
            if (!clinic || clinic.status !== 'active') {
                return res.status(403).json({ message: 'Clinic access is unavailable' })
            }
        } else if (user.role !== 'platform-admin') {
            return res.status(403).json({ message: 'User has no clinic assignment' })
        }

        req.user = {
            id: user._id.toString(),
            name: user.name,
            email: user.email,
            role: user.role,
            clinicId: user.clinicId?.toString() || null,
            breakUntil: user.breakUntil || null,
            clinic: clinic ? {
                id: clinic._id.toString(),
                name: clinic.name,
                slug: clinic.slug,
                timezone: clinic.timezone,
                averageConsultationMinutes: clinic.averageConsultationMinutes
            } : null
        }
        return next()
    } catch (error) {
        return next(error)
    }
}

module.exports = { requireAuth }