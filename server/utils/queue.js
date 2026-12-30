const QueueCounter = require('../models/QueueCounter')

const ESTIMATED_MINUTES_PER_PATIENT = 15

const addEstimatedWait = (queue) => queue.map((entry, index) => ({
    ...(typeof entry.toObject === 'function' ? entry.toObject() : entry),
    estimatedWaitMinutes: entry.status === 'in-consultation'
        ? 0
        : index * ESTIMATED_MINUTES_PER_PATIENT
}))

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
    typeof phone === 'string' &&
    /^[+]?[\d\s().-]{7,30}$/.test(phone.trim()) &&
    phone.replace(/\D/g, '').length >= 7 &&
    phone.replace(/\D/g, '').length <= 15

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
    ESTIMATED_MINUTES_PER_PATIENT,
    addEstimatedWait,
    getServiceDate,
    getNextToken,
    slugify,
    isValidPatient,
    canTransitionStatus,
    canUpdateStatus
}
