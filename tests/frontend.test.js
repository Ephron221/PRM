import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { fileURLToPath } from 'node:url'

test('frontend development server serves the application and TypeScript entry', async () => {
  const root = fileURLToPath(new URL('../frontend/', import.meta.url))
  const server = await createServer({root, server:{host:'127.0.0.1',port:0}, logLevel:'silent'})
  try {
    await server.listen()
    const port = server.httpServer.address().port
    const page = await fetch('http://127.0.0.1:'+port+'/')
    assert.equal(page.status,200)
    assert.match(await page.text(),/src="\/src\/main.tsx"/)
    const entry = await fetch('http://127.0.0.1:'+port+'/src/main.tsx')
    assert.equal(entry.status,200)
    assert.match(await entry.text(),/ReferralForm/)
  } finally {
    await server.close()
  }
})
