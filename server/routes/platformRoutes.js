const express = require('express')
const { createClinic, listClinics } = require('../controllers/clinicController')
const {
    listClinicRequests,
    approveClinicRequest,
    dismissClinicRequest
} = require('../controllers/clinicRequestController')
const { requireAuth } = require('../middleware/auth')
const { requireRole } = require('../middleware/role')

const router = express.Router()

router.use(requireAuth, requireRole('platform-admin'))
router.get('/clinics', listClinics)
router.post('/clinics', createClinic)
router.get('/clinic-requests', listClinicRequests)
router.post('/clinic-requests/:id/approve', approveClinicRequest)
router.delete('/clinic-requests/:id', dismissClinicRequest)

module.exports = router
