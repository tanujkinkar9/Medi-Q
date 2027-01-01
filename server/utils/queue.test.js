const test = require('node:test')
const assert = require('node:assert/strict')
const {
    getServiceDate,
    slugify,
    isValidPatient,
    canTransitionStatus,
    canUpdateStatus,
    addEstimatedWait,
    normalizePhone,
    isValidPhone,
    getRemainingConsultationMinutes,
    getBreakEndTime,
    getClinicBreakUntil
} = require('./queue')
const { hasValidPasswordLength } = require('./password')

test('password policy permits long passphrases within bcrypt byte limits', () => {
    assert.equal(hasValidPasswordLength('correct horse battery staple'), true)
    assert.equal(hasValidPasswordLength('short'), false)
    assert.equal(hasValidPasswordLength('a'.repeat(73)), false)
    assert.equal(hasValidPasswordLength('🙂'.repeat(18)), true)
    assert.equal(hasValidPasswordLength('🙂'.repeat(19)), false)
})
test('estimated waits count down from the current consultation start time', () => {
    const now = new Date('2026-03-01T10:10:00.000Z')
    assert.deepEqual(addEstimatedWait([
        {
            token: 'MQ-001',
            status: 'in-consultation',
            consultationStartedAt: new Date('2026-03-01T10:00:00.000Z')
        },
        { token: 'MQ-002', status: 'waiting' },
        { token: 'MQ-003', status: 'waiting' }
    ], 11, now), [
        {
            token: 'MQ-001',
            status: 'in-consultation',
            estimatedWaitMinutes: 0,
            consultationRemainingMinutes: 1
        },
        { token: 'MQ-002', status: 'waiting', estimatedWaitMinutes: 1 },
        { token: 'MQ-003', status: 'waiting', estimatedWaitMinutes: 12 }
    ])
})

test('phone normalization removes formatting while preserving entered digits', () => {
    assert.equal(normalizePhone('+91 (987) 654-3210'), '919876543210')
    assert.equal(normalizePhone('98765 43210'), '9876543210')
})

test('service dates follow the clinic timezone, including day boundaries', () => {
    const justBeforeUtcMidnight = new Date('2026-03-01T20:00:00.000Z')
    assert.equal(getServiceDate('Asia/Kolkata', justBeforeUtcMidnight), '2026-03-02')
    assert.equal(getServiceDate('UTC', justBeforeUtcMidnight), '2026-03-01')
})

test('clinic slugs normalize names to URL-safe lowercase', () => {
    assert.equal(slugify('  City Health & Wellness  '), 'city-health-wellness')
    assert.equal(slugify(''), '')
})

test('patient contact input is bounded and validated', () => {
    assert.equal(isValidPatient('Asha Patel', '9876543210'), true)
    assert.equal(isValidPatient('A', '9876543210'), false)
    assert.equal(isValidPhone('6876543210'), true)
    assert.equal(isValidPhone('5876543210'), false)
    assert.equal(isValidPhone('987654321'), false)
    assert.equal(isValidPhone('98765432100'), false)
    assert.equal(isValidPhone('98765 43210'), false)
    assert.equal(isValidPhone('98765abc210'), false)
})

test('an overrun consultation keeps at least one minute remaining', () => {
    assert.equal(getRemainingConsultationMinutes(
        '2026-03-01T09:00:00.000Z',
        11,
        new Date('2026-03-01T10:00:00.000Z')
    ), 1)
})

test('doctor breaks start at exact server time and contribute to every wait estimate', () => {
    const now = new Date('2026-03-01T10:00:00.000Z')
    const breakUntil = getBreakEndTime(15, now)
    assert.equal(breakUntil.toISOString(), '2026-03-01T10:15:00.000Z')
    assert.deepEqual(addEstimatedWait([
        { token: 'MQ-001', status: 'waiting' },
        { token: 'MQ-002', status: 'waiting' }
    ], 11, now, breakUntil).map(({ estimatedWaitMinutes }) => estimatedWaitMinutes), [15, 26])
})

test('ending early and expiry remove break delay from estimates', () => {
    const now = new Date('2026-03-01T10:15:00.000Z')
    const endedEarly = getClinicBreakUntil([{ breakUntil: null }], now)
    const expired = getClinicBreakUntil([
        { breakUntil: new Date('2026-03-01T10:15:00.000Z') }
    ], now)
    assert.equal(endedEarly, null)
    assert.equal(expired, null)
    assert.deepEqual(addEstimatedWait([
        { token: 'MQ-001', status: 'waiting' }
    ], 11, now, expired).map(({ estimatedWaitMinutes }) => estimatedWaitMinutes), [0])
})

test('a break delays estimates only when every active doctor is away', () => {
    const now = new Date('2026-03-01T10:00:00.000Z')
    const oneDoctorAvailable = getClinicBreakUntil([
        { breakUntil: new Date('2026-03-01T10:20:00.000Z') },
        { breakUntil: null }
    ], now)
    const firstDoctorBack = getClinicBreakUntil([
        { breakUntil: new Date('2026-03-01T10:20:00.000Z') },
        { breakUntil: new Date('2026-03-01T10:10:00.000Z') }
    ], now)
    assert.equal(oneDoctorAvailable, null)
    assert.equal(firstDoctorBack.toISOString(), '2026-03-01T10:10:00.000Z')
    assert.deepEqual(addEstimatedWait([
        { token: 'MQ-001', status: 'waiting' }
    ], 11, now, firstDoctorBack).map(({ estimatedWaitMinutes }) => estimatedWaitMinutes), [10])
})

test('queue transitions allow normal progress and reject reopening completed tokens', () => {
    assert.equal(canTransitionStatus('waiting', 'in-consultation'), true)
    assert.equal(canTransitionStatus('in-consultation', 'done'), true)
    assert.equal(canTransitionStatus('waiting', 'done'), false)
    assert.equal(canTransitionStatus('done', 'waiting'), false)
    assert.equal(canTransitionStatus('waiting', 'unknown'), false)
})

test('only doctors can start or complete consultations; reception can cancel a waiting token', () => {
    assert.equal(canUpdateStatus('doctor', 'waiting', 'in-consultation'), true)
    assert.equal(canUpdateStatus('doctor', 'in-consultation', 'done'), true)
    assert.equal(canUpdateStatus('receptionist', 'waiting', 'cancelled'), true)
    assert.equal(canUpdateStatus('receptionist', 'waiting', 'done'), false)
    assert.equal(canUpdateStatus('receptionist', 'in-consultation', 'cancelled'), false)
})
