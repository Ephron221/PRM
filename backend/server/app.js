import express from 'express'
import { randomBytes, createHmac, timingSafeEqual } from 'node:crypto'
import { store, verifyPassword, hashPassword, parsePayload } from './store.js'

const app = express()
app.use(express.json({limit:'256kb'}))
const statuses = ['Draft','Submitted','Acknowledged','Departed','Arrived','Completed','Cancelled']
const roles = ['ADMIN','HEALTH_CENTRE','DISTRICT_HOSPITAL']
const validPassword = value => typeof value==='string' && value.length>=8 && value.length<=512 && /[A-Z]/.test(value) && /[a-z]/.test(value) && /[0-9]/.test(value) && /[^A-Za-z0-9]/.test(value)
const maxAge = 8*60*60*1000
const secret = process.env.SESSION_SECRET || (process.env.NODE_ENV === 'production' ? '' : randomBytes(32).toString('hex'))
const origins = new Set((process.env.APP_ORIGINS||'http://localhost:5173,http://127.0.0.1:5173').split(',').map(x=>x.trim()).filter(Boolean))
const isAllowedOrigin=origin=>origins.has(origin)||(process.env.NODE_ENV!=='production'&&/^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\]):\d+$/.test(origin))
if (!secret) throw new Error('SESSION_SECRET must be set in production')
const cookieSameSite=({strict:'Strict',lax:'Lax',none:'None'})[(process.env.COOKIE_SAME_SITE||'strict').toLowerCase()]
if(!cookieSameSite) throw new Error('COOKIE_SAME_SITE must be strict, lax or none')
const sign = id => createHmac('sha256',secret).update(id).digest('hex')
const cookie = (value,age=maxAge) => 'prm_session='+value+'; HttpOnly; SameSite='+cookieSameSite+'; Path=/; Max-Age='+Math.floor(age/1000)+((process.env.NODE_ENV==='production'||cookieSameSite==='None')?'; Secure':'')
function cookieId(req) {
  const raw=req.headers.cookie?.split(';').map(x=>x.trim()).find(x=>x.startsWith('prm_session='))?.slice(12)
  if(!raw)return ''
  const [id,mac]=raw.split('.')
  if(!id||!mac)return ''
  const supplied=Buffer.from(mac,'hex'),expected=Buffer.from(sign(id),'hex')
  return supplied.length===expected.length&&timingSafeEqual(supplied,expected)?id:''
}
app.use((req,res,next)=>{
  const origin=req.headers.origin
  if(origin&&isAllowedOrigin(origin)){res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Access-Control-Allow-Credentials','true')}
  res.setHeader('Access-Control-Allow-Headers','Content-Type');res.setHeader('Access-Control-Allow-Methods','GET,POST,PUT,DELETE,OPTIONS')
  res.setHeader('Vary','Origin');res.setHeader('Cache-Control','no-store')
  if(req.method!=='GET'&&req.method!=='HEAD'&&req.method!=='OPTIONS'&&origin&&!isAllowedOrigin(origin))return res.status(403).json({error:'Origin not allowed'})
  if(req.method==='OPTIONS')return res.sendStatus(204)
  next()
})
app.use(async(req,res,next)=>{
  try{
    const id=cookieId(req)
    if(id){
      const db=await store();req.session=await db.getSession(id)
      if(req.session){
        const current=await db.getUser(req.session.user.username)
        if(!current||!current.active){await db.deleteSession(id);req.session=null}
        else req.session.user=userView(current)
      }
    }
    next()
  }catch(error){console.error(`[database] session lookup failed (${error?.code||error?.name||'unknown error'})`);res.status(503).json({error:databaseErrorMessage(error)})}
})
const userView=u=>({id:u.id,username:u.username,fullName:u.fullName||u.full_name,role:u.role,facilityId:u.facilityId||u.facility_id})
const dbStore=()=>store()
async function audit(db,actor,action,entityType,entityId,details={}){
  await db.addAuditLog({id:'LOG-'+randomBytes(16).toString('hex'),actorId:actor.id,actorName:actor.fullName,action,entityType,entityId,details,createdAt:new Date().toISOString()})
}
function databaseFailure(area,error,res,message=null){
  // Keep credentials and SQL values out of logs; the driver error code is enough to diagnose connectivity.
  console.error(`[database] ${area} failed (${error?.code||error?.name||'unknown error'})`)
  res.status(503).json({error:message||databaseErrorMessage(error)})
}
function databaseErrorMessage(error){
  const code=error?.code
  if(['ENOTFOUND','EAI_AGAIN','ECONNREFUSED','ETIMEDOUT','PROTOCOL_CONNECTION_LOST'].includes(code)) return 'Cannot reach the TiDB server. Check the gateway hostname, port 4000, network access and DB_TLS.'
  if(code==='ER_ACCESS_DENIED_ERROR') return 'TiDB rejected the database username or password. Check backend DATABASE_URL.'
  if(code==='ER_BAD_DB_ERROR') return 'The prm-db database was not found. Check the database name in backend DATABASE_URL.'
  if(code==='ER_NO_SUCH_TABLE') return 'Required database tables are missing. Apply the MySQL migrations in the database folder.'
  if(code==='HANDSHAKE_SSL_ERROR'||code==='CERT_HAS_EXPIRED'||code==='UNABLE_TO_VERIFY_LEAF_SIGNATURE') return 'TLS verification failed. Check DB_TLS and the TiDB CA certificate configuration.'
  return 'Database unavailable. Check TiDB connectivity, credentials, TLS settings and schema migrations.'
}
app.get('/api/health',async(_req,res)=>{
  try{const db=await dbStore();await db.all('SELECT 1 AS ok');res.json({ok:true,database:'connected'})}
  catch(error){databaseFailure('health check',error,res)}
})
app.post('/api/auth/login',async(req,res)=>{
  const username=typeof req.body?.username==='string'?req.body.username.trim().toLowerCase():''
  const password=typeof req.body?.password==='string'?req.body.password:''
  if(!username||!password||username.length>100||password.length>512) return res.status(400).json({error:'Enter your username and password'})
  try{
    const db=await dbStore(),u=await db.getUser(username)
    if(!u||!u.active||!await verifyPassword(password,u.password_hash)) return res.status(401).json({error:'Username or password is incorrect'})
    const id=randomBytes(32).toString('hex')
    await db.setSession(id,{user:userView(u)},Date.now()+maxAge)
    res.setHeader('Set-Cookie',cookie(id+'.'+sign(id)))
    res.json({user:userView(u)})
  }catch(error){databaseFailure('sign in',error,res,'Sign in is unavailable. Check the database connection.')}
})
app.get('/api/auth/me',(req,res)=>req.session?res.json({user:req.session.user}):res.status(401).json({error:'Sign in required'}))
app.post('/api/auth/password',allow(),async(req,res)=>{
  const current=typeof req.body?.currentPassword==='string'?req.body.currentPassword:''
  const next=typeof req.body?.newPassword==='string'?req.body.newPassword:''
  if(!validPassword(next)) return res.status(400).json({error:'Password must be at least 8 characters and include uppercase, lowercase, a number and a special character'})
  try{
    const db=await dbStore(),user=await db.getUser(req.session.user.username)
    if(!user||!await verifyPassword(current,user.password_hash)) return res.status(401).json({error:'Current password is incorrect'})
    await db.updatePassword(user.id,await hashPassword(next))
    res.json({ok:true})
  }catch{return res.status(503).json({error:'Password could not be changed'})}
})
app.post('/api/auth/logout',async(req,res)=>{
  const id=cookieId(req)
  if(id){try{const db=await dbStore();await db.deleteSession(id)}catch{return res.status(503).json({error:'Sign out unavailable'})}}
  res.setHeader('Set-Cookie',cookie('',0));res.json({ok:true})
})
function allow(...allowed){
  return(req,res,next)=>{
    if(!req.session) return res.status(401).json({error:'Sign in required'})
    if(allowed.length&&!allowed.includes(req.session.user.role)) return res.status(403).json({error:'Your account cannot access this action'})
    next()
  }
}
app.get('/api/referrals',allow(),async(req,res)=>{
  try{
    const db=await dbStore(),rows=await db.all('SELECT payload,from_facility_id,to_facility_id FROM referrals ORDER BY created_at DESC')
    const visible=rows.filter(row=>req.session.user.role==='ADMIN'||(req.session.user.role==='HEALTH_CENTRE'&&row.from_facility_id===req.session.user.facilityId)||(req.session.user.role==='DISTRICT_HOSPITAL'&&row.to_facility_id===req.session.user.facilityId))
    res.json(visible.map(parsePayload))}
  catch(error){databaseFailure('list referrals',error,res)}
})
app.put('/api/referrals/:id',allow('ADMIN','HEALTH_CENTRE','DISTRICT_HOSPITAL'),async(req,res)=>{
  const r=req.body
  if(!r||r.id!==req.params.id||!/^REF-[a-zA-Z0-9-]{5,56}$/.test(r.id)||typeof r.name!=='string'||!r.name.trim()||r.name.length>255||typeof r.to!=='string'||!r.to.trim()||typeof r.service!=='string'||!r.service.trim()||r.service.length>255||!statuses.includes(r.status)||!Array.isArray(r.events)||!Number.isFinite(Date.parse(r.created))||typeof r.fromFacilityId!=='string'||typeof r.toFacilityId!=='string') return res.status(400).json({error:'Choose a receiving facility and enter a receiving service'})
  try{
    const db=await dbStore(),existingRows=await db.all('SELECT payload FROM referrals WHERE id=?',[r.id]),existing=existingRows[0]?parsePayload(existingRows[0]):null,role=req.session.user.role,facilityId=req.session.user.facilityId
    if(r.status==='Cancelled'&&existing?.status!=='Cancelled') return res.status(400).json({error:'Use the cancellation action and provide a reason'})
    if(role==='HEALTH_CENTRE'){
      const settings=(await db.all('SELECT payload FROM workspace_settings WHERE setting_key=?',['facilities'])).map(parsePayload)[0]
      const destinations=Array.isArray(settings?.receivingFacilities)&&settings.receivingFacilities.length?settings.receivingFacilities:[{id:settings?.toFacilityId,name:settings?.to}]
      const sources=Array.isArray(settings?.healthCentres)&&settings.healthCentres.length?settings.healthCentres:[{id:settings?.fromFacilityId,name:settings?.from}]
      if(r.fromFacilityId!==facilityId||(existing&&existing.fromFacilityId!==facilityId)||!sources.some(item=>item?.id===facilityId&&item?.name===r.from)||!destinations.some(item=>item?.id===r.toFacilityId&&item?.name===r.to)) return res.status(403).json({error:'This referral must use your registered referring facility and an approved receiving destination'})
      const validCreate=!existing&&['Draft','Submitted'].includes(r.status)
      const validDraft=existing?.status==='Draft'&&['Draft','Submitted'].includes(r.status)
      const validSubmittedEdit=existing?.status==='Submitted'&&r.status==='Submitted'
      const validAmendment=existing?.status==='Acknowledged'&&r.status==='Submitted'
      const validDeparture=existing?.status==='Acknowledged'&&r.status==='Departed'
      if(!validCreate&&!validDraft&&!validSubmittedEdit&&!validAmendment&&!validDeparture) return res.status(403).json({error:'This referral cannot be changed at its current stage'})
      if(validDeparture){
        const protectedKeys=['id','name','emr','sex','dob','district','from','to','fromFacilityId','toFacilityId','service','type','created','reason','findings','presentation','diagnosis','transport','phone','caregiver','notes']
        if(protectedKeys.some(key=>JSON.stringify(r[key])!==JSON.stringify(existing[key]))) return res.status(403).json({error:'Health centre users may only record the departure event'})
        const oldDetails={...(existing.details||{})},nextDetails={...(r.details||{})}
        delete oldDetails.departure;delete nextDetails.departure
        if(JSON.stringify(oldDetails)!==JSON.stringify(nextDetails)) return res.status(403).json({error:'Health centre users may only record the departure event'})
      }
    }
    if(role==='ADMIN'){
      const settingsRows=await db.all('SELECT payload FROM workspace_settings WHERE setting_key=?',['facilities']),settings=settingsRows[0]?parsePayload(settingsRows[0]):{}
      const sources=Array.isArray(settings.healthCentres)&&settings.healthCentres.length?settings.healthCentres:[{id:settings.fromFacilityId,name:settings.from}]
      const destinations=Array.isArray(settings.receivingFacilities)&&settings.receivingFacilities.length?settings.receivingFacilities:[{id:settings.toFacilityId,name:settings.to}]
      const sourceValid=sources.some(item=>item?.id===r.fromFacilityId&&item?.name===r.from)||(existing&&existing.fromFacilityId===r.fromFacilityId&&existing.from===r.from)
      const destinationValid=destinations.some(item=>item?.id===r.toFacilityId&&item?.name===r.to)||(existing&&existing.toFacilityId===r.toFacilityId&&existing.to===r.to)
      if(!sourceValid||!destinationValid)return res.status(400).json({error:'Choose registered referring and receiving facilities'})
    }
    if(role==='DISTRICT_HOSPITAL'&&(r.toFacilityId!==facilityId||!existing||existing.toFacilityId!==facilityId||!((existing.status==='Submitted'&&r.status==='Acknowledged')||(existing.status==='Departed'&&r.status==='Arrived')||(existing.status==='Arrived'&&r.status==='Completed')||r.status===existing.status))) return res.status(403).json({error:'This referral is outside your facility permissions'})
    if(role==='DISTRICT_HOSPITAL'&&existing){
      const protectedKeys=['id','name','emr','sex','dob','district','from','to','fromFacilityId','toFacilityId','service','type','created','reason','findings','presentation','diagnosis','transport','phone','caregiver','notes']
      if(protectedKeys.some(key=>JSON.stringify(r[key])!==JSON.stringify(existing[key]))) return res.status(403).json({error:'Hospital users may only update transfer events and feedback'})
      const oldDetails={...(existing.details||{})},nextDetails={...(r.details||{})}
      for(const key of ['departure','arrival']){delete oldDetails[key];delete nextDetails[key]}
      if(JSON.stringify(oldDetails)!==JSON.stringify(nextDetails)) return res.status(403).json({error:'Hospital users may only update transfer events and feedback'})
    }
    await db.saveReferral(r);res.json({ok:true})
  }catch(error){databaseFailure('save referral',error,res)}
})
app.delete('/api/referrals/:id',allow('ADMIN','HEALTH_CENTRE'),async(req,res)=>{
  const reason=typeof req.body?.reason==='string'?req.body.reason.trim():''
  if(reason.length<5||reason.length>1000) return res.status(400).json({error:'Enter a cancellation reason (5 to 1000 characters)'})
  try{
    const db=await dbStore(),rows=await db.all('SELECT payload,from_facility_id,to_facility_id FROM referrals WHERE id=?',[req.params.id]),row=rows[0]
    if(!row) return res.status(404).json({error:'Referral not found'})
    const existing=parsePayload(row),role=req.session.user.role,facilityId=req.session.user.facilityId
    if(role==='HEALTH_CENTRE'&&row.from_facility_id!==facilityId) return res.status(403).json({error:'This referral is outside your facility permissions'})
    if(['Completed','Cancelled'].includes(existing.status)) return res.status(409).json({error:'Completed or cancelled transfers cannot be cancelled again'})
    if(role==='HEALTH_CENTRE'&&['Departed','Arrived'].includes(existing.status)) return res.status(409).json({error:'The patient has already departed; contact the receiving hospital to resolve this transfer'})
    const cancelled={...existing,status:'Cancelled',cancellationReason:reason,events:[...(existing.events||[]),{label:'Transfer cancelled',time:new Date().toISOString(),reason}]}
    await db.saveReferral(cancelled)
    res.json({ok:true,referral:cancelled})
  }catch(error){databaseFailure('cancel referral',error,res)}
})
app.delete('/api/admin/referrals/:id',allow('ADMIN'),async(req,res)=>{
  const reason=typeof req.body?.reason==='string'?req.body.reason.trim():''
  if(reason.length<5||reason.length>1000)return res.status(400).json({error:'Enter a deletion reason (5 to 1000 characters)'})
  try{
    const db=await dbStore(),rows=await db.all('SELECT id FROM referrals WHERE id=?',[req.params.id])
    if(!rows.length)return res.status(404).json({error:'Transfer not found'})
    await db.deleteReferral(req.params.id)
    await audit(db,req.session.user,'delete','transfer',req.params.id,{reason})
    res.json({ok:true})
  }catch(error){databaseFailure('delete transfer',error,res,'Transfer could not be deleted')}
})
app.get('/api/patients',allow('ADMIN','HEALTH_CENTRE','DISTRICT_HOSPITAL'),async(req,res)=>{
  try{const db=await dbStore(),rows=await db.all('SELECT payload,facility_id FROM patients ORDER BY name');res.json(rows.filter(row=>req.session.user.role==='ADMIN'||row.facility_id===req.session.user.facilityId).map(parsePayload))}
  catch(error){databaseFailure('list patients',error,res)}
})
app.put('/api/patients/:id',allow('ADMIN','HEALTH_CENTRE'),async(req,res)=>{
  const p=req.body
  if(!p||p.id!==req.params.id||!/^PAT-[a-zA-Z0-9-]{5,56}$/.test(p.id)||typeof p.name!=='string'||!p.name.trim()||p.name.length>255||typeof p.district!=='string'||!p.district.trim()||typeof p.facilityId!=='string') return res.status(400).json({error:'Enter a patient name and district'})
  try{if(req.session.user.role!=='ADMIN'&&p.facilityId!==req.session.user.facilityId)return res.status(403).json({error:'Patient is outside your facility permissions'});const db=await dbStore();await db.savePatient(p);res.json({ok:true})}catch(error){databaseFailure('save patient',error,res)}
})
app.delete('/api/patients/:id',allow('ADMIN'),async(req,res)=>{
  const reason=typeof req.body?.reason==='string'?req.body.reason.trim():''
  if(reason.length<5||reason.length>1000)return res.status(400).json({error:'Enter a deletion reason (5 to 1000 characters)'})
  try{
    const db=await dbStore(),patientRows=await db.all('SELECT payload FROM patients WHERE id=?',[req.params.id])
    if(!patientRows.length)return res.status(404).json({error:'Patient not found'})
    const patient=parsePayload(patientRows[0]),referralRows=await db.all('SELECT payload FROM referrals')
    const linked=referralRows.some(row=>{const r=parsePayload(row);return r.details?.patientId===req.params.id||r.patientId===req.params.id||patient.sourceReferralId===r.id})
    if(linked)return res.status(409).json({error:'This patient is linked to transfer history. Keep the patient record so clinical records remain connected.'})
    await db.deletePatient(req.params.id)
    await audit(db,req.session.user,'delete','patient',req.params.id,{reason})
    res.json({ok:true})
  }catch(error){databaseFailure('delete patient',error,res,'Patient could not be deleted')}
})
app.get('/api/facilities',allow(),async(_req,res)=>{
  try{const db=await dbStore(),rows=await db.all('SELECT payload FROM workspace_settings WHERE setting_key=?',['facilities']);res.json(rows.length?parsePayload(rows[0]):{from:'',to:'',province:'',district:'',unit:''})}
  catch(error){databaseFailure('read facilities',error,res)}
})
app.post('/api/facilities/registry',allow('ADMIN'),async(req,res)=>{
  const type=req.body?.type,name=typeof req.body?.name==='string'?req.body.name.trim():''
  if(!['HEALTH_CENTRE','DISTRICT_HOSPITAL'].includes(type)||!name||name.length>255)return res.status(400).json({error:'Choose a facility type and enter a name up to 255 characters'})
  try{
    const db=await dbStore(),rows=await db.all('SELECT payload FROM workspace_settings WHERE setting_key=?',['facilities'])
    const settings=rows.length?parsePayload(rows[0]):{from:'',to:'',fromFacilityId:'',toFacilityId:'',province:'',district:'',unit:''}
    const key=type==='HEALTH_CENTRE'?'healthCentres':'receivingFacilities'
    const list=Array.isArray(settings[key])?settings[key]:[]
    if(list.some(item=>item?.name?.trim().toLowerCase()===name.toLowerCase()))return res.status(409).json({error:'A facility with this name is already registered for this type'})
    const item={id:`${type==='HEALTH_CENTRE'?'HC':'DH'}-${randomBytes(5).toString('hex').toUpperCase()}`,name}
    settings[key]=[...list,item]
    if(type==='HEALTH_CENTRE'&&(!settings.from||!settings.fromFacilityId)){settings.from=name;settings.fromFacilityId=item.id}
    if(type==='DISTRICT_HOSPITAL'&&(!settings.to||!settings.toFacilityId)){settings.to=name;settings.toFacilityId=item.id}
    await db.saveSettings(settings)
    await audit(db,req.session.user,'create','facility',item.id,{name,type})
    res.status(201).json({facility:item,type})
  }catch(error){databaseFailure('register facility',error,res,'Facility could not be registered')}
})
app.put('/api/facilities/registry/:id',allow('ADMIN'),async(req,res)=>{
  const type=req.body?.type,name=typeof req.body?.name==='string'?req.body.name.trim():''
  if(!['HEALTH_CENTRE','DISTRICT_HOSPITAL'].includes(type)||!name||name.length>255)return res.status(400).json({error:'Choose a facility type and enter a name up to 255 characters'})
  try{
    const db=await dbStore(),rows=await db.all('SELECT payload FROM workspace_settings WHERE setting_key=?',['facilities'])
    if(!rows.length)return res.status(404).json({error:'Facility settings have not been configured'})
    const settings=parsePayload(rows[0]),key=type==='HEALTH_CENTRE'?'healthCentres':'receivingFacilities',list=Array.isArray(settings[key])?[...settings[key]]:[]
    const index=list.findIndex(item=>item?.id===req.params.id)
    if(index<0)return res.status(404).json({error:'Facility not found'})
    if(list.some(item=>item.id!==req.params.id&&item.name.trim().toLowerCase()===name.toLowerCase()))return res.status(409).json({error:'A facility with this name is already registered for this type'})
    const previous=list[index].name;list[index]={...list[index],name};settings[key]=list
    const defaultName=type==='HEALTH_CENTRE'?'from':'to',defaultId=type==='HEALTH_CENTRE'?'fromFacilityId':'toFacilityId'
    if(settings[defaultId]===req.params.id)settings[defaultName]=name
    await db.saveSettings(settings)
    await audit(db,req.session.user,'update','facility',req.params.id,{type,previousName:previous,name})
    res.json({ok:true,facility:list[index]})
  }catch(error){databaseFailure('update facility',error,res,'Facility could not be updated')}
})
app.delete('/api/facilities/registry/:id',allow('ADMIN'),async(req,res)=>{
  const type=req.body?.type
  if(!['HEALTH_CENTRE','DISTRICT_HOSPITAL'].includes(type))return res.status(400).json({error:'Choose a valid facility type'})
  try{
    const db=await dbStore(),rows=await db.all('SELECT payload FROM workspace_settings WHERE setting_key=?',['facilities'])
    if(!rows.length)return res.status(404).json({error:'Facility settings have not been configured'})
    const settings=parsePayload(rows[0]),key=type==='HEALTH_CENTRE'?'healthCentres':'receivingFacilities',list=Array.isArray(settings[key])?[...settings[key]]:[],target=list.find(item=>item?.id===req.params.id)
    if(!target)return res.status(404).json({error:'Facility not found'})
    if(list.length<=1)return res.status(409).json({error:'At least one facility of this type must remain registered'})
    const role=type,users=await db.allUsers()
    if(users.some(user=>user.role===role&&user.facility_id===req.params.id))return res.status(409).json({error:'This facility is assigned to one or more user accounts. Reassign or remove those accounts first.'})
    const referralRows=await db.all('SELECT id,from_facility_id,to_facility_id FROM referrals')
    if(referralRows.some(referral=>type==='HEALTH_CENTRE'?referral.from_facility_id===req.params.id:referral.to_facility_id===req.params.id))return res.status(409).json({error:'This facility is referenced by transfer history and cannot be deleted.'})
    const remaining=list.filter(item=>item.id!==req.params.id);settings[key]=remaining
    const defaultName=type==='HEALTH_CENTRE'?'from':'to',defaultId=type==='HEALTH_CENTRE'?'fromFacilityId':'toFacilityId'
    if(settings[defaultId]===req.params.id){settings[defaultId]=remaining[0].id;settings[defaultName]=remaining[0].name}
    await db.saveSettings(settings)
    await audit(db,req.session.user,'delete','facility',req.params.id,{type,name:target.name})
    res.json({ok:true})
  }catch(error){databaseFailure('delete facility',error,res,'Facility could not be deleted')}
})
app.post('/api/facilities/repair-ids',allow('ADMIN'),async(req,res)=>{
  try{
    const db=await dbStore(),rows=await db.all('SELECT payload FROM workspace_settings WHERE setting_key=?',['facilities'])
    if(!rows.length)return res.status(404).json({error:'Facility settings have not been configured'})
    const settings=parsePayload(rows[0]),users=await db.allUsers()
    const remapped=[]
    for(const [role,key,prefix,defaultName,defaultId] of [
      ['HEALTH_CENTRE','healthCentres','HC','from','fromFacilityId'],
      ['DISTRICT_HOSPITAL','receivingFacilities','DH','to','toFacilityId']
    ]){
      let entries=Array.isArray(settings[key])?[...settings[key]]:[]
      const legacyId=settings[defaultId],legacyName=settings[defaultName]
      if(legacyName&&legacyId&&!entries.some(item=>item?.id===legacyId))entries.unshift({id:legacyId,name:legacyName})
      entries=entries.map(item=>{
        if(!item?.name||!item?.id)return item
        if(new RegExp(`^${prefix}-[A-F0-9]{10}$`).test(item.id))return item
        const newId=`${prefix}-${randomBytes(5).toString('hex').toUpperCase()}`
        remapped.push({role,oldId:item.id,newId,name:item.name})
        return {...item,id:newId}
      })
      settings[key]=entries
      const primary=entries.find(item=>item?.name===legacyName)||entries[0]
      if(primary){settings[defaultName]=primary.name;settings[defaultId]=primary.id}
    }
    for(const change of remapped){
      for(const account of users.filter(item=>item.role===change.role&&item.facility_id===change.oldId))await db.setUserFacility(account.id,change.newId)
    }
    await db.saveSettings(settings)
    if(remapped.length)await audit(db,req.session.user,'repair','facility IDs','legacy',{updated:remapped.map(({role,oldId,newId,name})=>({role,oldId,newId,name})),accountAssignmentsUpdated:remapped.reduce((n,item)=>n+users.filter(u=>u.role===item.role&&u.facility_id===item.oldId).length,0)})
    res.json({ok:true,updated:remapped.length,facilities:settings,changes:remapped.map(({role,oldId,newId,name})=>({role,oldId,newId,name}))})
  }catch(error){databaseFailure('repair facility IDs',error,res,'Legacy facility IDs could not be updated')}
})
app.put('/api/facilities',allow('ADMIN'),async(req,res)=>{
  const s=req.body
  const destinations=s?.receivingFacilities
  const validList=list=>list===undefined||(Array.isArray(list)&&list.length<=500&&list.every(item=>item&&typeof item.id==='string'&&item.id.trim()&&item.id.length<=255&&typeof item.name==='string'&&item.name.trim()&&item.name.length<=255)&&new Set(list.map(item=>item.id.trim())).size===list.length)
  if(!s||!['from','to','fromFacilityId','toFacilityId','province','district','unit'].every(k=>typeof s[k]==='string'&&s[k].length<=255)||!s.from.trim()||!s.to.trim()||!s.fromFacilityId.trim()||!s.toFacilityId.trim()||!validList(destinations)||!validList(s.healthCentres)) return res.status(400).json({error:'Enter valid facility details and unique receiving facility names and IDs'})
  try{const db=await dbStore();await db.saveSettings(s);res.json({ok:true})}catch(error){databaseFailure('save facilities',error,res)}
})
app.get('/api/users',allow('ADMIN'),async(_req,res)=>{
  try{const db=await dbStore(),users=await db.allUsers();res.json(users.map(u=>({id:u.id,username:u.username,fullName:u.full_name,role:u.role,facilityId:u.facility_id,active:Boolean(u.active)})))}
  catch(error){databaseFailure('list users',error,res)}
})
app.delete('/api/users/:id',allow('ADMIN'),async(req,res)=>{
  const reason=typeof req.body?.reason==='string'?req.body.reason.trim():''
  if(reason.length<5||reason.length>1000)return res.status(400).json({error:'Enter a deletion reason (5 to 1000 characters)'})
  try{
    const db=await dbStore(),users=await db.allUsers(),target=users.find(u=>u.id===req.params.id)
    if(!target)return res.status(404).json({error:'Account not found'})
    if(target.id===req.session.user.id)return res.status(409).json({error:'You cannot delete the account you are currently using'})
    if(target.role==='ADMIN'&&target.active&&users.filter(u=>u.role==='ADMIN'&&u.active).length<=1)return res.status(409).json({error:'The last active administrator cannot be deleted'})
    await db.deleteUser(target.id)
    await audit(db,req.session.user,'delete','user',target.id,{username:target.username,reason})
    res.json({ok:true})
  }catch(error){databaseFailure('delete user',error,res,'Account could not be deleted')}
})
app.get('/api/audit-logs',allow('ADMIN'),async(_req,res)=>{
  try{const db=await dbStore();res.json(await db.auditLogs())}
  catch(error){databaseFailure('list audit logs',error,res,'Audit logs could not be loaded')}
})
app.delete('/api/audit-logs',allow('ADMIN'),async(req,res)=>{
  const reason=typeof req.body?.reason==='string'?req.body.reason.trim():''
  if(reason.length<5||reason.length>1000)return res.status(400).json({error:'Enter a reason for clearing the logs (5 to 1000 characters)'})
  try{
    const db=await dbStore();await db.clearAuditLogs()
    await audit(db,req.session.user,'clear','audit logs','all',{reason})
    res.json({ok:true})
  }catch(error){databaseFailure('clear audit logs',error,res,'Audit logs could not be cleared')}
})
app.post('/api/users',allow('ADMIN'),async(req,res)=>{
  const {username,fullName,role,facilityName,password}=req.body||{}
  if(typeof username!=='string'||!/^[a-z0-9._-]{3,80}$/i.test(username)||typeof fullName!=='string'||!fullName.trim()||fullName.length>255||!roles.includes(role)||((role!=='ADMIN')&&(typeof facilityName!=='string'||!facilityName.trim()||facilityName.length>255))||!validPassword(password)) return res.status(400).json({error:'Enter valid account details, including a facility name for clinical users. Passwords need 8+ characters with uppercase, lowercase, a number and a special character.'})
  try{
    const db=await dbStore(),normalized=username.toLowerCase()
    if(await db.getUser(normalized)) return res.status(409).json({error:'That username already exists'})
    let facilityId=''
    if(role!=='ADMIN'){
      const rows=await db.all('SELECT payload FROM workspace_settings WHERE setting_key=?',['facilities'])
      const settings=rows.length?parsePayload(rows[0]):{from:'',to:'',fromFacilityId:'',toFacilityId:'',province:'',district:'',unit:''}
      const key=role==='HEALTH_CENTRE'?'healthCentres':'receivingFacilities'
      const entries=Array.isArray(settings[key])?settings[key]:[]
      if(role==='HEALTH_CENTRE'&&settings.from&&settings.fromFacilityId&&!entries.some(item=>item.id===settings.fromFacilityId))entries.push({id:settings.fromFacilityId,name:settings.from})
      if(role==='DISTRICT_HOSPITAL'&&settings.to&&settings.toFacilityId&&!entries.some(item=>item.id===settings.toFacilityId))entries.push({id:settings.toFacilityId,name:settings.to})
      const facilityNameClean=facilityName.trim(),existing=entries.find(item=>item.name.trim().toLowerCase()===facilityNameClean.toLowerCase())
      facilityId=existing?.id||`${role==='HEALTH_CENTRE'?'HC':'DH'}-${randomBytes(5).toString('hex').toUpperCase()}`
      if(!existing)entries.push({id:facilityId,name:facilityNameClean})
      settings[key]=entries
      if(role==='HEALTH_CENTRE'&&(!settings.from||!settings.fromFacilityId)){settings.from=facilityNameClean;settings.fromFacilityId=facilityId}
      if(role==='DISTRICT_HOSPITAL'&&(!settings.to||!settings.toFacilityId)){settings.to=facilityNameClean;settings.toFacilityId=facilityId}
      await db.saveSettings(settings)
    }
    const user={id:'USR-'+randomBytes(16).toString('hex'),username:normalized,fullName:fullName.trim(),role,facilityId,passwordHash:await hashPassword(password),active:true}
    await db.saveUser(user)
    res.status(201).json({id:user.id,username:user.username,fullName:user.fullName,role:user.role,facilityId:user.facilityId,active:true})
  }catch(error){databaseFailure('create account',error,res,'Account could not be saved')}
})
app.put('/api/users/:id/status',allow('ADMIN'),async(req,res)=>{
  if(typeof req.body?.active!=='boolean') return res.status(400).json({error:'Choose whether the account is active'})
  try{
    const db=await dbStore(),users=await db.allUsers(),u=users.find(x=>x.id===req.params.id)
    if(!u) return res.status(404).json({error:'Account not found'})
    if(u.id===req.session.user.id&&!req.body.active) return res.status(400).json({error:'You cannot deactivate your own account'})
    await db.setUserActive(u.id,req.body.active)
    res.json({ok:true})
  }catch(error){databaseFailure('update account',error,res,'Account could not be updated')}
})
app.put('/api/users/:id/facility',allow('ADMIN'),async(req,res)=>{
  const facilityId=req.body?.facilityId
  if(typeof facilityId!=='string'||!facilityId.trim()||facilityId.length>255) return res.status(400).json({error:'Enter a valid facility ID'})
  try{
    const db=await dbStore(),users=await db.allUsers(),u=users.find(x=>x.id===req.params.id)
    if(!u) return res.status(404).json({error:'Account not found'})
    if(u.role==='ADMIN') return res.status(400).json({error:'Administrator accounts do not have a clinical facility assignment'})
    const rows=await db.all('SELECT payload FROM workspace_settings WHERE setting_key=?',['facilities']),settings=rows.length?parsePayload(rows[0]):{}
    const options=u.role==='HEALTH_CENTRE'?(settings.healthCentres||[{id:settings.fromFacilityId,name:settings.from}]):(settings.receivingFacilities||[{id:settings.toFacilityId,name:settings.to}])
    if(!options.some(item=>item?.id===facilityId.trim()))return res.status(400).json({error:'Choose a facility registered for this user role'})
    await db.setUserFacility(u.id,facilityId.trim())
    res.json({ok:true})
  }catch(error){databaseFailure('update account facility',error,res,'Facility assignment could not be updated')}
})
export default app
