import React from 'react'
import { ArrowDownLeft, ArrowRight, ArrowUpRight, Building2, ClipboardList, FileHeart, Hospital, Plus, Settings2, Truck, Activity, Clock3, CheckCircle2, BookOpen } from 'lucide-react'
import { formatDate, formatTime, type Referral } from './data'
import type { Page } from './navigation'
import type { User } from './Login'

type Props = {
  rows: Referral[]; from:string; to:string; ready:boolean
  role:User['role']
  navigate:(page:Page)=>void; onNew:()=>void; onRecord:(id:string)=>void
}
function TransferIllustration() {
  return <svg className="transfer-art" viewBox="0 0 450 260" role="img" aria-label="Illustration of two health facilities connected by a transfer route">
    <defs>
      <pattern id="art-grid" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="#9ddde7"/></pattern>
    </defs>
    <rect x="0" y="0" width="450" height="260" rx="22" fill="url(#art-grid)" opacity=".8"/>
    <ellipse cx="226" cy="224" rx="190" ry="14" fill="#c6edf3"/>
    <path d="M111 176 C165 176 164 91 220 91 S284 169 342 161" stroke="#00a8c2" strokeWidth="3" strokeDasharray="6 6" fill="none"/>
    <circle cx="221" cy="91" r="23" fill="white" stroke="#92dce7" strokeWidth="2"/>
    <path d="M210 91h6l3-7 5 14 3-7h6" stroke="#009ab2" strokeWidth="2.6" fill="none" strokeLinejoin="round"/>
    <g stroke="#087e91" strokeWidth="2" strokeLinejoin="round">
      <path d="M42 130l54-18 44 16-54 19z" fill="#b9e9f0"/>
      <path d="M42 130v66l44 18v-67z" fill="#fff"/>
      <path d="M86 147l54-19v66l-54 20z" fill="#e0f6f9"/>
      <path d="M51 143l26 10v13l-26-10zM51 165l26 10v13l-26-10z" fill="#83d5e1"/>
      <path d="M97 151l15-5v16l-15 5zM117 143l13-4v16l-13 4z" fill="#87d8e3"/>
      <path d="M100 187l16-6v19l-16 6z" fill="#53c0d2"/>
      <path d="M60 120v-22l27-9 24 9v21l-26 10z" fill="white"/>
      <path d="M60 98l25 10 26-10M85 108v21" fill="none"/>
      <path d="M72 104l0 12m-5-8 10 4" stroke="#00a8c2" strokeWidth="3"/>
      <path d="M303 93l58-21 48 18-60 22z" fill="#b9e9f0"/>
      <path d="M303 93v105l46 19V112z" fill="white"/>
      <path d="M349 112l60-22v105l-60 22z" fill="#e0f6f9"/>
      <path d="M312 109l28 11v13l-28-11zM312 132l28 11v13l-28-11zM312 155l28 11v13l-28-11z" fill="#83d5e1"/>
      <path d="M360 119l17-6v14l-17 7zM384 110l15-5v14l-15 6zM360 142l17-6v14l-17 7zM384 133l15-5v14l-15 6z" fill="#83d5e1"/>
      <path d="M365 184l23-8v24l-23 8z" fill="#53c0d2"/>
      <path d="M325 84V61l30-11 29 11v22l-33 12z" fill="white"/>
      <path d="M325 61l26 11 33-11M351 72v23" fill="none"/>
      <path d="M339 69v15m-6-10 12 5" stroke="#00a8c2" strokeWidth="3.5"/>
    </g>
    <g fontFamily="Segoe UI,Arial,sans-serif" fontSize="10" fontWeight="650" fill="#176978">
      <rect x="32" y="222" width="119" height="23" rx="11.5" fill="white" stroke="#a9dfe7"/><text x="91.5" y="237" textAnchor="middle">Health centre</text>
      <rect x="291" y="222" width="132" height="23" rx="11.5" fill="white" stroke="#a9dfe7"/><text x="357" y="237" textAnchor="middle">District hospital</text>
    </g>
  </svg>
}
export function Home({rows,from,to,ready,role,navigate,onNew,onRecord}:Props) {
  const pending=rows.filter(r=>r.status==='Submitted').length
  const active=rows.filter(r=>['Acknowledged','Departed'].includes(r.status)).length
  const arrived=rows.filter(r=>['Arrived','Completed'].includes(r.status)).length
  const latest=rows.flatMap(r=>(Array.isArray(r.events)?r.events:[]).map(e=>({...e,id:r.id}))).sort((a,b)=>b.time.localeCompare(a.time)).slice(0,4)
  const canRefer=role==='ADMIN'||role==='HEALTH_CENTRE'
  const actions = [
    ...(role!=='HEALTH_CENTRE'?[{title:'Incoming referrals',desc:'Review referrals sent to the hospital.',icon:ArrowDownLeft,page:'Incoming referrals' as Page}]:[]),
    ...(role!=='DISTRICT_HOSPITAL'?[{title:'Outgoing referrals',desc:'Manage submissions and drafts.',icon:ArrowUpRight,page:'Outgoing referrals' as Page}]:[]),
    {title:'Transfer tracking',desc:'Follow departure and arrival events.',icon:Truck,page:'Transfer tracking' as Page},
    {title:'Reports',desc:'Explore activity and export summaries.',icon:ClipboardList,page:'Reports' as Page}
  ]
  return <div className="home">
    <section className="home-hero">
      <div className="hero-copy"><div className="eyebrow"><span/> ReferralHub workspace</div>
        <h1>Patient transfer<br/>workspace</h1>
        <p>Coordinate referrals between health centres and district hospitals, from submission through arrival and feedback.</p>
        <div className="hero-actions">{canRefer&&<button className="primary" onClick={onNew}><Plus size={18}/>New referral</button>}<button className="outline" onClick={()=>navigate(role==='HEALTH_CENTRE'?'Outgoing referrals':'Incoming referrals')}>{role==='HEALTH_CENTRE'?'View outgoing':'View incoming'} <ArrowRight size={16}/></button></div>
      </div>
      <div className="hero-art"><TransferIllustration/></div>
    </section>
    <div className="home-metrics">
      {[{label:'All referrals',n:rows.length,icon:FileHeart,page:(role==='DISTRICT_HOSPITAL'?'Incoming referrals':'Referrals') as Page},{label:role==='HEALTH_CENTRE'?'Awaiting response':'Awaiting acknowledgement',n:pending,icon:Clock3,page:(role==='HEALTH_CENTRE'?'Outgoing referrals':'Incoming referrals') as Page},{label:'In transfer',n:active,icon:Truck,page:'Transfer tracking' as Page},{label:'Arrived or completed',n:arrived,icon:CheckCircle2,page:'Dashboard' as Page}].map(({label,n,icon:Icon,page})=><button className="home-metric card" key={label} onClick={()=>navigate(page)}><span className="metric-symbol"><Icon size={20}/></span><span><strong>{n}</strong><small>{label}</small></span><ArrowRight size={15} className="metric-arrow"/></button>)}
    </div>
    <section className="home-section"><div className="section-head"><div><div className="eyebrow"><span/> Quick access</div><h2>Workspace actions</h2></div></div>
      <div className="action-grid">{actions.map(({title,desc,icon:Icon,page})=><button className="action-card card" key={title} onClick={()=>navigate(page)}><span className="action-icon"><Icon size={22}/></span><ArrowUpRight size={17} className="action-arrow"/><strong>{title}</strong><small>{desc}</small></button>)}</div>
    </section>
    <div className="home-lower">
      <section className="card home-activity"><div className="section-head"><div><h2>Recent activity</h2><p>Latest recorded transfer events</p></div><button className="outline" onClick={()=>navigate('Dashboard')}>Dashboard <ArrowRight size={15}/></button></div>
        {latest.length ? latest.map((e,i)=><button className="activity-row" key={e.id+e.time+i} onClick={()=>onRecord(e.id)}><span className="activity-dot"><Activity size={16}/></span><span><strong>{e.label}</strong><small>{e.id}</small></span><time>{formatDate(e.time)} · {formatTime(e.time)}</time></button>) : <div className="home-empty"><Activity size={23}/><strong>No transfer activity yet</strong><p>Recorded events will appear here as referrals progress.</p></div>}
      </section>
      <section className="card home-facilities"><div className="section-head"><div><h2>Facility workspace</h2><p>Referral endpoints</p></div><Building2 size={19}/></div>
        <div className="facility-line"><span><Building2 size={19}/></span><div><small>Referring facility</small><strong>{from || 'Not configured'}</strong></div></div>
        <div className="facility-line"><span><Hospital size={19}/></span><div><small>Receiving hospital</small><strong>{to || 'Not configured'}</strong></div></div>
        {role==='ADMIN'?<button className="outline" onClick={()=>navigate('Facilities')}><Settings2 size={15}/>{ready?'Manage facilities':'Set up facilities'}</button>:<p className="muted">Facility settings are managed by a system administrator.</p>}
        <button className="text-action" onClick={()=>navigate('User guide')}><BookOpen size={15}/>Open user guide <ArrowRight size={14}/></button>
      </section>
    </div>
  </div>
}
