const mongoose = require('mongoose')
const Clinic = require('../models/Clinic')
const Queue = require('../models/Queue')
const {
    addEstimatedWait,
    getServiceDate,
    getNextToken,
    isValidPatient,
    isValidPhone,
    normalizePhone,
    canUpdateStatus,
    getRemainingConsultationMinutes
} = require('../utils/queue')

const publicQueueFields = 'token status consultationStartedAt -_id'
const activeStatuses = ['waiting', 'in-consultation']
const duplicatePhoneMessage = 'An active queue entry already exists for this phone number today.'
const invalidPhoneMessage = 'Phone number must be exactly 10 digits and start with 6-9.'

const findActiveClinic = (slug) => {
    const query = Clinic.findOne({ slug, status: 'active' })
        .select('name slug timezone averageConsultationMinutes')
    return typeof query.lean === 'function' ? query.lean() : query
}

const hasActivePhoneEntry = async (clinicId, serviceDate, normalizedPhone, session) => {
    let query = Queue.findOne({
        clinicId,
        serviceDate,
        normalizedPhone,
        status: { $in: activeStatuses }
    }).select('_id')
    if (session) {
        query = query.session(session)
    }
    return Boolean(await query)
}

const joinQueue = async (req, res, next) => {
    try {
        const clinic = await findActiveClinic(req.params.slug)
        if (!clinic) {
            return res.status(404).json({ message: 'Clinic not found' })
        }

        const { name, phone } = req.body || {}
        if (!isValidPhone(phone)) {
            return res.status(400).json({ message: invalidPhoneMessage })
        }
        if (!isValidPatient(name, phone)) {
            return res.status(400).json({
                message: 'Provide a valid patient name'
            })
        }

        const normalizedPhone = normalizePhone(phone)
        const serviceDate = getServiceDate(clinic.timezone)
        const session = await mongoose.startSession()
        let queueEntry
        try {
            await session.withTransaction(async () => {
                if (await hasActivePhoneEntry(clinic._id, serviceDate, normalizedPhone, session)) {
                    const error = new Error(duplicatePhoneMessage)
                    error.code = 'ACTIVE_PHONE_DUPLICATE'
                    throw error
                }
                const token = await getNextToken(clinic._id, serviceDate, session)
                const [created] = await Queue.create([{
                    clinicId: clinic._id,
                    serviceDate,
                    name: name.trim(),
                    phone: phone.trim(),
                    normalizedPhone,
                    phoneUniqueKey: normalizedPhone,
                    token,
                    status: 'waiting'
                }], { session })
                queueEntry = created
            })
        } finally {
            await session.endSession()
        }

        return res.status(201).json({
            message: 'Queue joined successfully',
            clinic: { id: clinic._id, name: clinic.name, slug: clinic.slug },
            token: queueEntry.token,
            status: queueEntry.status,
            serviceDate
        })
    } catch (error) {
        if (error.code === 'ACTIVE_PHONE_DUPLICATE') {
            return res.status(409).json({ message: duplicatePhoneMessage })
        }
        if (error.code === 11000) {
            if (error.keyPattern?.phoneUniqueKey) {
                return res.status(409).json({ message: duplicatePhoneMessage })
            }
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
            queue: addEstimatedWait(queue, clinic.averageConsultationMinutes),
            clinic: {
                name: clinic.name,
                slug: clinic.slug,
                averageConsultationMinutes: clinic.averageConsultationMinutes
            }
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
        }).select('token status createdAt consultationStartedAt -_id').lean()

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
            const consultationsAhead = await Queue.countDocuments({
                clinicId: clinic._id,
                serviceDate,
                status: 'in-consultation',
                createdAt: { $lt: entry.createdAt }
            })
            let consultationWait = 0
            if (consultationsAhead > 0) {
                const consultation = await Queue.findOne({
                    clinicId: clinic._id,
                    serviceDate,
                    status: 'in-consultation',
                    createdAt: { $lt: entry.createdAt }
                }).select('consultationStartedAt -_id').lean()
                consultationWait = getRemainingConsultationMinutes(
                    consultation?.consultationStartedAt,
                    clinic.averageConsultationMinutes
                )
            }
            estimatedWaitMinutes = peopleAhead * clinic.averageConsultationMinutes +
                consultationWait
        }
        return res.status(200).json({
            token: entry.token,
            status: entry.status,
            peopleAhead,
            estimatedWaitMinutes,
            ...(entry.status === 'in-consultation' ? {
                consultationRemainingMinutes: getRemainingConsultationMinutes(
                    entry.consultationStartedAt,
                    clinic.averageConsultationMinutes
                )
            } : {}),
            averageConsultationMinutes: clinic.averageConsultationMinutes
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

        return res.status(200).json(addEstimatedWait(
            queue,
            req.user.clinic.averageConsultationMinutes
        ))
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
        if (!isValidPhone(phone)) {
            return res.status(400).json({ message: invalidPhoneMessage })
        }
        if (!isValidPatient(name, phone)) {
            return res.status(400).json({
                message: 'Provide a valid patient name'
            })
        }

        const normalizedPhone = normalizePhone(phone)
        const serviceDate = getServiceDate(req.user.clinic.timezone)
        const confirmDuplicate = req.body?.confirmDuplicate === true
        const duplicateExists = await hasActivePhoneEntry(
            req.user.clinicId,
            serviceDate,
            normalizedPhone
        )
        if (duplicateExists && !confirmDuplicate) {
            return res.status(409).json({
                message: `${duplicatePhoneMessage} Confirm to add this walk-in anyway.`,
                confirmationRequired: true
            })
        }
        const token = await getNextToken(req.user.clinicId, serviceDate)
        const queueEntry = await Queue.create({
            clinicId: req.user.clinicId,
            serviceDate,
            name: name.trim(),
            phone: phone.trim(),
            normalizedPhone,
            ...(!duplicateExists ? { phoneUniqueKey: normalizedPhone } : {}),
            token,
            status: 'waiting'
        })

        return res.status(201).json({ queueEntry })
    } catch (error) {
        if (error.code === 11000) {
            if (error.keyPattern?.phoneUniqueKey) {
                return res.status(409).json({
                    message: duplicatePhoneMessage,
                    confirmationRequired: true
                })
            }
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
            {
                $set: {
                    status: 'in-consultation',
                    consultationStartedAt: new Date()
                }
            },
            { returnDocument: 'after', sort: { createdAt: 1 }, runValidators: true }
        )
        if (!queueEntry) {
            return res.status(404).json({ message: 'There are no patients waiting' })
        }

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
        entry.consultationStartedAt = nextStatus === 'in-consultation'
            ? new Date()
            : null
        await entry.save()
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
