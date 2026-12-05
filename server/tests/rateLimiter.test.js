// Login, registration and password-change endpoints must be rate limited.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const express = require('express')
const { stubModule, listen } = require('./helpers')

// Stub the controllers and auth middleware so the real router can be
// exercised without MongoDB. "good" passwords succeed, anything else fails.
stubModule('controllers/auth.controller.js', {
  registerUser: (req, res) => res.status(201).json({ ok: true }),
  loginUser: (req, res) => req.body.password === 'good'
    ? res.status(200).json({ token: 't' })
    : res.status(401).json({ message: 'Invalid email or password' }),
  getMe: (req, res) => res.json({}),
  changePassword: (req, res) => req.body.currentPassword === 'good'
    ? res.status(200).json({ message: 'ok' })
    : res.status(400).json({ message: 'Current password incorrect' })
})
stubModule('middleware/authMiddleware.js', { protect: (req, res, next) => next() })

const authRoutes = require('../routes/auth.routes')
const { createLoginLimiter } = require('../middleware/rateLimiter')

// Fresh app per test so in-memory limiter counters start at zero
const freshApp = () => {
  for (const key of Object.keys(require.cache)) {
    if (key.endsWith('rateLimiter.js') || key.endsWith('auth.routes.js')) delete require.cache[key]
  }
  const app = express()
  app.set('trust proxy', 1)
  app.use(express.json())
  app.use('/api/auth', require('../routes/auth.routes'))
  return app
}

const send = (url, method, path, body, ip = '203.0.113.1') => fetch(url + path, {
  method,
  headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip },
  body: JSON.stringify(body)
})

test('auth router is exported', () => assert.equal(typeof authRoutes, 'function'))

test('login: 11th failed attempt from the same IP is blocked with 429 JSON', async () => {
  const srv = await listen(freshApp())
  try {
    for (let i = 0; i < 10; i++) {
      const r = await send(srv.url, 'POST', '/api/auth/login', { email: 'a@b.c', password: 'bad' })
      assert.equal(r.status, 401)
    }
    const blocked = await send(srv.url, 'POST', '/api/auth/login', { email: 'a@b.c', password: 'bad' })
    assert.equal(blocked.status, 429)
    assert.match((await blocked.json()).message, /Too many login attempts/)
    // Even the right password is blocked until the window resets
    const good = await send(srv.url, 'POST', '/api/auth/login', { email: 'a@b.c', password: 'good' })
    assert.equal(good.status, 429)
  } finally { await srv.close() }
})

test('login: successful logins do not count towards the limit', async () => {
  const srv = await listen(freshApp())
  try {
    for (let i = 0; i < 20; i++) {
      const r = await send(srv.url, 'POST', '/api/auth/login', { password: 'good' })
      assert.equal(r.status, 200)
    }
  } finally { await srv.close() }
})

test('login: different client IPs are limited independently (trust proxy)', async () => {
  const srv = await listen(freshApp())
  try {
    for (let i = 0; i < 11; i++) await send(srv.url, 'POST', '/api/auth/login', { password: 'bad' }, '203.0.113.1')
    const other = await send(srv.url, 'POST', '/api/auth/login', { password: 'bad' }, '198.51.100.7')
    assert.equal(other.status, 401)
  } finally { await srv.close() }
})

test('register: 6th registration from the same IP within an hour is blocked', async () => {
  const srv = await listen(freshApp())
  try {
    for (let i = 0; i < 5; i++) {
      const r = await send(srv.url, 'POST', '/api/auth/register', { email: `u${i}@x.y` })
      assert.equal(r.status, 201)
    }
    const blocked = await send(srv.url, 'POST', '/api/auth/register', { email: 'u6@x.y' })
    assert.equal(blocked.status, 429)
    assert.match((await blocked.json()).message, /Too many accounts/)
  } finally { await srv.close() }
})

test('change-password: 11th wrong current password is blocked', async () => {
  const srv = await listen(freshApp())
  try {
    for (let i = 0; i < 10; i++) {
      const r = await send(srv.url, 'PUT', '/api/auth/change-password', { currentPassword: 'bad', newPassword: 'newpass1' })
      assert.equal(r.status, 400)
    }
    const blocked = await send(srv.url, 'PUT', '/api/auth/change-password', { currentPassword: 'bad', newPassword: 'newpass1' })
    assert.equal(blocked.status, 429)
  } finally { await srv.close() }
})

test('rate-limit headers are sent so clients can see remaining attempts', async () => {
  const app = express()
  app.set('trust proxy', 1)
  app.post('/login', createLoginLimiter(), (req, res) => res.status(401).end())
  const srv = await listen(app)
  try {
    const r = await send(srv.url, 'POST', '/login', {})
    assert.ok(r.headers.get('ratelimit'), 'RateLimit header present')
  } finally { await srv.close() }
})
