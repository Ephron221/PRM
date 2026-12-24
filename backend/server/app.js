import express from 'express'
import { store, parsePayload } from './store.js'

const app = express()
app.use(express.json({limit:'256kb'}))
const statuses = ['Draft','Submitted','Acknowledged','Departed','Arrived','Completed']
app.get('/api/referrals', async (_req,res) => {
  try {
    const db = await store()
    const rows = await db.all('SELECT payload FROM referrals ORDER BY created_at DESC')
    res.json(rows.map(parsePayload))
  } catch { res.status(503).json({error:'Database unavailable'}) }
})
app.put('/api/referrals/:id', async (req,res) => {
  const r = req.body
  if (!r || r.id!==req.params.id || !/^REF-[a-zA-Z0-9-]{5,56}$/.test(r.id) ||
      typeof r.name!=='string' || !r.name.trim() || r.name.length>255 ||
      !statuses.includes(r.status) || !Array.isArray(r.events) || !Number.isFinite(Date.parse(r.created))) {
    return res.status(400).json({error:'Invalid referral record'})
  }
  try { const db = await store(); await db.saveReferral(r); res.json({ok:true}) }
  catch { res.status(503).json({error:'Database unavailable'}) }
})
app.get('/api/patients', async (_req,res) => {
  try {
    const db = await store()
    const rows = await db.all('SELECT payload FROM patients ORDER BY name')
    res.json(rows.map(parsePayload))
  } catch { res.status(503).json({error:'Database unavailable'}) }
})
app.put('/api/patients/:id', async (req,res) => {
  const p = req.body
  if (!p || p.id!==req.params.id || !/^PAT-[a-zA-Z0-9-]{5,56}$/.test(p.id) ||
      typeof p.name!=='string' || !p.name.trim() || p.name.length>255 ||
      typeof p.district!=='string' || !p.district.trim()) {
    return res.status(400).json({error:'Enter a patient name and district'})
  }
  try { const db = await store(); await db.savePatient(p); res.json({ok:true}) }
  catch { res.status(503).json({error:'Database unavailable'}) }
})
app.get('/api/facilities', async (_req,res) => {
  try {
    const db = await store()
    const rows = await db.all('SELECT payload FROM workspace_settings WHERE setting_key=?',['facilities'])
    res.json(rows.length ? parsePayload(rows[0]) : {from:'',to:'',province:'',district:'',unit:''})
  } catch { res.status(503).json({error:'Database unavailable'}) }
})
app.put('/api/facilities', async (req,res) => {
  const s = req.body
  if (!s || !['from','to','province','district','unit'].every(k=>typeof s[k]==='string' && s[k].length<=255) || !s.from.trim() || !s.to.trim())
    return res.status(400).json({error:'Enter both facility names'})
  try { const db = await store(); await db.saveSettings(s); res.json({ok:true}) }
  catch { res.status(503).json({error:'Database unavailable'}) }
})
export default app
