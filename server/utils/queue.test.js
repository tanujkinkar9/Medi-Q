const test = require('node:test')
const assert = require('node:assert/strict')
const {
    getServiceDate,
    slugify,
    isValidPatient,
    canTransitionStatus,
    canUpdateStatus,
    addEstimatedWait,
    normalizePhone
} = require('./queue')
const { hasValidPasswordLength } = require('./password')

test('password policy permits long passphrases within bcrypt byte limits', () => {
    assert.equal(hasValidPasswordLength('correct horse battery staple'), true)
    assert.equal(hasValidPasswordLength('short'), false)
    assert.equal(hasValidPasswordLength('a'.repeat(73)), false)
    assert.equal(hasValidPasswordLength('🙂'.repeat(18)), true)
    assert.equal(hasValidPasswordLength('🙂'.repeat(19)), false)
})
test('estimated waits use the configured consultation time per patient ahead', () => {
    assert.deepEqual(addEstimatedWait([
        { token: 'MQ-001', status: 'in-consultation' },
        { token: 'MQ-002', status: 'waiting' },
        { token: 'MQ-003', status: 'waiting' }
    ], 11), [
        { token: 'MQ-001', status: 'in-consultation', estimatedWaitMinutes: 0 },
        { token: 'MQ-002', status: 'waiting', estimatedWaitMinutes: 11 },
        { token: 'MQ-003', status: 'waiting', estimatedWaitMinutes: 22 }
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
    assert.equal(isValidPatient('Asha Patel', '+91 98765 43210'), true)
    assert.equal(isValidPatient('A', '9876543210'), false)
    assert.equal(isValidPatient('Asha Patel', '12345'), false)
    assert.equal(isValidPatient('Asha Patel', '12345678901234567'), false)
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
