import { mkdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import mysql from 'mysql2/promise'

let connection
let pending
function store() {
  if (!pending) pending = initialize().catch(error=>{pending=undefined;throw error})
  return pending
}
async function initialize() {
  if (connection) return connection
  if (process.env.DATABASE_URL) {
    const pool = mysql.createPool(process.env.DATABASE_URL)
    connection = {
      async all(sql, params=[]) { const [rows] = await pool.execute(sql, params); return rows },
      async saveReferral(r) {
        await pool.execute(
          'INSERT INTO referrals (id, patient_name, status, created_at, payload) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE patient_name=VALUES(patient_name), status=VALUES(status), payload=VALUES(payload)',
          [r.id,r.name,r.status,r.created,JSON.stringify(r)])
      },
      async savePatient(p) {
        await pool.execute('INSERT INTO patients (id,name,payload) VALUES (?,?,?) ON DUPLICATE KEY UPDATE name=VALUES(name),payload=VALUES(payload)',[p.id,p.name,JSON.stringify(p)])
      },
      async saveSettings(s) {
        await pool.execute('INSERT INTO workspace_settings (setting_key,payload) VALUES (?,?) ON DUPLICATE KEY UPDATE payload=VALUES(payload)', ['facilities',JSON.stringify(s)])
      },
      async close() { await pool.end() }
    }
  } else {
    if (process.env.VERCEL) throw new Error('Database connection is not configured')
    const { DatabaseSync } = await import('node:sqlite')
    const directory = fileURLToPath(new URL('../data/', import.meta.url))
    mkdirSync(directory, {recursive:true})
    const db = new DatabaseSync(process.env.REFERRAL_SQLITE_PATH || directory+'referrals.sqlite')
    const schema = fileURLToPath(new URL('../../database/002_referrals_sqlite.sql', import.meta.url))
    db.exec(readFileSync(schema,'utf8'))
    connection = {
      async all(sql, params=[]) { return db.prepare(sql).all(...params) },
      async saveReferral(r) {
        db.prepare('INSERT INTO referrals (id,patient_name,status,created_at,payload) VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET patient_name=excluded.patient_name,status=excluded.status,payload=excluded.payload')
          .run(r.id,r.name,r.status,r.created,JSON.stringify(r))
      },
      async savePatient(p) {
        db.prepare('INSERT INTO patients (id,name,payload) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,payload=excluded.payload').run(p.id,p.name,JSON.stringify(p))
      },
      async saveSettings(s) {
        db.prepare('INSERT INTO workspace_settings (setting_key,payload) VALUES (?,?) ON CONFLICT(setting_key) DO UPDATE SET payload=excluded.payload').run('facilities',JSON.stringify(s))
      },
      async close() { db.close() }
    }
  }
  return connection
}
export const parsePayload = row => typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload
export { store }

