const mongoose = require('mongoose')
const Clinic = require('../models/Clinic')
const Queue = require('../models/Queue')
const User = require('../models/User')
const {
    addEstimatedWait,
    getServiceDate,
    getNextToken,
    isValidPatient,
    isValidPhone,
    normalizePhone,
    canUpdateStatus,
    getRemainingConsultationMinutes,
    getBreakEndTime,
    getClinicBreakUntil
} = require('../utils/queue')

const publicQueueFields = 'token status consultationStartedAt consultationDoctorId createdAt -_id'
const activeStatuses = ['waiting', 'in-consultation']
const duplicatePhoneMessage = 'An active queue entry already exists for this phone number today.'
const invalidPhoneMessage = 'Phone number must be exactly 10 digits and start with 6-9.'

const getClinicBreakStatus = async (clinicId, now = new Date()) => {
    const doctors = await User.find({
        clinicId,
        role: 'doctor',
        active: true
    }).select('breakUntil').lean()
    return getClinicBreakUntil(doctors, now)
}

const getCurrentQueue = async (clinic, serviceDate) => {
    const queueQuery = Queue.find({
        clinicId: clinic._id,
        serviceDate,
        status: { $in: ['waiting', 'in-consultation'] }
    }).select(publicQueueFields)
    const sortedQueue = queueQuery.sort({ createdAt: 1 })
    return typeof sortedQueue?.lean === 'function'
        ? sortedQueue.lean()
        : sortedQueue
}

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
        const now = new Date()
        const [rawQueue, clinicBreakUntil] = await Promise.all([
            getCurrentQueue(clinic, serviceDate),
            getClinicBreakStatus(clinic._id, now)
        ])
        const queue = addEstimatedWait(
            rawQueue,
            clinic.averageConsultationMinutes,
            now,
            clinicBreakUntil
        )

        return res.status(200).json({
            queue,
            clinicBreakUntil,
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
        const now = new Date()
        const [rawQueue, clinicBreakUntil] = await Promise.all([
            getCurrentQueue(clinic, serviceDate),
            getClinicBreakStatus(clinic._id, now)
        ])
        const queue = addEstimatedWait(
            rawQueue,
            clinic.averageConsultationMinutes,
            now,
            clinicBreakUntil
        )
        const entryIndex = queue.findIndex((queueEntry) => queueEntry.token === token)
        const entry = queue[entryIndex]

        if (!entry) {
            return res.status(404).json({ message: 'Token not found for this clinic today' })
        }

        const peopleAhead = entry.status === 'waiting'
            ? queue.slice(0, entryIndex).filter((queueEntry) => queueEntry.status === 'waiting').length
            : 0
        return res.status(200).json({
            token: entry.token,
            status: entry.status,
            peopleAhead,
            estimatedWaitMinutes: entry.estimatedWaitMinutes,
            clinicBreakUntil,
            ...(entry.status === 'in-consultation' ? {
                consultationRemainingMinutes: getRemainingConsultationMinutes(
                    rawQueue[entryIndex].consultationStartedAt,
                    clinic.averageConsultationMinutes,
                    now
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
        const rawQueue = typeof sortedQueue?.lean === 'function'
            ? await sortedQueue.lean()
            : await sortedQueue
        const now = new Date()
        const clinicBreakUntil = await getClinicBreakStatus(req.user.clinicId, now)
        return res.status(200).json({
            queue: addEstimatedWait(
                rawQueue,
                req.user.clinic.averageConsultationMinutes,
                now,
                clinicBreakUntil
            ),
            doctorBreakUntil: req.user.breakUntil > now ? req.user.breakUntil : null,
            clinicBreakUntil,
            doctorHasConsultation: rawQueue.some((entry) =>
                entry.status === 'in-consultation' &&
                (!entry.consultationDoctorId ||
                    entry.consultationDoctorId.toString() === req.user.id)
            )
        })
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
        const session = await mongoose.startSession()
        let result
        try {
            await session.withTransaction(async () => {
                await User.updateOne(
                    { _id: req.user.id, clinicId: req.user.clinicId },
                    { $set: { breakUntil: null } },
                    { session }
                )
                const existing = await Queue.exists({
                    clinicId: req.user.clinicId,
                    serviceDate,
                    status: 'in-consultation'
                }).session(session)
                if (existing) {
                    result = { status: 409, message: 'A patient is already in consultation' }
                    return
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
                            consultationStartedAt: new Date(),
                            consultationDoctorId: req.user.id
                        }
                    },
                    {
                        returnDocument: 'after',
                        sort: { createdAt: 1 },
                        runValidators: true,
                        session
                    }
                )
                result = queueEntry
                    ? { status: 200, queueEntry }
                    : { status: 404, message: 'There are no patients waiting' }
            })
        } finally {
            await session.endSession()
        }
        if (result.status !== 200) {
            return res.status(result.status).json({ message: result.message })
        }
        return res.status(200).json({ queueEntry: result.queueEntry })
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ message: 'A patient is already in consultation' })
        }
        return next(error)
    }
}

