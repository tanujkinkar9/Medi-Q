const QueueCounter = require('../models/QueueCounter')

const DEFAULT_AVERAGE_CONSULTATION_MINUTES = 15

const getRemainingConsultationMinutes = (
    startedAt,
    averageConsultationMinutes = DEFAULT_AVERAGE_CONSULTATION_MINUTES,
    now = new Date()
) => {
    const startTime = startedAt ? new Date(startedAt).getTime() : Number.NaN
    const elapsedMinutes = Number.isFinite(startTime)
        ? Math.max(0, (now.getTime() - startTime) / 60000)
        : 0
    return Math.max(1, Math.ceil(averageConsultationMinutes - elapsedMinutes))
}

const getBreakEndTime = (durationMinutes, now = new Date()) =>
    new Date(now.getTime() + durationMinutes * 60000)

const getClinicBreakUntil = (doctors, now = new Date()) => {
    if (!doctors.length) return null
    const activeBreaks = doctors.map((doctor) => {
        const breakUntil = doctor.breakUntil ? new Date(doctor.breakUntil) : null
        return breakUntil && breakUntil > now ? breakUntil : null
    })
    if (activeBreaks.some((breakUntil) => !breakUntil)) return null
    return new Date(Math.min(...activeBreaks.map((breakUntil) => breakUntil.getTime())))
}

const addEstimatedWait = (
    queue,
    averageConsultationMinutes = DEFAULT_AVERAGE_CONSULTATION_MINUTES,
    now = new Date(),
    clinicBreakUntil = null
) => {
    let waitBeforeNextPatient = clinicBreakUntil && clinicBreakUntil > now
        ? Math.ceil((clinicBreakUntil.getTime() - now.getTime()) / 60000)
        : 0
    return queue.map((entry) => {
        const plainEntry = typeof entry.toObject === 'function' ? entry.toObject() : entry
        const publicEntry = { ...plainEntry }
        delete publicEntry.consultationStartedAt
        delete publicEntry.consultationDoctorId
        delete publicEntry.createdAt
        if (entry.status === 'in-consultation') {
            const consultationRemainingMinutes = getRemainingConsultationMinutes(
                plainEntry.consultationStartedAt,
                averageConsultationMinutes,
                now
            )
            waitBeforeNextPatient += consultationRemainingMinutes
            return {
                ...publicEntry,
                estimatedWaitMinutes: 0,
                consultationRemainingMinutes
            }
        }

        const estimatedWaitMinutes = waitBeforeNextPatient
        waitBeforeNextPatient += averageConsultationMinutes
        return { ...publicEntry, estimatedWaitMinutes }
    })
}

const getServiceDate = (timezone, date = new Date()) => {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).formatToParts(date)
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
    return `${values.year}-${values.month}-${values.day}`
}

const getNextToken = async (clinicId, serviceDate, session) => {
    try {
        const counter = await QueueCounter.findOneAndUpdate(
            { clinicId, serviceDate },
            { $inc: { value: 1 } },
            { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true, session }
        )
        return `MQ-${String(counter.value).padStart(3, '0')}`
    } catch (error) {
        if (error.code !== 11000) {
            throw error
        }

        const counter = await QueueCounter.findOneAndUpdate(
            { clinicId, serviceDate },
            { $inc: { value: 1 } },
            { returnDocument: 'after', session }
        )
        if (!counter) {
            throw error
        }
        return `MQ-${String(counter.value).padStart(3, '0')}`
    }
}

const slugify = (value) => value
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

const isValidPatient = (name, phone) =>
    typeof name === 'string' &&
    name.trim().length >= 2 &&
    name.trim().length <= 120 &&
    isValidPhone(phone)

const isValidPhone = (phone) =>
    typeof phone === 'string' && /^[6-9]\d{9}$/.test(phone)

const normalizePhone = (phone) => phone.replace(/\D/g, '')

const canTransitionStatus = (current, next) => ({
    waiting: ['in-consultation', 'skipped', 'cancelled'],
    'in-consultation': ['done', 'cancelled']
}[current] || []).includes(next)

const canUpdateStatus = (role, current, next) => {
    if (role === 'doctor') {
        return canTransitionStatus(current, next)
    }
    return ['receptionist', 'clinic-admin'].includes(role) &&
        current === 'waiting' &&
        next === 'cancelled'
}

module.exports = {
    DEFAULT_AVERAGE_CONSULTATION_MINUTES,
    addEstimatedWait,
    getBreakEndTime,
    getClinicBreakUntil,
    getServiceDate,
    getNextToken,
    slugify,
    isValidPhone,
    isValidPatient,
    normalizePhone,
    getRemainingConsultationMinutes,
    canTransitionStatus,
    canUpdateStatus
}
