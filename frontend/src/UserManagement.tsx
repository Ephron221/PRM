import React, { useEffect, useState } from 'react'
import { Pencil, Plus, Trash2, UserRound, UserX } from 'lucide-react'
import type { User } from './Login'
import { apiUrl } from './api'

type Account=User&{active:boolean}
type FacilityOptions={healthCentres:{id:string;name:string}[];receivingFacilities:{id:string;name:string}[]}
export function UserManagement({onError,onNotice,onFacilitiesChanged,facilityOptions}:{onError:(s:string)=>void;onNotice:(s:string)=>void;onFacilitiesChanged:()=>void;facilityOptions:FacilityOptions}) {
  const [users,setUsers]=useState<Account[]>([]),[busy,setBusy]=useState(false),[show,setShow]=useState(false),[editing,setEditing]=useState<Account|null>(null),[facilityId,setFacilityId]=useState('')
  const [form,setForm]=useState({username:'',fullName:'',role:'HEALTH_CENTRE',facilityName:'',password:''})
  async function reload(){const r=await fetch(apiUrl('users'),{credentials:'include'});if(!r.ok)throw new Error('Could not load user accounts.');setUsers(await r.json())}
  useEffect(()=>{reload().catch(e=>onError(e.message))},[])
  async function create(e:React.FormEvent){
    e.preventDefault();setBusy(true)
    try{const r=await fetch(apiUrl('users'),{credentials:'include',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(form)});const data=await r.json();if(!r.ok)throw new Error(data.error);setShow(false);setForm({username:'',fullName:'',role:'HEALTH_CENTRE',facilityName:'',password:''});await reload();onFacilitiesChanged();onNotice(`Account created${data.facilityId?' · Facility ID '+data.facilityId:''}`)}
    catch(e){onError(e instanceof Error?e.message:'Could not create account.')}finally{setBusy(false)}
  }
  async function toggle(u:Account){
    try{const r=await fetch(apiUrl('users/'+encodeURIComponent(u.id)+'/status'),{credentials:'include',method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({active:!u.active})});const data=await r.json();if(!r.ok)throw new Error(data.error);await reload();onNotice(u.active?'Account deactivated':'Account activated')}
    catch(e){onError(e instanceof Error?e.message:'Could not update account.')}
  }
  async function updateFacility(e:React.FormEvent){
    e.preventDefault();if(!editing)return;setBusy(true)
    try{const r=await fetch(apiUrl('users/'+encodeURIComponent(editing.id)+'/facility'),{credentials:'include',method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({facilityId})});const data=await r.json();if(!r.ok)throw new Error(data.error);await reload();setEditing(null);onNotice('Facility assignment updated')}
    catch(e){onError(e instanceof Error?e.message:'Could not update facility assignment.')}finally{setBusy(false)}
  }
  async function remove(u:Account){
    if(!window.confirm(`Delete account for ${u.fullName} (${u.username})? This immediately removes their access.`))return
    const reason=window.prompt('Enter a reason for deleting this account (at least 5 characters):')?.trim()||''
    if(reason.length<5)return
    setBusy(true)
    try{const r=await fetch(apiUrl('users/'+encodeURIComponent(u.id)),{credentials:'include',method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({reason})});const data=await r.json();if(!r.ok)throw new Error(data.error);await reload();onNotice('User account deleted')}
    catch(e){onError(e instanceof Error?e.message:'Could not delete user account.')}finally{setBusy(false)}
  }
  const assignmentMismatches=users.filter(u=>u.active&&u.role!=='ADMIN'&&!((u.role==='HEALTH_CENTRE'?facilityOptions.healthCentres:facilityOptions.receivingFacilities).some(item=>item.id===u.facilityId)))
  return <><section className="card list-card"><div className="toolbar"><div><h2>User accounts</h2><p>Manage system access by role and facility.</p></div><button className="primary" onClick={()=>setShow(true)}><Plus size={17}/>Add user</button></div>
    {assignmentMismatches.length>0&&<div className="error">{assignmentMismatches.length} active account{assignmentMismatches.length===1?' has':'s have'} an unregistered facility ID. Choose a registered facility before using referrals.</div>}
    <div className="table-scroll"><table><thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Facility ID</th><th>Status</th><th/></tr></thead><tbody>{users.map(u=><tr key={u.id}><td><strong>{u.fullName}</strong></td><td>{u.username}</td><td>{u.role.replaceAll('_',' ')}</td><td>{u.facilityId}</td><td>{u.active?'Active':'Inactive'}</td><td className="flex gap-2">{u.role!=='ADMIN'&&<button className="outline" onClick={()=>{setEditing(u);setFacilityId(u.facilityId)}}><Pencil size={15}/>Facility</button>}<button className="outline" onClick={()=>toggle(u)}><UserX size={15}/>{u.active?'Deactivate':'Activate'}</button><button className="danger-action" disabled={busy} onClick={()=>void remove(u)}><Trash2 size={15}/>Delete</button></td></tr>)}{!users.length&&<tr><td colSpan={6} className="empty">No accounts found.</td></tr>}</tbody></table></div></section>
    {show&&<div className="overlay" onMouseDown={()=>setShow(false)}><div className="dialog" onMouseDown={e=>e.stopPropagation()}><div className="dialog-head"><div><div className="eyebrow"><span/> Access management</div><h2>Create user account</h2></div><button className="icon-btn" onClick={()=>setShow(false)}>×</button></div><form onSubmit={create}><div className="dialog-body"><div className="form-grid">
      <label className="field"><span>Full name</span><input required maxLength={255} value={form.fullName} onChange={e=>setForm({...form,fullName:e.target.value})}/></label>
      <label className="field"><span>Username</span><input required minLength={3} maxLength={80} value={form.username} onChange={e=>setForm({...form,username:e.target.value})}/></label>
      <label className="field"><span>Role</span><select value={form.role} onChange={e=>setForm({...form,role:e.target.value,facilityName:''})}><option value="HEALTH_CENTRE">Health centre staff</option><option value="DISTRICT_HOSPITAL">District hospital staff</option><option value="ADMIN">System administrator</option></select></label>
      {form.role!=='ADMIN'&&<label className="field"><span>{form.role==='HEALTH_CENTRE'?'Health centre':'Receiving hospital'} name</span><input required maxLength={255} value={form.facilityName} onChange={e=>setForm({...form,facilityName:e.target.value})}/><small className="muted">A facility ID is generated automatically. Accounts at the same facility share its ID.</small></label>}
      <label className="field full"><span>Temporary password (8+ characters with upper/lowercase, number and special character)</span><input type="password" required minLength={8} maxLength={512} autoComplete="new-password" value={form.password} onChange={e=>setForm({...form,password:e.target.value})}/></label>
    </div><p className="user-role-note"><UserRound size={16}/> Give users access only to their approved facility and role.</p></div><div className="dialog-actions"><button type="button" className="outline" onClick={()=>setShow(false)}>Cancel</button><button className="primary" disabled={busy}>Create account</button></div></form></div></div>}
    {editing&&<div className="overlay" onMouseDown={()=>setEditing(null)}><div className="dialog" onMouseDown={e=>e.stopPropagation()}><div className="dialog-head"><div><div className="eyebrow"><span/> Access management</div><h2>Update facility assignment</h2></div><button className="icon-btn" onClick={()=>setEditing(null)}>×</button></div><form onSubmit={updateFacility}><div className="dialog-body"><p>{editing.fullName} · {editing.role.replaceAll('_',' ')}</p><label className="field"><span>Facility</span><select required value={facilityId} onChange={e=>setFacilityId(e.target.value)}>{!(editing.role==='HEALTH_CENTRE'?facilityOptions.healthCentres:facilityOptions.receivingFacilities).some(item=>item.id===facilityId)&&<option value={facilityId}>{facilityId} · Current assignment</option>}{(editing.role==='HEALTH_CENTRE'?facilityOptions.healthCentres:facilityOptions.receivingFacilities).map(item=><option key={item.id} value={item.id}>{item.name} · {item.id}</option>)}</select><small className="muted">Choose a registered facility. IDs are generated and managed automatically.</small></label></div><div className="dialog-actions"><button type="button" className="outline" onClick={()=>setEditing(null)}>Cancel</button><button className="primary" disabled={busy||!facilityId.trim()}>Save assignment</button></div></form></div></div>}
  </>
}
