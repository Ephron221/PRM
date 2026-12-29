import React, { useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { age, formatDate, type Referral } from './data'
import { Check, Copy } from 'lucide-react'

export function TransferDocument({record:r}:{record:Referral}) {
  const d = r.details || {}
  const [copied,setCopied]=useState(false)
  const copyReference=async()=>{
    try{await navigator.clipboard.writeText(r.id);setCopied(true);window.setTimeout(()=>setCopied(false),1800)}catch{setCopied(false)}
  }
  const field = (label:string, value?:string) => <span className="doc-field"><b>{label}: </b><span>{value || '—'}</span></span>
  const block = (label:string, value?:string) => <section className="doc-block"><b>{label}</b><div>{value || '—'}</div></section>
  const treatmentKeys = Object.keys(d).filter(k=>/^Treatment \d+ Type$/.test(k))
  const treatment = Object.entries(d).filter(([k,v])=>k.startsWith('Treatment ')&&v).map(([k,v])=>k.replace(/^Treatment (\d+) /,'$1 · ')+': '+v).join('\n')
  const dt = (v?:string) => v ? new Date(v).toLocaleString('en-GB') : ''
  return <article className="print-sheet">
    <div className="doc-preview-meta"><span className="doc-preview-kicker">Patient transfer record</span><span className={'doc-status doc-status-'+r.status.toLowerCase()}>{r.status}</span></div>
    <header className="doc-header"><div className="doc-ministry"><b>REPUBLIC OF RWANDA</b><img src="/rwanda-emblem.png" alt="Rwanda emblem"/><b>MINISTRY OF HEALTH</b></div>
      <div className="doc-facilities">{field('Province',d.province)}{field('District',d.facilityDistrict)}{field('Name of Hospital',r.to)}{field('Name of Referring Facility',r.from)}{field('Referring Unit',d.unit)}{field('Receiving Clinician/Phone',[d.clinician,d.clinicianPhone].filter(Boolean).join(' / '))}</div></header>
    <h1>EXTERNAL TRANSFER FORM</h1>
    <div className="doc-line">{field('Client Name',r.name)}{field('EMR ID (UPID)',r.emr)}{field('Telephone',r.phone)}</div>
    <div className="doc-line">{field('Age (DOB)',[age(r.dob) || d.ageYears,r.dob].filter(Boolean).join(' / '))}{field('Sex',r.sex)}{field('Name of caregiver',r.caregiver)}{field('Caregiver telephone',d.caregiverPhone)}</div>
    <div className="doc-line">{field('District',r.district)}{field('Sector',d.sector)}{field('Cell',d.cell)}{field('Village',d.village)}</div>
    <div className="doc-line">{field('Date and time of admission',dt(d.admission))}{field('Date and time of decision to transfer',dt(d.decision))}</div>
    <div className="doc-line">{field('Receiving Facility',r.to)}{field('Receiving Service',r.service)}{field('Calling Time',dt(d.calling))}</div>
    <div className="doc-line">{field('Doctor name',d.clinician)}{field('Specialty',d.clinicianSpecialty)}{field('Telephone',d.clinicianPhone)}</div>
    <div className="doc-line">{field('Type of transfer',r.type)}</div>
    <div className="doc-line">{field('Time ambulance called',dt(d.ambulanceCalled))}{field('Time of departure',dt(d.departure))}</div>
    {block('Reason for Transfer',r.reason)}
    {block('Significant Findings',r.findings)}
    {block('Clinical Presentation',r.presentation)}
    <div className="doc-line">{field('Disability',d.disability)}{field('Type',d.disabilityType)}</div>
    <div className="doc-line doc-vitals"><b>Vital Signs</b>{[['T°','temperature'],['SpO₂','spo2'],['RR','rr'],['Pulse','pulse'],['BP','bp'],['Weight','weight'],['Height','height'],['MUAC','muac']].map(([l,k])=><React.Fragment key={k}>{field(l,d[k])}</React.Fragment>)}</div>
    {block('Laboratory',d.labs==='Results available'?[d.labName,d.labResult,d.labUnit,dt(d.labTime),d.labNotes].filter(Boolean).join(' · '):d.labs)}
    {block('Others',[r.notes,'Transfer ID: '+r.id].filter(Boolean).join('\n'))}
    {block('Diagnosis',r.diagnosis)}
    {block('Procedures and Treatments',treatment || (treatmentKeys.length?'':'—'))}
    <div className="doc-line">{field('Type of Transportation',[r.transport,d.transportOther].filter(Boolean).join(' / '))}{field('Health insurance',[d.insurance,d.insuranceOther].filter(Boolean).join(' / '))}</div>
    <div className="doc-line">{field('Care provider',[d.provider,d.providerId].filter(Boolean).join(' / '))}{field('Specialty',d.specialty)}</div>
    <div className="doc-line">{field('Consultation',d.consultation)}{field('Date / Time',dt(d.consultTime))}{field('Telephone',d.providerPhone)}</div>
    <div className="doc-qr"><QRCodeSVG value={r.id} size={64} title="Transfer reference code"/><small>Reference</small></div>
    <div className="doc-reference"><span>Transfer reference · {r.id} · {formatDate(r.created)}</span><button type="button" className="doc-copy" onClick={copyReference}>{copied?<Check size={14} />:<Copy size={14} />}{copied?'Copied':'Copy reference'}</button></div>
  </article>
}
