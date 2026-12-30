require('dotenv').config()

const bcrypt = require('bcrypt')
const mongoose = require('mongoose')
const User = require('../models/User')
const { hasValidPasswordLength } = require('../utils/password')

const run = async () => {
    const { MONGO_URI, PLATFORM_ADMIN_NAME, PLATFORM_ADMIN_EMAIL, PLATFORM_ADMIN_PASSWORD } = process.env
    if (!MONGO_URI || !PLATFORM_ADMIN_NAME || !PLATFORM_ADMIN_EMAIL || !PLATFORM_ADMIN_PASSWORD) {
        throw new Error('Set MONGO_URI, PLATFORM_ADMIN_NAME, PLATFORM_ADMIN_EMAIL, and PLATFORM_ADMIN_PASSWORD')
    }
    if (!hasValidPasswordLength(PLATFORM_ADMIN_PASSWORD)) {
        throw new Error('PLATFORM_ADMIN_PASSWORD must be at least 15 characters and at most 72 UTF-8 bytes')
    }

    await mongoose.connect(MONGO_URI)
    await User.createIndexes()
    const email = PLATFORM_ADMIN_EMAIL.trim().toLowerCase()
    const exists = await User.exists({ email })
    if (exists) {
        throw new Error('A user with that email already exists; no account was changed')
    }

    await User.create({
        name: PLATFORM_ADMIN_NAME.trim(),
        email,
        password: await bcrypt.hash(PLATFORM_ADMIN_PASSWORD, 12),
        role: 'platform-admin',
        clinicId: null
    })
    console.log(`Platform administrator created: ${email}`)
}

run()
    .catch((error) => {
        console.error('Unable to create platform administrator:', error.message)
        process.exitCode = 1
    })
    .finally(async () => {
        await mongoose.disconnect()
    })
