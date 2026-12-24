import test from 'node:test'
import assert from 'node:assert/strict'
import app from '../backend/server/app.js'
import { store } from '../backend/server/store.js'

test('workspace settings and referrals persist through the API', async () => {
  delete process.env.DATABASE_URL
  delete process.env.VERCEL
  process.env.REFERRAL_SQLITE_PATH = ':memory:'
  const server = app.listen(0,'127.0.0.1')
  await new Promise(resolve=>server.once('listening',resolve))
  const base = 'http://127.0.0.1:'+server.address().port+'/api'
  const put = (path,body)=>fetch(base+path,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  try {
    const facilities = {from:'Test Health Centre',to:'Test Hospital',province:'Test Province',district:'Test District',unit:'Test Unit'}
    assert.equal((await put('/facilities',facilities)).status,200)
    assert.deepEqual(await (await fetch(base+'/facilities')).json(),facilities)
    const patient = {id:'PAT-12345678',name:'Synthetic Patient',sex:'Female',district:'Test District',emr:'TEST-1'}
    assert.equal((await put('/patients/'+patient.id,patient)).status,200)
    assert.deepEqual(await (await fetch(base+'/patients')).json(),[patient])
    const now = new Date().toISOString()
    const referral = {id:'REF-12345678',name:'Synthetic Patient',status:'Submitted',created:now,events:[{label:'Submitted',time:now}]}
    assert.equal((await put('/referrals/'+referral.id,referral)).status,200)
    const updated = {...referral,status:'Acknowledged',events:[...referral.events,{label:'Acknowledged',time:now}]}
    assert.equal((await put('/referrals/'+referral.id,updated)).status,200)
    assert.deepEqual(await (await fetch(base+'/referrals')).json(),[updated])
  } finally {
    await new Promise(resolve=>server.close(resolve))
    await (await store()).close()
  }
})
