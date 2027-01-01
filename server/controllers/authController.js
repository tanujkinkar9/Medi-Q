const User = require('../models/User')
const Clinic = require('../models/Clinic')
const bcrypt = require('bcrypt')
const jwt = require('jsonwebtoken')

const cookieOptions = () => ({
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 8 * 60 * 60 * 1000,
    path: '/'
})

const loginUser = async (req, res) => {
    const body = req.body || {}
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    const password = typeof body.password === 'string' ? body.password : ''
    if (!email || !password) {
        return res.status(400).json({ message: 'Email and password are required' })
    }

    const user = await User.findOne({ email })
    if (!user || !user.active) {
        return res.status(401).json({ message: 'Invalid email or password' })
    }

    const isMatch = await bcrypt.compare(password, user.password)
    if (!isMatch) {
        return res.status(401).json({ message: 'Invalid email or password' })
    }

    const clinic = user.clinicId
        ? await Clinic.findOne({ _id: user.clinicId, status: 'active' })
            .select('name slug timezone averageConsultationMinutes')
        : null
    if (user.clinicId && !clinic) {
        return res.status(403).json({ message: 'Clinic access is unavailable' })
    }

    const token = jwt.sign(
        { id: user._id.toString(), role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: '8h', algorithm: 'HS256' }
    )
    res.cookie('token', token, cookieOptions())
    res.status(200).json({
        message: 'Login successful',
        user: {
            id: user._id.toString(),
            name: user.name,
            email: user.email,
            role: user.role,
            clinicId: user.clinicId?.toString() || null,
            clinic: clinic ? {
                id: clinic._id.toString(),
                name: clinic.name,
                slug: clinic.slug,
                timezone: clinic.timezone,
                averageConsultationMinutes: clinic.averageConsultationMinutes
            } : null
        }
    })
}

const getSession = (req, res) => {
    res.status(200).json({ user: req.user })
}

const logoutUser = (req, res) => {
    res.clearCookie('token', { ...cookieOptions(), maxAge: undefined })
    res.status(200).json({ message: 'Logged out' })
}

module.exports = { loginUser, getSession, logoutUser, cookieOptions }