import { randomBytes } from 'node:crypto'
import { store, hashPassword } from './store.js'

const roles = ['ADMIN','HEALTH_CENTRE','DISTRICT_HOSPITAL']
const username = process.argv[2]?.trim().toLowerCase()
const password = process.env.INITIAL_ADMIN_PASSWORD
const facilityId = process.env.INITIAL_ADMIN_FACILITY_ID || 'central'
const fullName = process.argv.slice(3).join(' ').trim() || 'System administrator'
if(!username || !/^[a-z0-9._-]{3,80}$/.test(username) || !password || password.length<8 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
  console.error('Usage: set INITIAL_ADMIN_PASSWORD to a password with 8+ characters, uppercase, lowercase, a number and a special character, then run npm run create-admin -- -- username "Administrator name"')
  process.exitCode=1
} else {
  const db=await store()
  try {
    const existing=await db.getUser(username)
    if(existing) throw new Error('That username already exists')
    await db.saveUser({id:'USR-'+randomBytes(16).toString('hex'),username,passwordHash:await hashPassword(password),fullName,role:'ADMIN',facilityId,active:true})
    console.log('Administrator created. Sign in with the username and password you supplied.')
  } finally {await db.close()}
}
