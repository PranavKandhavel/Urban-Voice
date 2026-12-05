const Module = require('module')
const path = require('path')

// Replace a project module with a stub before anything requires it.
// Each test file runs in its own process under `node --test`, so stubs never leak.
const stubModule = (relativePath, exports) => {
  const filename = require.resolve(path.join(__dirname, '..', relativePath))
  const m = new Module(filename)
  m.filename = filename
  m.exports = exports
  m.loaded = true
  require.cache[filename] = m
}

// Start an express app on a random port; returns { url, close }.
const listen = (app) => new Promise((resolve) => {
  const server = app.listen(0, '127.0.0.1', () => {
    const { port } = server.address()
    resolve({
      url: `http://127.0.0.1:${port}`,
      close: () => new Promise((r) => server.close(r))
    })
  })
})

module.exports = { stubModule, listen }
