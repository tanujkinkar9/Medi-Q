const express = require('express')
const router = express.Router()
const { getStaffQueue, addWalkIn, callNext, updateStatus } = require('../controllers/queueController')
const { requireAuth } = require('../middleware/auth')
const { requireRole } = require('../middleware/role')

router.use(requireAuth)
router.get('/staff', requireRole('doctor', 'receptionist', 'clinic-admin'), getStaffQueue)
router.post('/walk-in', requireRole('doctor', 'receptionist', 'clinic-admin'), addWalkIn)
router.post('/next', requireRole('doctor'), callNext)
router.patch('/:id/status', requireRole('doctor', 'receptionist', 'clinic-admin'), updateStatus)

module.exports = router