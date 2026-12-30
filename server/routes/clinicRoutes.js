const express = require('express')
const { getPublicClinic } = require('../controllers/clinicController')
const {
    joinQueue,
    getQueue,
    getPatientQueueStatus
} = require('../controllers/queueController')
const { requestClinicSetup } = require('../controllers/clinicRequestController')
const {
    queueJoinRateLimit,
    clinicSetupRequestRateLimit
} = require('../middleware/rateLimit')

const router = express.Router()

router.post('/requests', clinicSetupRequestRateLimit, requestClinicSetup)
router.get('/:slug', getPublicClinic)
router.post('/:slug/queue', queueJoinRateLimit, joinQueue)
router.get('/:slug/queue', getQueue)
router.get('/:slug/queue/:token', getPatientQueueStatus)

module.exports = router
