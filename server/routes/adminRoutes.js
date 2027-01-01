const express = require('express')
const {
    listStaff,
    createStaff,
    updateStaffActive,
    revokeInvitation,
    getClinicSettings,
    updateClinicSettings
} = require('../controllers/staffController')
const { requireAuth } = require('../middleware/auth')
const { requireRole } = require('../middleware/role')

const router = express.Router()

router.use(requireAuth, requireRole('clinic-admin'))
router.get('/clinic/settings', getClinicSettings)
router.patch('/clinic/settings', updateClinicSettings)
router.get('/staff', listStaff)
router.post('/staff', createStaff)
router.patch('/staff/:id/active', updateStaffActive)
router.delete('/staff/invitations/:id', revokeInvitation)

module.exports = router