const getDoctorBreak = async (req, res, next) => {
    try {
        const doctor = await User.findById(req.user.id).select('breakUntil').lean()
        const breakUntil = doctor?.breakUntil > new Date() ? doctor.breakUntil : null
        return res.status(200).json({ breakUntil })
    } catch (error) {
        return next(error)
    }
}

const startDoctorBreak = async (req, res, next) => {
    const durationMinutes = req.body?.durationMinutes
    if (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 180) {
        return res.status(400).json({ message: 'Break duration must be a whole number from 1 to 180 minutes.' })
    }
    try {
        const now = new Date()
        const breakUntil = getBreakEndTime(durationMinutes, now)
        const serviceDate = getServiceDate(req.user.clinic.timezone, now)
        const session = await mongoose.startSession()
        let hasConsultation = false
        try {
            await session.withTransaction(async () => {
                hasConsultation = Boolean(await Queue.findOne({
                    clinicId: req.user.clinicId,
                    serviceDate,
                    status: 'in-consultation',
                    consultationDoctorId: { $in: [req.user.id, null] }
                }).session(session))
                if (hasConsultation) return
                await User.updateOne(
                    {
                        _id: req.user.id,
                        clinicId: req.user.clinicId,
                        role: 'doctor',
                        active: true
                    },
                    { $set: { breakUntil } },
                    { session }
                )
            })
        } finally {
            await session.endSession()
        }
        if (hasConsultation) {
            return res.status(409).json({
                message: 'Finish your current consultation before starting a break.'
            })
        }
        return res.status(200).json({ breakUntil })
    } catch (error) {
        return next(error)
    }
}

const endDoctorBreak = async (req, res, next) => {
    try {
        await User.updateOne(
            { _id: req.user.id, clinicId: req.user.clinicId, role: 'doctor' },
            { $set: { breakUntil: null } }
        )
        return res.status(200).json({ breakUntil: null })
    } catch (error) {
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

        if (nextStatus === 'in-consultation') {
            const session = await mongoose.startSession()
            try {
                await session.withTransaction(async () => {
                    await User.updateOne(
                        { _id: req.user.id, clinicId: req.user.clinicId },
                        { $set: { breakUntil: null } },
                        { session }
                    )
                    entry.status = nextStatus
                    entry.consultationStartedAt = new Date()
                    entry.consultationDoctorId = req.user.id
                    await entry.save({ session })
                })
            } finally {
                await session.endSession()
            }
        } else {
            entry.status = nextStatus
            entry.consultationStartedAt = null
            entry.consultationDoctorId = null
            await entry.save()
        }
        return res.status(200).json({ queueEntry: entry })
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ message: 'A patient is already in consultation' })
        }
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
    getDoctorBreak,
    startDoctorBreak,
    endDoctorBreak,
    updateStatus
}
