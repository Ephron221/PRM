import test from 'node:test'
import assert from 'node:assert/strict'
import app from '../backend/server/app.js'
import { hashPassword, store } from '../backend/server/store.js'

test('administrator, health centre and district hospital can complete an authorized transfer', async () => {
  delete process.env.DATABASE_URL
  delete process.env.VERCEL
  process.env.REFERRAL_SQLITE_PATH = ':memory:'
  const db = await store()
  const passwordHash = await hashPassword('Clinic-2026!')
  for (const user of [
    {id:'USR-admin',username:'admin',fullName:'Test Admin',role:'ADMIN',facilityId:'central'},
    {id:'USR-clinic',username:'clinic',fullName:'Test Clinic',role:'HEALTH_CENTRE',facilityId:'hc-01'},
    {id:'USR-hospital',username:'hospital',fullName:'Test Hospital',role:'DISTRICT_HOSPITAL',facilityId:'dh-01'}
  ]) await db.saveUser({...user,passwordHash,active:true})

  const server = app.listen(0,'127.0.0.1')
  await new Promise(resolve=>server.once('listening',resolve))
  const base = 'http://127.0.0.1:'+server.address().port+'/api'
  const request = async(path,{method='GET',body,cookie}={})=>{const response=await fetch(base+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(cookie?{cookie}:{})},...(body?{body:JSON.stringify(body)}:{})});if(!response.headers.get('content-type')?.includes('application/json'))throw new Error(`${method} ${path} returned non-JSON HTTP ${response.status}`);return response}
  const login = async username => {
    const response=await request('/auth/login',{method:'POST',body:{username,password:'Clinic-2026!'}})
    assert.equal(response.status,200,`login for ${username}`)
    return response.headers.getSetCookie()[0].split(';')[0]
  }

  try {
    const anonymous=await request('/facilities',{method:'PUT',body:{}})
    assert.equal(anonymous.status,401)
    const deletePreflight=await fetch(base+'/referrals/REF-12345678',{method:'OPTIONS',headers:{Origin:'http://localhost:5173','Access-Control-Request-Method':'DELETE'}})
    assert.equal(deletePreflight.status,204)
    assert.match(deletePreflight.headers.get('access-control-allow-methods'),/DELETE/)
    const alternatePortPreflight=await fetch(base+'/auth/me',{method:'OPTIONS',headers:{Origin:'http://localhost:5174','Access-Control-Request-Method':'POST'}})
    assert.equal(alternatePortPreflight.status,204)
    assert.equal(alternatePortPreflight.headers.get('access-control-allow-origin'),'http://localhost:5174')
    const externalOrigin=await fetch(base+'/auth/login',{method:'POST',headers:{Origin:'https://not-local.example','Content-Type':'application/json'},body:JSON.stringify({username:'probe',password:'NotARealPassword!1'})})
    assert.equal(externalOrigin.status,403)
    const admin=await login('admin')
    const clinic=await login('clinic')
    const hospital=await login('hospital')

    const settings={from:'Test Health Centre',fromFacilityId:'hc-01',to:'Test District Hospital',toFacilityId:'dh-01',province:'Test Province',district:'Test District',unit:'Emergency',receivingFacilities:[{id:'dh-01',name:'Test District Hospital'},{id:'dh-02',name:'Regional Referral Hospital'}]}
    assert.equal((await request('/facilities',{method:'PUT',cookie:clinic,body:settings})).status,403)
    assert.equal((await request('/facilities',{method:'PUT',cookie:admin,body:{...settings,toFacilityId:''}})).status,400)
    assert.equal((await request('/facilities',{method:'PUT',cookie:admin,body:settings})).status,200)
    assert.deepEqual(await (await request('/facilities',{cookie:clinic})).json(),settings)
    assert.equal((await request('/users',{cookie:clinic})).status,403)
    const registeredClinicResponse=await request('/facilities/registry',{method:'POST',cookie:admin,body:{type:'HEALTH_CENTRE',name:'Hilltop Health Centre'}})
    assert.equal(registeredClinicResponse.status,201)
    const registeredClinic=(await registeredClinicResponse.json()).facility
    assert.match(registeredClinic.id,/^HC-[A-F0-9]{10}$/)
    assert.equal((await request('/facilities/registry',{method:'POST',cookie:admin,body:{type:'HEALTH_CENTRE',name:'hilltop health centre'}})).status,409)
    const disposableResponse=await request('/facilities/registry',{method:'POST',cookie:admin,body:{type:'HEALTH_CENTRE',name:'Temporary Clinic'}})
    const disposable=(await disposableResponse.json()).facility
    const renamedResponse=await request('/facilities/registry/'+disposable.id,{method:'PUT',cookie:admin,body:{type:'HEALTH_CENTRE',name:'Temporary Clinic Updated'}})
    assert.equal(renamedResponse.status,200)
    assert.equal((await renamedResponse.json()).facility.id,disposable.id)
    assert.equal((await request('/facilities/registry/'+disposable.id,{method:'DELETE',cookie:admin,body:{type:'HEALTH_CENTRE'}})).status,200)
    const autoClinicResponse=await request('/users',{method:'POST',cookie:admin,body:{username:'new-clinic',fullName:'New Clinic Staff',role:'HEALTH_CENTRE',facilityName:'Hilltop Health Centre',password:'Clinic-2026!'}})
    assert.equal(autoClinicResponse.status,201)
    const autoClinic=await autoClinicResponse.json()
    assert.equal(autoClinic.facilityId,registeredClinic.id)
    const sameFacilityResponse=await request('/users',{method:'POST',cookie:admin,body:{username:'new-clinic-2',fullName:'Another Clinic Staff',role:'HEALTH_CENTRE',facilityName:'Hilltop Health Centre',password:'Clinic-2026!'}})
    assert.equal((await sameFacilityResponse.json()).facilityId,autoClinic.facilityId)
    const registeredHospitalResponse=await request('/facilities/registry',{method:'POST',cookie:admin,body:{type:'DISTRICT_HOSPITAL',name:'East Medical Center'}})
    assert.equal(registeredHospitalResponse.status,201)
    const registeredHospital=(await registeredHospitalResponse.json()).facility
    assert.match(registeredHospital.id,/^DH-[A-F0-9]{10}$/)
    const autoHospitalResponse=await request('/users',{method:'POST',cookie:admin,body:{username:'new-hospital',fullName:'New Hospital Staff',role:'DISTRICT_HOSPITAL',facilityName:'East Medical Center',password:'Clinic-2026!'}})
    assert.equal(autoHospitalResponse.status,201)
    const autoHospital=await autoHospitalResponse.json()
    assert.equal(autoHospital.facilityId,registeredHospital.id)
    assert.equal((await request('/facilities/registry/'+registeredHospital.id,{method:'DELETE',cookie:admin,body:{type:'DISTRICT_HOSPITAL'}})).status,409)
    const generatedSettings=await (await request('/facilities',{cookie:admin})).json()
    assert.ok(generatedSettings.healthCentres.some(item=>item.id===autoClinic.facilityId&&item.name==='Hilltop Health Centre'))
    assert.ok(generatedSettings.receivingFacilities.some(item=>item.id===autoHospital.facilityId&&item.name==='East Medical Center'))
    const autoClinicCookie=await login('new-clinic')
    const autoHospitalCookie=await login('new-hospital')
    const routedTransfer={id:'REF-AUTOROUTE1',name:'Routing Test Patient',emr:'AUTO-1',sex:'Female',dob:'',district:'Test District',from:'Hilltop Health Centre',to:'East Medical Center',fromFacilityId:autoClinic.facilityId,toFacilityId:autoHospital.facilityId,service:'Neonatal care',type:'Non-emergency',status:'Submitted',created:new Date().toISOString(),events:[]}
    assert.equal((await request('/referrals/'+routedTransfer.id,{method:'PUT',cookie:autoClinicCookie,body:routedTransfer})).status,200)
    assert.equal((await (await request('/referrals',{cookie:autoHospitalCookie})).json()).some(item=>item.id===routedTransfer.id),true)

    const patient={id:'PAT-12345678',name:'Synthetic Patient',sex:'Female',district:'Test District',emr:'TEST-1',facilityId:'hc-01'}
    assert.equal((await request('/patients/'+patient.id,{method:'PUT',cookie:clinic,body:patient})).status,200)
    assert.deepEqual(await (await request('/patients',{cookie:clinic})).json(),[patient])
    assert.deepEqual(await (await request('/patients',{cookie:hospital})).json(),[])
    assert.equal((await request('/patients/'+patient.id,{method:'PUT',cookie:hospital,body:patient})).status,403)
    assert.equal((await request('/patients/'+patient.id,{method:'DELETE',cookie:clinic,body:{reason:'Test delete'}})).status,403)

    const now=new Date().toISOString()
    const initial={id:'REF-12345678',name:patient.name,emr:patient.emr,sex:patient.sex,dob:'',district:patient.district,from:settings.from,to:settings.to,fromFacilityId:'hc-01',toFacilityId:'dh-01',service:'Emergency',type:'Urgent',status:'Submitted',created:now,events:[{label:'Submitted',time:now}],details:{unit:'Emergency',patientId:patient.id}}
    assert.equal((await request('/referrals/'+initial.id,{method:'PUT',cookie:clinic,body:initial})).status,200)
    const unapprovedDestination={...initial,id:'REF-BADDEST1',to:'Unlisted Hospital',toFacilityId:'dh-99'}
    assert.equal((await request('/referrals/'+unapprovedDestination.id,{method:'PUT',cookie:clinic,body:unapprovedDestination})).status,403)
    const selectedDestination={...initial,id:'REF-DEST12345',to:'Regional Referral Hospital',toFacilityId:'dh-02',service:'Neonatal intensive care'}
    assert.equal((await request('/referrals/'+selectedDestination.id,{method:'PUT',cookie:clinic,body:selectedDestination})).status,200)
    assert.equal((await (await request('/referrals',{cookie:clinic})).json()).find(r=>r.id===selectedDestination.id).to,'Regional Referral Hospital')
    assert.equal((await request('/referrals/'+selectedDestination.id,{method:'PUT',cookie:clinic,body:{...selectedDestination,service:' '}})).status,400)
    assert.deepEqual((await (await request('/referrals',{cookie:clinic})).json()).find(r=>r.id===initial.id),initial)
    assert.deepEqual(await (await request('/referrals',{cookie:hospital})).json(),[initial])
    const submittedEdit={...initial,reason:'Updated synthetic referral details',events:[...initial.events,{label:'Referral updated',time:now}]}
    assert.equal((await request('/referrals/'+initial.id,{method:'PUT',cookie:clinic,body:submittedEdit})).status,200)

    const acknowledged={...submittedEdit,status:'Acknowledged',events:[...submittedEdit.events,{label:'Acknowledged',time:now}]}
    assert.equal((await request('/referrals/'+initial.id,{method:'PUT',cookie:hospital,body:acknowledged})).status,200)
    const amended={...acknowledged,reason:'Amended after hospital acknowledgement',status:'Submitted',events:[...acknowledged.events,{label:'Referral amended and resubmitted',time:now}]}
    assert.equal((await request('/referrals/'+initial.id,{method:'PUT',cookie:clinic,body:amended})).status,200)
    assert.equal((await (await request('/referrals',{cookie:hospital})).json())[0].status,'Submitted')
    const reacknowledged={...amended,status:'Acknowledged',events:[...amended.events,{label:'Acknowledged',time:now}]}
    assert.equal((await request('/referrals/'+initial.id,{method:'PUT',cookie:hospital,body:reacknowledged})).status,200)
    const departed={...reacknowledged,status:'Departed',events:[...reacknowledged.events,{label:'Departed',time:now}]}
    assert.equal((await request('/referrals/'+initial.id,{method:'PUT',cookie:clinic,body:departed})).status,200)
    assert.equal((await request('/referrals/'+initial.id,{method:'DELETE',cookie:clinic,body:{reason:'Cancel after departure'}})).status,409)
    const arrived={...departed,status:'Arrived',events:[...departed.events,{label:'Arrived',time:now}]}
    assert.equal((await request('/referrals/'+initial.id,{method:'PUT',cookie:hospital,body:arrived})).status,200)
    const completed={...arrived,feedback:'Synthetic feedback: patient stable at arrival.',status:'Completed',events:[...arrived.events,{label:'Feedback provided',time:now},{label:'Completed',time:now}]}
    assert.equal((await request('/referrals/'+initial.id,{method:'PUT',cookie:hospital,body:completed})).status,200)
    const adminCompletedEdit={...completed,notes:'Administrator corrected synthetic transfer notes',events:[...completed.events,{label:'Referral updated by administrator',time:now}]}
    assert.equal((await request('/referrals/'+initial.id,{method:'PUT',cookie:admin,body:adminCompletedEdit})).status,200)
    assert.equal((await (await request('/referrals',{cookie:admin})).json()).find(r=>r.id===initial.id).status,'Completed')
    assert.equal((await request('/referrals/'+initial.id,{method:'PUT',cookie:clinic,body:{...completed,feedback:'Unauthorized change'}})).status,403)
    assert.deepEqual((await (await request('/referrals',{cookie:admin})).json()).find(r=>r.id===initial.id),adminCompletedEdit)
    assert.equal((await request('/referrals/'+initial.id,{method:'DELETE',cookie:clinic,body:{reason:'Duplicate transfer'}})).status,409)
    assert.equal((await request('/referrals/'+initial.id,{method:'DELETE',cookie:admin,body:{reason:'Duplicate transfer'}})).status,409)
    assert.equal((await request('/patients/'+patient.id,{method:'DELETE',cookie:admin,body:{reason:'Patient duplicate'}})).status,409)

    const cancelClinic={...initial,id:'REF-87654321',name:'Second Synthetic Patient',status:'Submitted',created:new Date(Date.now()+1000).toISOString(),events:[{label:'Submitted',time:now}]}
    assert.equal((await request('/referrals/'+cancelClinic.id,{method:'PUT',cookie:clinic,body:cancelClinic})).status,200)
    assert.equal((await request('/referrals/'+cancelClinic.id,{method:'DELETE',cookie:hospital,body:{reason:'Hospital cannot cancel'}})).status,403)
    assert.equal((await request('/referrals/'+cancelClinic.id,{method:'DELETE',cookie:clinic,body:{reason:'no'}})).status,400)
    assert.equal((await request('/referrals/'+cancelClinic.id,{method:'PUT',cookie:clinic,body:{...cancelClinic,status:'Cancelled'}})).status,400)
    const clinicCancelled=await request('/referrals/'+cancelClinic.id,{method:'DELETE',cookie:clinic,body:{reason:'Duplicate patient referral'}})
    assert.equal(clinicCancelled.status,200)
    const clinicCancelledBody=(await clinicCancelled.json()).referral
    assert.equal(clinicCancelledBody.status,'Cancelled')
    assert.equal(clinicCancelledBody.cancellationReason,'Duplicate patient referral')
    assert.equal(clinicCancelledBody.events.at(-1).label,'Transfer cancelled')
    assert.equal((await (await request('/referrals',{cookie:hospital})).json()).find(referral=>referral.id===cancelClinic.id).status,'Cancelled')

    const cancelAdmin={...cancelClinic,id:'REF-ADMIN123',name:'Admin Synthetic Patient',created:new Date(Date.now()+2000).toISOString(),events:[{label:'Submitted',time:now}]}
    assert.equal((await request('/referrals/'+cancelAdmin.id,{method:'PUT',cookie:clinic,body:cancelAdmin})).status,200)
    const adminEdit={...cancelAdmin,reason:'Admin updated synthetic transfer',events:[...cancelAdmin.events,{label:'Referral updated by administrator',time:now}]}
    assert.equal((await request('/referrals/'+cancelAdmin.id,{method:'PUT',cookie:admin,body:adminEdit})).status,200)
    assert.equal((await request('/referrals/'+cancelAdmin.id,{method:'DELETE',cookie:admin,body:{reason:'Entered in error'}})).status,200)
    assert.equal((await (await request('/referrals',{cookie:admin})).json()).find(referral=>referral.id===cancelAdmin.id).status,'Cancelled')

    const deleteTransfer={...cancelClinic,id:'REF-DELETE123',name:'Delete Test Patient',created:new Date(Date.now()+3000).toISOString(),events:[{label:'Submitted',time:now}]}
    assert.equal((await request('/referrals/'+deleteTransfer.id,{method:'PUT',cookie:clinic,body:deleteTransfer})).status,200)
    assert.equal((await request('/admin/referrals/'+deleteTransfer.id,{method:'DELETE',cookie:clinic,body:{reason:'Test deletion'}})).status,403)
    assert.equal((await request('/admin/referrals/'+deleteTransfer.id,{method:'DELETE',cookie:admin,body:{reason:'Created for deletion test'}})).status,200)
    assert.equal((await (await request('/referrals',{cookie:admin})).json()).some(r=>r.id===deleteTransfer.id),false)

    const unlinkedPatient={...patient,id:'PAT-UNLINKED1',emr:'TEST-2'}
    assert.equal((await request('/patients/'+unlinkedPatient.id,{method:'PUT',cookie:admin,body:unlinkedPatient})).status,200)
    assert.equal((await request('/patients/'+unlinkedPatient.id,{method:'DELETE',cookie:admin,body:{reason:'Duplicate registry entry'}})).status,200)
    const deletableUser={id:'USR-delete-me',username:'delete-me',fullName:'Delete Me',role:'HEALTH_CENTRE',facilityId:'hc-01',passwordHash,active:true}
    await db.saveUser(deletableUser)
    assert.equal((await request('/users/'+deletableUser.id,{method:'DELETE',cookie:clinic,body:{reason:'Test deletion'}})).status,403)
    assert.equal((await request('/users/'+deletableUser.id,{method:'DELETE',cookie:admin,body:{reason:'Account no longer needed'}})).status,200)
    assert.ok((await (await request('/audit-logs',{cookie:admin})).json()).length>=3)
    assert.equal((await request('/audit-logs',{cookie:clinic})).status,403)
    assert.equal((await request('/audit-logs',{method:'DELETE',cookie:admin,body:{reason:'Clean test history'}})).status,200)
    const retainedClearLog=await (await request('/audit-logs',{cookie:admin})).json()
    assert.equal(retainedClearLog.length,1)
    assert.equal(retainedClearLog[0].action,'clear')

    assert.equal((await request('/users/'+encodeURIComponent('USR-hospital')+'/facility',{method:'PUT',cookie:clinic,body:{facilityId:'dh-02'}})).status,403)
    assert.equal((await request('/users/'+encodeURIComponent('USR-hospital')+'/facility',{method:'PUT',cookie:admin,body:{facilityId:'dh-02'}})).status,200)
    const assignedUsers=await (await request('/users',{cookie:admin})).json()
    assert.equal(assignedUsers.find(user=>user.id==='USR-hospital').facilityId,'dh-02')
    assert.equal((await request('/users/'+encodeURIComponent('USR-hospital')+'/facility',{method:'PUT',cookie:admin,body:{facilityId:'dh-01'}})).status,200)
    assert.equal((await request('/users/'+encodeURIComponent('USR-clinic')+'/status',{method:'PUT',cookie:clinic,body:{active:false}})).status,403)
    assert.equal((await request('/users/'+encodeURIComponent('USR-clinic')+'/status',{method:'PUT',cookie:admin,body:{active:false}})).status,200)
    assert.equal((await request('/auth/login',{method:'POST',body:{username:'clinic',password:'Clinic-2026!'}})).status,401)
    assert.equal((await request('/users/'+encodeURIComponent('USR-clinic')+'/status',{method:'PUT',cookie:admin,body:{active:true}})).status,200)
    assert.equal((await request('/auth/login',{method:'POST',body:{username:'clinic',password:'Clinic-2026!'}})).status,200)

    await db.setUserFacility('USR-clinic','2')
    await db.setUserFacility('USR-hospital','3')
    const legacySettings={...settings,from:'Ruyenzi HC',fromFacilityId:'2',to:'Nyanza DH',toFacilityId:'3',healthCentres:[{id:'2',name:'Ruyenzi HC'}],receivingFacilities:[{id:'3',name:'Nyanza DH'}]}
    assert.equal((await request('/facilities',{method:'PUT',cookie:admin,body:legacySettings})).status,200)
    const repairedResponse=await request('/facilities/repair-ids',{method:'POST',cookie:admin})
    assert.equal(repairedResponse.status,200)
    const repaired=await repairedResponse.json()
    assert.equal(repaired.updated,2)
    const repairedSettings=await (await request('/facilities',{cookie:admin})).json()
    assert.match(repairedSettings.fromFacilityId,/^HC-[A-F0-9]{10}$/)
    assert.match(repairedSettings.toFacilityId,/^DH-[A-F0-9]{10}$/)
    const repairedUsers=await (await request('/users',{cookie:admin})).json()
    assert.equal(repairedUsers.find(user=>user.id==='USR-clinic').facilityId,repairedSettings.fromFacilityId)
    assert.equal(repairedUsers.find(user=>user.id==='USR-hospital').facilityId,repairedSettings.toFacilityId)
    const repairedClinic=await login('clinic'),repairedHospital=await login('hospital')
    const repairedTransfer={id:'REF-REPAIRED1',name:'Repaired Route Patient',emr:'REPAIR-1',sex:'Male',dob:'',district:'Nyanza',from:repairedSettings.from,to:repairedSettings.to,fromFacilityId:repairedSettings.fromFacilityId,toFacilityId:repairedSettings.toFacilityId,service:'Emergency',type:'Emergency',status:'Submitted',created:new Date().toISOString(),events:[]}
    assert.equal((await request('/referrals/'+repairedTransfer.id,{method:'PUT',cookie:repairedClinic,body:repairedTransfer})).status,200)
    assert.equal((await (await request('/referrals',{cookie:repairedHospital})).json()).some(item=>item.id===repairedTransfer.id),true)
  } finally {
    await new Promise(resolve=>server.close(resolve))
    await db.close()
  }
})
