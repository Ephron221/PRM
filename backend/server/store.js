import { mkdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import mysql from 'mysql2/promise'
const scrypt=promisify(scryptCallback)
let pending
function store(){
  if(!pending) pending=initialize().catch(error=>{pending=undefined;throw error})
  return pending
}
async function initialize(){
  if(process.env.DATABASE_URL){
    const address=new URL(process.env.DATABASE_URL)
    const pool=mysql.createPool({
      host:address.hostname,port:Number(address.port||3306),
      user:decodeURIComponent(address.username),password:decodeURIComponent(address.password),
      database:decodeURIComponent(address.pathname.replace(/^\//,'')),
      ssl:process.env.DB_TLS==='true'?{rejectUnauthorized:true}:undefined,
      connectionLimit:10,connectTimeout:8000,enableKeepAlive:true
    })
    await pool.execute(`CREATE TABLE IF NOT EXISTS audit_logs (
      id VARCHAR(64) PRIMARY KEY, actor_id VARCHAR(64) NOT NULL, actor_name VARCHAR(255) NOT NULL,
      action VARCHAR(64) NOT NULL, entity_type VARCHAR(64) NOT NULL, entity_id VARCHAR(128) NOT NULL,
      details JSON NOT NULL, created_at VARCHAR(32) NOT NULL, INDEX idx_audit_created (created_at)
    )`)
    return {
      async all(sql,params=[]){const [rows]=await pool.execute(sql,params);return rows},
      async saveReferral(r){await pool.execute('INSERT INTO referrals (id,patient_name,status,created_at,from_facility_id,to_facility_id,payload) VALUES (?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE patient_name=VALUES(patient_name),status=VALUES(status),created_at=VALUES(created_at),from_facility_id=VALUES(from_facility_id),to_facility_id=VALUES(to_facility_id),payload=VALUES(payload)',[r.id,r.name,r.status,r.created,r.fromFacilityId||'',r.toFacilityId||'',JSON.stringify(r)])},
      async savePatient(p){await pool.execute('INSERT INTO patients (id,name,facility_id,payload) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE name=VALUES(name),facility_id=VALUES(facility_id),payload=VALUES(payload)',[p.id,p.name,p.facilityId||'',JSON.stringify(p)])},
      async saveSettings(s){await pool.execute('INSERT INTO workspace_settings (setting_key,payload) VALUES (?,?) ON DUPLICATE KEY UPDATE payload=VALUES(payload)',['facilities',JSON.stringify(s)])},
      async getUser(username){const [rows]=await pool.execute('SELECT id,username,password_hash,full_name,role,facility_id,active FROM users WHERE username=? LIMIT 1',[username]);return rows[0]||null},
      async saveUser(u){await pool.execute('INSERT INTO users (id,username,password_hash,full_name,role,facility_id,active) VALUES (?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE username=VALUES(username),password_hash=VALUES(password_hash),full_name=VALUES(full_name),role=VALUES(role),facility_id=VALUES(facility_id),active=VALUES(active)',[u.id,u.username,u.passwordHash,u.fullName,u.role,u.facilityId,u.active])},
      async updatePassword(id,passwordHash){await pool.execute('UPDATE users SET password_hash=? WHERE id=?',[passwordHash,id])},
      async allUsers(){const [rows]=await pool.execute('SELECT id,username,full_name,role,facility_id,active FROM users');return rows},
      async setUserActive(id,active){const [result]=await pool.execute('UPDATE users SET active=? WHERE id=?',[active?1:0,id]);return result.affectedRows>0},
      async setUserFacility(id,facilityId){const [result]=await pool.execute('UPDATE users SET facility_id=? WHERE id=?',[facilityId,id]);return result.affectedRows>0},
      async getSession(id){const [rows]=await pool.execute('SELECT payload,expires_at FROM sessions WHERE id=?',[id]);if(!rows.length)return null;const payload=typeof rows[0].payload==='string'?JSON.parse(rows[0].payload):rows[0].payload;if(Number(rows[0].expires_at)<Date.now()){await pool.execute('DELETE FROM sessions WHERE id=?',[id]);return null}return payload},
      async setSession(id,payload,expires){await pool.execute('INSERT INTO sessions (id,payload,expires_at) VALUES (?,?,?) ON DUPLICATE KEY UPDATE payload=VALUES(payload),expires_at=VALUES(expires_at)',[id,JSON.stringify(payload),expires])},
      async deleteSession(id){await pool.execute('DELETE FROM sessions WHERE id=?',[id])},
      async deletePatient(id){const [result]=await pool.execute('DELETE FROM patients WHERE id=?',[id]);return result.affectedRows>0},
      async deleteReferral(id){const [result]=await pool.execute('DELETE FROM referrals WHERE id=?',[id]);return result.affectedRows>0},
      async deleteUser(id){const [result]=await pool.execute('DELETE FROM users WHERE id=?',[id]);return result.affectedRows>0},
      async addAuditLog(log){await pool.execute('INSERT INTO audit_logs (id,actor_id,actor_name,action,entity_type,entity_id,details,created_at) VALUES (?,?,?,?,?,?,?,?)',[log.id,log.actorId,log.actorName,log.action,log.entityType,log.entityId,JSON.stringify(log.details||{}),log.createdAt])},
      async auditLogs(){const [rows]=await pool.execute('SELECT id,actor_id,actor_name,action,entity_type,entity_id,details,created_at FROM audit_logs ORDER BY created_at DESC LIMIT 500');return rows.map(row=>({...row,details:typeof row.details==='string'?JSON.parse(row.details):row.details}))},
      async clearAuditLogs(){await pool.execute('DELETE FROM audit_logs')},
      async close(){await pool.end()}
    }
  }
  if(process.env.VERCEL) throw new Error('Database connection is not configured')
  const {DatabaseSync}=await import('node:sqlite')
  const directory=fileURLToPath(new URL('../data/',import.meta.url))
  mkdirSync(directory,{recursive:true})
  const db=new DatabaseSync(process.env.REFERRAL_SQLITE_PATH||directory+'referrals.sqlite')
  db.exec(readFileSync(fileURLToPath(new URL('../../database/002_referrals_sqlite.sql',import.meta.url)),'utf8'))
  db.exec(`CREATE TABLE IF NOT EXISTS audit_logs (id TEXT PRIMARY KEY, actor_id TEXT NOT NULL, actor_name TEXT NOT NULL, action TEXT NOT NULL, entity_type TEXT NOT NULL, entity_id TEXT NOT NULL, details TEXT NOT NULL, created_at TEXT NOT NULL)`)
  db.exec('CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at)')
  const referralCols=db.prepare('PRAGMA table_info(referrals)').all().map(x=>x.name)
  if(!referralCols.includes('from_facility_id')) db.exec("ALTER TABLE referrals ADD COLUMN from_facility_id TEXT NOT NULL DEFAULT ''")
  if(!referralCols.includes('to_facility_id')) db.exec("ALTER TABLE referrals ADD COLUMN to_facility_id TEXT NOT NULL DEFAULT ''")
  const patientCols=db.prepare('PRAGMA table_info(patients)').all().map(x=>x.name)
  if(!patientCols.includes('facility_id')) db.exec("ALTER TABLE patients ADD COLUMN facility_id TEXT NOT NULL DEFAULT ''")
  return {
    async all(sql,params=[]){return db.prepare(sql).all(...params)},
    async saveReferral(r){db.prepare('INSERT INTO referrals (id,patient_name,status,created_at,from_facility_id,to_facility_id,payload) VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET patient_name=excluded.patient_name,status=excluded.status,created_at=excluded.created_at,from_facility_id=excluded.from_facility_id,to_facility_id=excluded.to_facility_id,payload=excluded.payload').run(r.id,r.name,r.status,r.created,r.fromFacilityId||'',r.toFacilityId||'',JSON.stringify(r))},
    async savePatient(p){db.prepare('INSERT INTO patients (id,name,facility_id,payload) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,facility_id=excluded.facility_id,payload=excluded.payload').run(p.id,p.name,p.facilityId||'',JSON.stringify(p))},
    async saveSettings(s){db.prepare('INSERT INTO workspace_settings (setting_key,payload) VALUES (?,?) ON CONFLICT(setting_key) DO UPDATE SET payload=excluded.payload').run('facilities',JSON.stringify(s))},
    async getUser(username){return db.prepare('SELECT id,username,password_hash,full_name,role,facility_id,active FROM users WHERE username=? LIMIT 1').get(username)||null},
    async saveUser(u){db.prepare('INSERT INTO users (id,username,password_hash,full_name,role,facility_id,active) VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET username=excluded.username,password_hash=excluded.password_hash,full_name=excluded.full_name,role=excluded.role,facility_id=excluded.facility_id,active=excluded.active').run(u.id,u.username,u.passwordHash,u.fullName,u.role,u.facilityId,u.active?1:0)},
    async updatePassword(id,passwordHash){db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(passwordHash,id)},
    async allUsers(){return db.prepare('SELECT id,username,full_name,role,facility_id,active FROM users').all().map(u=>({...u,active:Boolean(u.active)}))},
    async setUserActive(id,active){return Number(db.prepare('UPDATE users SET active=? WHERE id=?').run(active?1:0,id).changes)>0},
    async setUserFacility(id,facilityId){return Number(db.prepare('UPDATE users SET facility_id=? WHERE id=?').run(facilityId,id).changes)>0},
    async getSession(id){const row=db.prepare('SELECT payload,expires_at FROM sessions WHERE id=?').get(id);if(!row)return null;if(row.expires_at<Date.now()){db.prepare('DELETE FROM sessions WHERE id=?').run(id);return null}return JSON.parse(row.payload)},
    async setSession(id,payload,expires){db.prepare('INSERT INTO sessions (id,payload,expires_at) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,expires_at=excluded.expires_at').run(id,JSON.stringify(payload),expires)},
    async deleteSession(id){db.prepare('DELETE FROM sessions WHERE id=?').run(id)},
    async deletePatient(id){return Number(db.prepare('DELETE FROM patients WHERE id=?').run(id).changes)>0},
    async deleteReferral(id){return Number(db.prepare('DELETE FROM referrals WHERE id=?').run(id).changes)>0},
    async deleteUser(id){return Number(db.prepare('DELETE FROM users WHERE id=?').run(id).changes)>0},
    async addAuditLog(log){db.prepare('INSERT INTO audit_logs (id,actor_id,actor_name,action,entity_type,entity_id,details,created_at) VALUES (?,?,?,?,?,?,?,?)').run(log.id,log.actorId,log.actorName,log.action,log.entityType,log.entityId,JSON.stringify(log.details||{}),log.createdAt)},
    async auditLogs(){return db.prepare('SELECT id,actor_id,actor_name,action,entity_type,entity_id,details,created_at FROM audit_logs ORDER BY created_at DESC LIMIT 500').all().map(row=>({...row,details:JSON.parse(row.details)}))},
    async clearAuditLogs(){db.prepare('DELETE FROM audit_logs').run()},
    async close(){db.close()}
  }
}
export const parsePayload=row=>typeof row.payload==='string'?JSON.parse(row.payload):row.payload
export async function hashPassword(password,salt=randomBytes(16).toString('hex')){const hash=await scrypt(password,salt,64);return salt+':'+Buffer.from(hash).toString('hex')}
export async function verifyPassword(password,stored){if(typeof stored!=='string'||!stored.includes(':'))return false;const [salt,hex]=stored.split(':');const actual=Buffer.from(await scrypt(password,salt,64)),expected=Buffer.from(hex,'hex');return actual.length===expected.length&&timingSafeEqual(actual,expected)}
export {store}
