import { spawn } from 'node:child_process'
import { resolve } from 'node:path'
import { createServer } from 'vite'

const frontendPort = Number(process.env.FRONTEND_PORT || 5173)
const backendPort = Number(process.env.BACKEND_PORT || 5000)
const frontendPortWasSpecified = Boolean(process.env.FRONTEND_PORT)
process.env.BACKEND_PORT = String(backendPort)
let vite
let backend
let stopping = false
async function stop(code) {
  if (stopping) return
  stopping = true
  if (backend && backend.exitCode === null) backend.kill()
  if (vite) await vite.close()
  process.exitCode = code
}
process.on('SIGINT', () => { void stop(0) })
process.on('SIGTERM', () => { void stop(0) })
try {
  vite = await createServer({
    root:resolve('frontend'),
    server:{port:frontendPort,strictPort:frontendPortWasSpecified}
  })
  await vite.listen()
  const listeningPort=vite.httpServer?.address()?.port||frontendPort
  const localOrigins=[`http://localhost:${listeningPort}`,`http://127.0.0.1:${listeningPort}`]
  const allowedOrigins=[...new Set([...localOrigins,...(process.env.APP_ORIGINS||'').split(',').map(origin=>origin.trim()).filter(Boolean)])].join(',')
  backend = spawn(process.execPath, ['--env-file-if-exists=.env','server/index.js'], {
    cwd:resolve('backend'), stdio:'inherit', env:{...process.env,PORT:String(backendPort),APP_ORIGINS:allowedOrigins}
  })
  backend.on('error', error=>{console.error(error.message);void stop(1)})
  backend.on('exit', code=>{if(!stopping){console.error('Backend stopped');void stop(code || 1)}})
  vite.printUrls()
} catch (error) {
  console.error(error.message)
  console.error('If the frontend port is already in use, stop the previous development server or set FRONTEND_PORT.')
  await stop(1)
}
