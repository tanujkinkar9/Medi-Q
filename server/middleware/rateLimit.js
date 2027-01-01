const { rateLimit, ipKeyGenerator } = require('express-rate-limit')

const createRateLimit = (limit, message, windowMs = 15 * 60 * 1000) => rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { message },
    keyGenerator: (req) => req.ip ? ipKeyGenerator(req.ip) : 'unknown'
})

const loginRateLimit = createRateLimit(
    10,
    'Too many sign-in attempts. Please wait 15 minutes and try again.'
)
const invitationRateLimit = createRateLimit(
    10,
    'Too many invitation attempts. Please wait 15 minutes and try again.'
)
const queueJoinRateLimit = createRateLimit(
    300,
    'Too many queue requests from this network. Please wait and try again.'
)
const publicClinicListRateLimit = createRateLimit(
    60,
    'Too many clinic list requests. Please wait and try again.'
)
const clinicSetupRequestRateLimit = createRateLimit(
    5,
    'Too many clinic setup requests. Please wait an hour and try again.',
    60 * 60 * 1000
)

module.exports = {
    loginRateLimit,
    invitationRateLimit,
    queueJoinRateLimit,
    publicClinicListRateLimit,
    clinicSetupRequestRateLimit
}
