const express = require('express')
const {
    listStaff,
    createStaff,
    updateStaffActive,
    revokeInvitation
} = require('../controllers/staffController')
const { requireAuth } = require('../middleware/auth')
const { requireRole } = require('../middleware/role')

const router = express.Router()

router.use(requireAuth, requireRole('clinic-admin'))
router.get('/staff', listStaff)
router.post('/staff', createStaff)
router.patch('/staff/:id/active', updateStaffActive)
router.delete('/staff/invitations/:id', revokeInvitation)

module.exports = router
