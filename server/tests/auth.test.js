// JWT algorithm restriction, startup secret check, and safe auth error responses.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const path = require('path')
const os = require('os')
const { spawnSync } = require('child_process')
const jwt = require('jsonwebtoken')
const { stubModule } = require('./helpers')

process.env.JWT_SECRET = 'test-secret-for-unit-tests-only'

const fakeUser = { _id: 'u1', name: 'Asha', role: 'citizen' }
stubModule('models/User.model.js', {
  findById: () => ({ select: () => Promise.resolve(fakeUser) })
})

const { protect } = require('../middleware/authMiddleware')
const { handleAuthError } = require('../controllers/auth.controller')

const runProtect = async (authorization) => {
  const req = { headers: authorization ? { authorization } : {} }
  const res = { statusCode: 200, body: null }
  res.status = (c) => { res.statusCode = c; return res }
  res.json = (b) => { res.body = b; return res }
  let nextCalled = false
  await protect(req, res, () => { nextCalled = true })
  return { req, res, nextCalled }
}

test('protect: accepts a valid HS256 token', async () => {
  const token = jwt.sign({ id: 'u1' }, process.env.JWT_SECRET, { algorithm: 'HS256' })
  const { req, nextCalled } = await runProtect(`Bearer ${token}`)
  assert.equal(nextCalled, true)
  assert.equal(req.user.name, 'Asha')
})

test('protect: accepts a token signed with the default options (existing sessions)', async () => {
  const token = jwt.sign({ id: 'u1' }, process.env.JWT_SECRET, { expiresIn: '30d' })
  const { nextCalled } = await runProtect(`Bearer ${token}`)
  assert.equal(nextCalled, true)
})

test('protect: rejects a token signed with a different HMAC algorithm', async () => {
  const token = jwt.sign({ id: 'u1' }, process.env.JWT_SECRET, { algorithm: 'HS512' })
  const { res, nextCalled } = await runProtect(`Bearer ${token}`)
  assert.equal(nextCalled, false)
  assert.equal(res.statusCode, 401)
})

test('protect: rejects an unsigned (alg=none) token', async () => {
  const token = jwt.sign({ id: 'u1' }, null, { algorithm: 'none' })
  const { res, nextCalled } = await runProtect(`Bearer ${token}`)
  assert.equal(nextCalled, false)
  assert.equal(res.statusCode, 401)
})

test('protect: rejects a token signed with the wrong secret', async () => {
  const token = jwt.sign({ id: 'u1' }, 'attacker-secret', { algorithm: 'HS256' })
  const { res } = await runProtect(`Bearer ${token}`)
  assert.equal(res.statusCode, 401)
})

test('protect: rejects a missing token', async () => {
  const { res, nextCalled } = await runProtect(undefined)
  assert.equal(nextCalled, false)
  assert.equal(res.statusCode, 401)
})

const mockRes = () => {
  const res = { statusCode: 200, body: null }
  res.status = (c) => { res.statusCode = c; return res }
  res.json = (b) => { res.body = b; return res }
  return res
}

test('handleAuthError: unexpected errors return a generic 500 without internals', () => {
  const res = mockRes()
  const origError = console.error
  let logged = null
  console.error = (...args) => { logged = args }
  try {
    handleAuthError(res, new Error('MongoNetworkError: connection to cluster0.abcde.mongodb.net refused'))
  } finally { console.error = origError }
  assert.equal(res.statusCode, 500)
  assert.equal(res.body.message, 'Server error. Please try again later.')
  assert.ok(logged, 'real error is logged on the server')
})

test('handleAuthError: duplicate key returns generic "User already exists"', () => {
  const res = mockRes()
  const err = Object.assign(new Error('E11000 duplicate key error collection: users index: phone_1 dup key: { phone: "9999999999" }'), { code: 11000 })
  handleAuthError(res, err)
  assert.equal(res.statusCode, 400)
  assert.equal(res.body.message, 'User already exists')
  assert.ok(!/phone|9999/.test(res.body.message))
})

test('handleAuthError: validation errors give useful messages but never echo the password', () => {
  const res = mockRes()
  const err = {
    name: 'ValidationError',
    errors: {
      phone: { kind: 'required', path: 'phone', message: 'Phone is required' },
      password: { kind: 'minlength', path: 'password', message: 'Path `password` (`abc`) is shorter than the minimum allowed length (6).' }
    }
  }
  handleAuthError(res, err)
  assert.equal(res.statusCode, 400)
  assert.match(res.body.message, /Phone is required/)
  assert.match(res.body.message, /password is too short/)
  assert.ok(!res.body.message.includes('abc'))
})

test('server refuses to start when JWT_SECRET is missing', () => {
  const env = { ...process.env }
  delete env.JWT_SECRET
  delete env.MONGO_URI
  // Run from a temp dir so dotenv cannot pick up a local .env file
  const result = spawnSync(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    cwd: os.tmpdir(), env, encoding: 'utf8', timeout: 15000
  })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /JWT_SECRET/)
})
