const mongoose = require('mongoose')
const Clinic = require('../models/Clinic')
const Queue = require('../models/Queue')
const {
    addEstimatedWait,
    getServiceDate,
    getNextToken,
    isValidPatient,
    canUpdateStatus
} = require('../utils/queue')
const { emitQueueUpdate } = require('../socket/queueSocket')

const publicQueueFields = 'token status -_id'

const findActiveClinic = (slug) => {
    const query = Clinic.findOne({ slug, status: 'active' }).select('name slug timezone')
    return typeof query.lean === 'function' ? query.lean() : query
}

const joinQueue = async (req, res, next) => {
    try {
        const clinic = await findActiveClinic(req.params.slug)
        if (!clinic) {
            return res.status(404).json({ message: 'Clinic not found' })
        }

        const { name, phone } = req.body || {}
        if (!isValidPatient(name, phone)) {
            return res.status(400).json({
                message: 'Provide a valid patient name and phone number'
            })
        }

        const serviceDate = getServiceDate(clinic.timezone)
        const session = await mongoose.startSession()
        let queueEntry
        try {
            await session.withTransaction(async () => {
                const token = await getNextToken(clinic._id, serviceDate, session)
                const [created] = await Queue.create([{
                    clinicId: clinic._id,
                    serviceDate,
                    name: name.trim(),
                    phone: phone.trim(),
                    token,
                    status: 'waiting'
                }], { session })
                queueEntry = created
            })
        } finally {
            await session.endSession()
        }

        emitQueueUpdate(clinic._id, clinic.slug)
        return res.status(201).json({
            message: 'Queue joined successfully',
            clinic: { id: clinic._id, name: clinic.name, slug: clinic.slug },
            token: queueEntry.token,
            status: queueEntry.status,
            serviceDate
        })
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ message: 'Please retry; the queue token could not be reserved' })
        }
        return next(error)
    }
}

const getQueue = async (req, res, next) => {
    try {
        const clinic = await findActiveClinic(req.params.slug)
        if (!clinic) {
            return res.status(404).json({ message: 'Clinic not found' })
        }

        const serviceDate = getServiceDate(clinic.timezone)
        const queueQuery = Queue.find({
            clinicId: clinic._id,
            serviceDate,
            status: { $in: ['waiting', 'in-consultation'] }
        })
            .select(publicQueueFields)
        const sortedQueue = queueQuery.sort({ createdAt: 1 })
        const queue = typeof sortedQueue?.lean === 'function'
            ? await sortedQueue.lean()
            : await sortedQueue

        return res.status(200).json({
            queue: addEstimatedWait(queue),
            clinic: { name: clinic.name, slug: clinic.slug }
        })
    } catch (error) {
        return next(error)
    }
}

const getPatientQueueStatus = async (req, res, next) => {
    try {
        const clinic = await findActiveClinic(req.params.slug)
        if (!clinic) {
            return res.status(404).json({ message: 'Clinic not found' })
        }

        const token = typeof req.params.token === 'string'
            ? req.params.token.trim().toUpperCase()
            : ''
        if (!/^MQ-\d{3,}$/.test(token)) {
            return res.status(400).json({ message: 'Enter a valid queue token' })
        }

        const serviceDate = getServiceDate(clinic.timezone)
        const entry = await Queue.findOne({
            clinicId: clinic._id,
            serviceDate,
            token
        }).select('token status createdAt -_id').lean()

        if (!entry) {
            return res.status(404).json({ message: 'Token not found for this clinic today' })
        }

        let peopleAhead = 0
        let estimatedWaitMinutes = 0
        if (entry.status === 'waiting') {
            peopleAhead = await Queue.countDocuments({
                clinicId: clinic._id,
                serviceDate,
                status: 'waiting',
                createdAt: { $lt: entry.createdAt }
            })
            estimatedWaitMinutes = peopleAhead * 15
        }

        return res.status(200).json({
            token: entry.token,
            status: entry.status,
            peopleAhead,
            estimatedWaitMinutes
        })
    } catch (error) {
        return next(error)
    }
}

