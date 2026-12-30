require('dotenv').config()

const mongoose = require('mongoose')
mongoose.set('autoIndex', false)
const Clinic = require('../models/Clinic')
const Queue = require('../models/Queue')
const QueueCounter = require('../models/QueueCounter')
const User = require('../models/User')
const { getServiceDate, slugify } = require('../utils/queue')

const run = async () => {
    const { MONGO_URI, LEGACY_CLINIC_NAME } = process.env
    if (!MONGO_URI || !LEGACY_CLINIC_NAME?.trim()) {
        throw new Error('Set MONGO_URI and LEGACY_CLINIC_NAME before migrating')
    }

    await mongoose.connect(MONGO_URI)
    const clinicName = LEGACY_CLINIC_NAME.trim()
    const slug = slugify(clinicName)
    if (!slug) {
        throw new Error('LEGACY_CLINIC_NAME must produce a valid URL slug')
    }

    const existingClinic = await Clinic.findOne({ slug })
    if (existingClinic) {
        throw new Error(`Clinic slug "${slug}" already exists; migration was not run`)
    }

    const clinicId = new mongoose.Types.ObjectId()
    const pendingQueue = await Queue.find({ clinicId: { $exists: false } })
        .select('_id token createdAt status')
        .lean()
    const serviceDates = new Map()
    const seenTokens = new Set()
    for (const entry of pendingQueue) {
        const serviceDate = getServiceDate('Asia/Kolkata', entry.createdAt || new Date())
        const key = `${serviceDate}:${entry.token}`
        if (seenTokens.has(key)) {
            throw new Error(`Duplicate legacy token ${entry.token} on ${serviceDate}; resolve duplicates before migrating`)
        }
        seenTokens.add(key)
        serviceDates.set(entry._id.toString(), serviceDate)
    }
    const activeByDate = new Set()
    for (const entry of pendingQueue) {
        if (entry.status !== 'in-progress') {
            continue
        }
        const key = serviceDates.get(entry._id.toString())
        if (activeByDate.has(key)) {
            throw new Error(`More than one in-progress queue entry exists for ${key}; resolve it before migrating`)
        }
        activeByDate.add(key)
    }

    const users = await User.find({ clinicId: { $exists: false } }).select('_id email role').lean()
    const allEmails = await User.find().select('email').lean()
    const normalizedEmails = new Set()
    for (const user of allEmails) {
        const email = user.email.trim().toLowerCase()
        if (normalizedEmails.has(email)) {
            throw new Error(`Duplicate legacy email ${email}; resolve duplicate accounts before migrating`)
        }
        normalizedEmails.add(email)
    }
    for (const user of users) {
        const email = user.email.trim().toLowerCase()
        if (!email) {
            throw new Error('A legacy account has an empty email; resolve it before migrating')
        }
    }

    const session = await mongoose.startSession()
    try {
        const maximumByDate = new Map()
        for (const entry of pendingQueue) {
            const serviceDate = serviceDates.get(entry._id.toString())
            const tokenNumber = Number(entry.token.replace(/^MQ-/, ''))
            if (Number.isInteger(tokenNumber)) {
                maximumByDate.set(serviceDate, Math.max(maximumByDate.get(serviceDate) || 0, tokenNumber))
            }
        }
        await session.withTransaction(async () => {
            await Clinic.create([{
                _id: clinicId,
                name: clinicName,
                slug,
                timezone: 'Asia/Kolkata'
            }], { session })
            if (pendingQueue.length) {
                await Queue.bulkWrite(pendingQueue.map((entry) => ({
                    updateOne: {
                        filter: { _id: entry._id, clinicId: { $exists: false } },
                        update: {
                            $set: {
                                clinicId,
                                serviceDate: serviceDates.get(entry._id.toString()),
                                status: entry.status === 'in-progress' ? 'in-consultation' : entry.status
                            }
                        }
                    }
                })), { session })
            }
            if (users.length) {
                await User.bulkWrite(users.map((user) => ({
                    updateOne: {
                        filter: { _id: user._id, clinicId: { $exists: false } },
                        update: {
                            $set: {
                                name: user.email.split('@')[0].replace(/[._-]+/g, ' '),
                                email: user.email.trim().toLowerCase(),
                                role: user.role === 'admin' ? 'clinic-admin' : user.role,
                                clinicId,
                                active: true
                            }
                        }
                    }
                })), { session })
            }
            if (maximumByDate.size) {
                await QueueCounter.insertMany(
                    Array.from(maximumByDate, ([serviceDate, value]) => ({ clinicId, serviceDate, value })),
                    { session }
                )
            }
        })
    } finally {
        await session.endSession()
    }

    console.log(`Assigned ${pendingQueue.length} queue entries and ${users.length} staff accounts to clinic "${slug}".`)
}

run()
    .catch((error) => {
        console.error('Legacy clinic migration failed:', error.message)
        process.exitCode = 1
    })
    .finally(async () => {
        await mongoose.disconnect()
    })
