// Reporter / authority email must not be exposed to ordinary citizens.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { stubModule } = require('./helpers')

// Fake Mongoose query chain that records what was populated
const calls = []
const makeQuery = (result) => {
  const q = {
    populate (field, select) { calls.push({ field, select }); return q },
    select () { return q },
    sort () { return q },
    then (resolve, reject) { return Promise.resolve(result).then(resolve, reject) }
  }
  return q
}
const fakeIssue = { _id: 'i1', title: 'Pothole', reportedBy: { _id: 'u1', name: 'Asha' } }
stubModule('models/Issue.model.js', {
  find: () => makeQuery([fakeIssue]),
  findById: () => makeQuery(fakeIssue)
})

const { getIssues, getIssueById, reporterFieldsFor } = require('../controllers/issue.controller')
const { getStatus } = require('../controllers/status.controller')

const mockRes = () => {
  const res = { statusCode: 200, body: undefined }
  res.status = (c) => { res.statusCode = c; return res }
  res.json = (b) => { res.body = b; return res }
  return res
}

const citizen = { _id: 'u2', role: 'citizen' }
const authority = { _id: 'a1', role: 'authority' }

test('reporterFieldsFor: citizens get name only, authorities get name and email', () => {
  assert.equal(reporterFieldsFor(citizen), 'name')
  assert.equal(reporterFieldsFor(authority), 'name email')
  assert.equal(reporterFieldsFor(undefined), 'name')
  assert.equal(reporterFieldsFor({ role: 'Authority' }), 'name') // exact role match only
})

test('getIssues: citizen request does not populate reporter email', async () => {
  calls.length = 0
  const res = mockRes()
  await getIssues({ user: citizen }, res)
  assert.equal(res.statusCode, 200)
  assert.deepEqual(calls, [{ field: 'reportedBy', select: 'name' }])
  assert.equal(res.body[0].reportedBy.name, 'Asha') // frontend still gets the name
})

test('getIssues: authority request still includes reporter email', async () => {
  calls.length = 0
  await getIssues({ user: authority }, mockRes())
  assert.deepEqual(calls, [{ field: 'reportedBy', select: 'name email' }])
})

test('getIssueById: citizen gets name only, authority gets email', async () => {
  calls.length = 0
  await getIssueById({ user: citizen, params: { id: 'i1' } }, mockRes())
  await getIssueById({ user: authority, params: { id: 'i1' } }, mockRes())
  assert.deepEqual(calls, [
    { field: 'reportedBy', select: 'name' },
    { field: 'reportedBy', select: 'name email' }
  ])
})

test('getStatus: assigned authority email is not exposed', async () => {
  calls.length = 0
  await getStatus({ user: citizen, params: { issueId: 'i1' } }, mockRes())
  assert.deepEqual(calls, [{ field: 'assignedTo', select: 'name' }])
})

test('no populate call anywhere selects email for a citizen', async () => {
  calls.length = 0
  await getIssues({ user: citizen }, mockRes())
  await getIssueById({ user: citizen, params: { id: 'i1' } }, mockRes())
  await getStatus({ user: citizen, params: { issueId: 'i1' } }, mockRes())
  for (const c of calls) assert.ok(!/email|phone/.test(c.select), `${c.field} selected ${c.select}`)
})