const getStaffQueue = async (req, res, next) => {
    try {
        if (!req.user?.clinicId) {
            return res.status(403).json({ message: 'Clinic assignment is required' })
        }

        const serviceDate = getServiceDate(req.user.clinic.timezone)
        const staffQueueQuery = Queue.find({
            clinicId: req.user.clinicId,
            serviceDate,
            status: { $in: ['waiting', 'in-consultation'] }
        })
        const sortedQueue = staffQueueQuery.sort({ createdAt: 1 })
        const queue = typeof sortedQueue?.lean === 'function'
            ? await sortedQueue.lean()
            : await sortedQueue

        return res.status(200).json(addEstimatedWait(queue))
    } catch (error) {
        return next(error)
    }
}

const addWalkIn = async (req, res, next) => {
    try {
        if (!req.user?.clinicId) {
            return res.status(403).json({ message: 'Clinic assignment is required' })
        }
        const { name, phone } = req.body || {}
        if (!isValidPatient(name, phone)) {
            return res.status(400).json({
                message: 'Provide a valid patient name and phone number'
            })
        }

        const serviceDate = getServiceDate(req.user.clinic.timezone)
        const token = await getNextToken(req.user.clinicId, serviceDate)
        const queueEntry = await Queue.create({
            clinicId: req.user.clinicId,
            serviceDate,
            name: name.trim(),
            phone: phone.trim(),
            token,
            status: 'waiting'
        })

        emitQueueUpdate(req.user.clinicId, req.user.clinic.slug)
        return res.status(201).json({ queueEntry })
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ message: 'Please retry; the queue token could not be reserved' })
        }
        return next(error)
    }
}

const callNext = async (req, res, next) => {
    try {
        if (!req.user?.clinicId) {
            return res.status(403).json({ message: 'Clinic assignment is required' })
        }

        const serviceDate = getServiceDate(req.user.clinic.timezone)
        const existing = await Queue.exists({
            clinicId: req.user.clinicId,
            serviceDate,
            status: 'in-consultation'
        })
        if (existing) {
            return res.status(409).json({ message: 'A patient is already in consultation' })
        }

        const queueEntry = await Queue.findOneAndUpdate(
            {
                clinicId: req.user.clinicId,
                serviceDate,
                status: 'waiting'
            },
            { $set: { status: 'in-consultation' } },
            { returnDocument: 'after', sort: { createdAt: 1 }, runValidators: true }
        )
        if (!queueEntry) {
            return res.status(404).json({ message: 'There are no patients waiting' })
        }

        emitQueueUpdate(req.user.clinicId, req.user.clinic.slug)
        return res.status(200).json({ queueEntry })
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ message: 'A patient is already in consultation' })
        }
        return next(error)
    }
}

const updateStatus = async (req, res, next) => {
    try {
        if (!req.user?.clinicId) {
            return res.status(403).json({ message: 'Clinic assignment is required' })
        }

        const entry = await Queue.findOne({
            _id: req.params.id,
            clinicId: req.user.clinicId
        })
        if (!entry) {
            return res.status(404).json({ message: 'Queue entry not found' })
        }

        const nextStatus = req.body?.status
        if (!canUpdateStatus(req.user.role, entry.status, nextStatus)) {
            return res.status(403).json({
                message: 'Only doctors can start or complete consultations; reception can cancel a waiting token'
            })
        }

        entry.status = nextStatus
        await entry.save()
        emitQueueUpdate(req.user.clinicId, req.user.clinic.slug)
        return res.status(200).json({ queueEntry: entry })
    } catch (error) {
        if (error.name === 'CastError') {
            return res.status(400).json({ message: 'Invalid queue entry id' })
        }
        return next(error)
    }
}

module.exports = {
    joinQueue,
    getQueue,
    getPatientQueueStatus,
    getStaffQueue,
    addWalkIn,
    callNext,
    updateStatus
}
