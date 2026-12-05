const rateLimit = require('express-rate-limit')

// Limits are per client IP (req.ip). In production behind Render's proxy this
// relies on `app.set('trust proxy', 1)` in server.js so req.ip is the real client.
// Counters are kept in memory and reset when the server restarts.

const tooMany = (message) => (req, res, next, options) =>
  res.status(options.statusCode).json({ message })

const createLoginLimiter = (overrides = {}) => rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true, // only failed attempts count
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: tooMany('Too many login attempts. Please try again in 15 minutes.'),
  ...overrides
})

const createRegisterLimiter = (overrides = {}) => rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: tooMany('Too many accounts created from this network. Please try again later.'),
  ...overrides
})

const createChangePasswordLimiter = (overrides = {}) => rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: tooMany('Too many password change attempts. Please try again in 15 minutes.'),
  ...overrides
})

module.exports = {
  loginLimiter: createLoginLimiter(),
  registerLimiter: createRegisterLimiter(),
  changePasswordLimiter: createChangePasswordLimiter(),
  createLoginLimiter,
  createRegisterLimiter,
  createChangePasswordLimiter
}
