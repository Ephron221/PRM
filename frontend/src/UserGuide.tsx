import React, { useState } from 'react'
import { ArrowRight, BookOpen, ClipboardList, FileText, Hospital, MessageSquare, Truck } from 'lucide-react'
import type { Page } from './navigation'

const steps:{title:string;desc:string;page:Page;icon:typeof BookOpen}[] = [
  {title:'Set up facilities',desc:'Enter the referring health centre, receiving hospital, province, district and unit in Facilities. These details populate new transfer forms.',page:'Facilities',icon:Hospital},
  {title:'Register a patient',desc:'Use Patients to register or edit a patient. Choose Refer on a patient record to prefill a new transfer form.',page:'Patients',icon:ClipboardList},
  {title:'Create a referral',desc:'Open Referrals and choose New referral. Complete the patient, transfer and clinical sections. Save a draft to return later, or submit when ready.',page:'Referrals',icon:FileText},
  {title:'Review incoming referrals',desc:'Open Incoming referrals to review submitted records. Record acknowledgement after reviewing the referral information.',page:'Incoming referrals',icon:ClipboardList},
  {title:'Track the transfer',desc:'Record departure and physical arrival as separate events in the referral record. An optional event time can be entered for each step.',page:'Transfer tracking',icon:Truck},
  {title:'Add hospital feedback',desc:'After arrival, open the record and enter the receiving hospital’s feedback. Saving feedback completes the transfer.',page:'Feedback',icon:MessageSquare}
]
export function UserGuide({navigate}:{navigate:(p:Page)=>void}) {
  const [open,setOpen] = useState(0)
  return <section className="card guide-card"><div className="section-head"><div><h2>Referral workflow</h2><p>Open a step for instructions and a direct link.</p></div><BookOpen size={21}/></div>
    {steps.map(({title,desc,page,icon:Icon},i)=><div className={'guide-step '+(open===i?'expanded':'')} key={title}>
      <button className="guide-toggle" aria-expanded={open===i} onClick={()=>setOpen(open===i?-1:i)}><span className="action-icon"><Icon size={19}/></span><span><small>Step 0{i+1}</small><strong>{title}</strong></span><span className="guide-plus">{open===i?'−':'+'}</span></button>
      {open===i&&<div className="guide-content"><p>{desc}</p><button className="outline" onClick={()=>navigate(page)}>Open {page} <ArrowRight size={15}/></button></div>}
    </div>)}
  </section>
}
