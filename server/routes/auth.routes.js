const express = require('express')
const router = express.Router()
const { registerUser, loginUser, getMe, changePassword } = require('../controllers/auth.controller')
const { protect } = require('../middleware/authMiddleware')
const { loginLimiter, registerLimiter, changePasswordLimiter } = require('../middleware/rateLimiter')

router.post('/register', registerLimiter, registerUser)
router.post('/login', loginLimiter, loginUser)
router.get('/me', protect, getMe)
router.put('/change-password', changePasswordLimiter, protect, changePassword)

module.exports = router
