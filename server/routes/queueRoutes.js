const express = require('express')
const router = express.Router()
const {
    getStaffQueue,
    addWalkIn,
    callNext,
    getDoctorBreak,
    startDoctorBreak,
    endDoctorBreak,
    updateStatus
} = require('../controllers/queueController')
const { requireAuth } = require('../middleware/auth')
const { requireRole } = require('../middleware/role')

router.use(requireAuth)
router.get('/staff', requireRole('doctor', 'receptionist', 'clinic-admin'), getStaffQueue)
router.get('/break', requireRole('doctor'), getDoctorBreak)
router.post('/break', requireRole('doctor'), startDoctorBreak)
router.delete('/break', requireRole('doctor'), endDoctorBreak)
router.post('/walk-in', requireRole('doctor', 'receptionist', 'clinic-admin'), addWalkIn)
router.post('/next', requireRole('doctor'), callNext)
router.patch('/:id/status', requireRole('doctor', 'receptionist', 'clinic-admin'), updateStatus)

module.exports = router