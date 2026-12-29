import React, { useState } from 'react'
import { Edit3, FileHeart, Plus, Search, Trash2, Users, X } from 'lucide-react'
import { age, type Patient, type Referral } from './data'

const blank = (facilityId=''):Patient => ({id:'PAT-'+crypto.randomUUID(),name:'',emr:'',sex:'',dob:'',district:'',phone:'',caregiver:'',caregiverPhone:'',sector:'',cell:'',village:'',facilityId})
type Props = {
  patients:Patient[]; referrals:Referral[]; saving:boolean; facilityId:string
  onSave:(p:Patient)=>Promise<boolean>; onRefer:(p:Patient)=>void; isAdmin:boolean; onDelete:(p:Patient)=>Promise<void>
}
export function PatientDirectory({patients,referrals,saving,facilityId,onSave,onRefer,isAdmin,onDelete}:Props) {
  const [query,setQuery] = useState('')
  const [editing,setEditing] = useState<Patient|null>(null)
  const [error,setError] = useState('')
  const filtered=patients.filter(p=>[p.name,p.emr,p.district].join(' ').toLowerCase().includes(query.toLowerCase()))
  const fields:[keyof Patient,string,string][] = [
    ['name','Patient full name','text'],['emr','EMR ID (UPID)','text'],['dob','Date of birth','date'],['district','District','text'],
    ['phone','Telephone','tel'],['caregiver','Caregiver name','text'],['caregiverPhone','Caregiver telephone','tel'],
    ['sector','Sector','text'],['cell','Cell','text'],['village','Village','text']
  ]
  const put=(key:keyof Patient,value:string)=>setEditing(p=>p?{...p,[key]:value}:p)
  const fromReferral=(r:Referral)=>({...blank(facilityId),sourceReferralId:r.id,name:r.name,emr:r.emr,sex:r.sex,dob:r.dob,district:r.district,phone:r.phone,caregiver:r.caregiver,
    caregiverPhone:r.details?.caregiverPhone||'',sector:r.details?.sector||'',cell:r.details?.cell||'',village:r.details?.village||''})
  const unregistered=referrals.filter(r=>!r.details?.patientId && !patients.some(p=>p.sourceReferralId===r.id || (p.emr && p.emr===r.emr)))
  const unique=Array.from(new Map(unregistered.map(r=>[r.emr||r.id,r])).values())
    .filter(r=>[r.name,r.emr,r.district].join(' ').toLowerCase().includes(query.toLowerCase()))
  return <>
    <section className="card list-card">
      <div className="toolbar"><label className="search"><Search size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search name, EMR ID (UPID) or district"/></label>
        <button className="primary" onClick={()=>{setError('');setEditing(blank(facilityId))}}><Plus size={17}/>Register patient</button></div>
      <div className="table-scroll"><table><thead><tr><th>Patient</th><th>EMR ID (UPID)</th><th>Age</th><th>District</th><th>Actions</th></tr></thead>
        <tbody>{filtered.map(p=><tr key={p.id}><td><strong>{p.name}</strong></td><td>{p.emr||'—'}</td><td>{age(p.dob)||'—'}</td><td>{p.district}</td>
          <td><div className="patient-actions"><button className="outline" onClick={()=>{setError('');setEditing(p)}}><Edit3 size={15}/>Edit</button><button className="outline" onClick={()=>onRefer(p)}><FileHeart size={15}/>Refer</button>{isAdmin&&<button className="danger-action" onClick={()=>void onDelete(p)}><Trash2 size={15}/>Delete</button>}</div></td></tr>)}
        {!filtered.length&&<tr><td colSpan={5} className="empty">No registered patients match this view.</td></tr>}</tbody></table></div>
    </section>
    {!!unique.length&&<section className="card padded patient-legacy"><h2>Patients from referrals</h2><p>Review the details before adding a referral’s patient to the registry.</p>
      {unique.map(r=><div className="item-row" key={r.id}><div><strong>{r.name}</strong><p>{r.emr||'No EMR ID (UPID)'} · {r.id}</p></div><button className="outline" onClick={()=>{setError('');setEditing(fromReferral(r))}}>Review & register</button></div>)}
    </section>}
    {editing&&<div className="overlay" onMouseDown={()=>setEditing(null)}><div className="dialog" role="dialog" aria-modal="true" aria-label="Patient registration" onMouseDown={e=>e.stopPropagation()}>
      <div className="dialog-head"><div><div className="eyebrow"><span/> Patient registry</div><h2>{patients.some(p=>p.id===editing.id)?'Edit patient':'Register patient'}</h2></div><button className="icon-btn" onClick={()=>setEditing(null)} aria-label="Close patient form"><X size={20}/></button></div>
      <div className="dialog-body">{error&&<div className="error">{error}</div>}<div className="form-grid">
        {fields.slice(0,3).map(([key,label,type])=><label className="field" key={key}><span>{label}</span><input type={type} value={editing[key]} onChange={e=>put(key,e.target.value)}/></label>)}
        <label className="field"><span>Sex</span><select value={editing.sex} onChange={e=>put('sex',e.target.value)}>{['','Female','Male','Other'].map(s=><option key={s}>{s}</option>)}</select></label>
        {fields.slice(3).map(([key,label,type])=><label className="field" key={key}><span>{label}</span><input type={type} value={editing[key]} onChange={e=>put(key,e.target.value)}/></label>)}
      </div></div>
      <div className="dialog-actions"><button className="outline" onClick={()=>setEditing(null)}>Cancel</button><button className="primary" disabled={saving} onClick={async()=>{
        if(!editing.name.trim()||!editing.district.trim()||!editing.sex){setError('Enter the patient name, sex and district.');return}
        if(editing.dob && new Date(editing.dob)>new Date()){setError('Date of birth cannot be in the future.');return}
        if(await onSave(editing)) setEditing(null)
        else setError('Patient could not be saved. Please try again.')
      }}><Users size={16}/>Save patient</button></div>
    </div></div>}
  </>
}
