const express = require('express')
const router = express.Router()
const { loginUser, getSession, logoutUser } = require('../controllers/authController')
const { requireAuth } = require('../middleware/auth')
const { getInvitation, acceptInvitation } = require('../controllers/invitationController')
const { loginRateLimit, invitationRateLimit } = require('../middleware/rateLimit')

router.get('/invitations/:token', invitationRateLimit, getInvitation)
router.post('/invitations/:token/accept', invitationRateLimit, acceptInvitation)
router.post('/login', loginRateLimit, loginUser)
router.get('/me', requireAuth, getSession)
router.post('/logout', logoutUser)

module.exports = router