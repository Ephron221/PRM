import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { createPortal } from 'react-dom'
import { TransferDocument } from './TransferDocument'
import { Home } from './Home'
import { UserGuide } from './UserGuide'
import { PatientDirectory } from './PatientDirectory'
import { Login, type User } from './Login'
import { UserManagement } from './UserManagement'
import { AuditLogs } from './AuditLogs'
import { PasswordChange } from './PasswordChange'
import { pageFromHash, pageSlug, type Page } from './navigation'
import { apiUrl } from './api'
import { LogOut, Activity, ArrowDownRight, ArrowRight, ArrowUpRight, BarChart3, Bell, CalendarDays, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, ClipboardList, Clock3, FileHeart, FileText, HeartPulse, LayoutDashboard, Menu, Plus, Search, Settings2, Stethoscope, Truck, Users, X, Download, Globe, Building2, MessageSquare, Filter, Printer, CircleHelp, RefreshCw, Trash2, Pencil, Hospital, HeartPulse as FacilityIcon } from 'lucide-react'
import { age, exportCsv, facilities, formatDate, formatTime, statusList, type Referral, type Status, type Patient } from './data'
import './style.css'

const groups: {title:string; items:{label:Page; icon:typeof Activity}[]}[] = [
  {title:'WORKSPACE',items:[{label:'Home',icon:HeartPulse},{label:'Dashboard',icon:LayoutDashboard},{label:'Referrals',icon:FileHeart},{label:'Incoming referrals',icon:ArrowDownRight},{label:'Outgoing referrals',icon:ArrowUpRight},{label:'Transfer tracking',icon:Truck},{label:'Patients',icon:Users}]},
  {title:'OPERATIONS',items:[{label:'Feedback',icon:MessageSquare},{label:'Reports',icon:BarChart3},{label:'Notifications',icon:Bell}]},
  {title:'WORKSPACE MANAGEMENT',items:[{label:'Facilities',icon:Building2},{label:'Users',icon:Users},{label:'Audit logs',icon:ClipboardList},{label:'Settings',icon:Settings2},{label:'User guide',icon:CircleHelp}]}
]
type RegisteredFacility={id:string;name:string}
type FacilitySettings = {from:string;to:string;fromFacilityId:string;toFacilityId:string;province:string;district:string;unit:string;healthCentres?:RegisteredFacility[];receivingFacilities?:RegisteredFacility[]}
const emptyFacilities:FacilitySettings = {from:'',to:'',fromFacilityId:'',toFacilityId:'',province:'',district:'',unit:'',healthCentres:[],receivingFacilities:[]}
function Logo() {
  return <div className="brandmark"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M16 5h8v11h11v8H24v11h-8V24H5v-8h11z" fill="currentColor"/><path d="M7 21h7l3-5 5 10 4-7h7" fill="none" stroke="white" strokeWidth="2.3" strokeLinejoin="round"/></svg></div>
}
function Badge({status}:{status:string}) {
  return <span className={'badge badge-'+status.toLowerCase()}><i/>{status}</span>
}
function App() {
  const [authReady,setAuthReady]=useState(false)
  const [user,setUser]=useState<User|null>(null)
  const [rows,setRows] = useState<Referral[]>([])
  const [patients,setPatients] = useState<Patient[]>([])
  const [patientDraft,setPatientDraft] = useState<Patient|null>(null)
  const [page,setPage] = useState<Page>(pageFromHash)
  const [modal,setModal] = useState<'new'|null>(null)
  const [editing,setEditing] = useState<Referral|null>(null)
  const [apiError,setApiError] = useState('')
  const [facility,setFacility] = useState<FacilitySettings>(emptyFacilities)
  const [loaded,setLoaded] = useState(false)
  const [saving,setSaving] = useState(false)
  const [selected,setSelected] = useState<string|null>(null)
  const [query,setQuery] = useState('')
  const [filter,setFilter] = useState('All statuses')
  const [range,setRange] = useState(7)
  const [menu,setMenu] = useState(false)
  const [searchOpen,setSearchOpen] = useState(false)
  const [globalQuery,setGlobalQuery] = useState('')
  const [refreshing,setRefreshing] = useState(false)
  const [notice,setNotice] = useState('')
  const [language,setLanguage] = useState(()=>localStorage.getItem('referral-language') || 'en')
  const [read,setRead] = useState(()=>localStorage.getItem('referral-read') || '')
  const [feedback,setFeedback] = useState('')
  const [showDocument,setShowDocument] = useState(false)
  const [eventTime,setEventTime] = useState('')
  const [showCancel,setShowCancel] = useState(false)
  const [cancelReason,setCancelReason] = useState('')
  const [limit,setLimit] = useState(10)
  const loadWorkspace = async (account:User) => {
    setLoaded(false);setApiError('')
    try {
      const [recordResponse,patientResponse,facilityResponse]=await Promise.all([
        fetch(apiUrl('referrals'),{credentials:'include'}),
        fetch(apiUrl('patients'),{credentials:'include'}),
        fetch(apiUrl('facilities'),{credentials:'include'})
      ])
      if(!recordResponse.ok||!patientResponse.ok||!facilityResponse.ok) {
        const failed=[recordResponse,patientResponse,facilityResponse].find(response=>!response.ok)
        let detail='Workspace data could not be loaded.'
        try { const body=await failed?.json(); if(typeof body?.error==='string') detail=body.error } catch {}
        throw new Error(detail)
      }
      const [records,people,settings]=await Promise.all([recordResponse.json(),patientResponse.json(),facilityResponse.json()])
      if(!Array.isArray(records)||!Array.isArray(people)||!settings||typeof settings!=='object') throw new Error('The server returned invalid workspace data. Refresh and try again.')
      const safeRecords=(records as Partial<Referral>[]).filter(record=>record&&typeof record.id==='string'&&typeof record.name==='string'&&typeof record.status==='string').map(record=>({...record,events:Array.isArray(record.events)?record.events.filter(event=>event&&typeof event.label==='string'&&typeof event.time==='string'):[]} as Referral))
      const safeSettings:FacilitySettings={...emptyFacilities,...settings}
      for(const key of ['from','to','fromFacilityId','toFacilityId','province','district','unit'] as const) if(typeof safeSettings[key]!=='string') safeSettings[key]=''
      if(!Array.isArray(safeSettings.receivingFacilities))safeSettings.receivingFacilities=safeSettings.to&&safeSettings.toFacilityId?[{id:safeSettings.toFacilityId,name:safeSettings.to}]:[]
      safeSettings.receivingFacilities=safeSettings.receivingFacilities.filter(item=>item&&typeof item.id==='string'&&item.id.trim()&&typeof item.name==='string'&&item.name.trim())
      if(!Array.isArray(safeSettings.healthCentres))safeSettings.healthCentres=safeSettings.from&&safeSettings.fromFacilityId?[{id:safeSettings.fromFacilityId,name:safeSettings.from}]:[]
      safeSettings.healthCentres=safeSettings.healthCentres.filter(item=>item&&typeof item.id==='string'&&item.id.trim()&&typeof item.name==='string'&&item.name.trim())
      facilities[0]=safeSettings.from;facilities[1]=safeSettings.to
      setFacility(safeSettings);setRows(safeRecords);setPatients((people as Patient[]).filter(p=>account.role==='ADMIN'||p.facilityId===account.facilityId));setLoaded(true)
    } catch(e) {setApiError(e instanceof Error?e.message:'Workspace data could not be loaded.')}
  }
  useEffect(()=>{
    fetch(apiUrl('auth/me'),{credentials:'include'}).then(async response=>{
      const data=await response.json().catch(()=>({}))
      if(response.status===401){setUser(null);setAuthReady(true);return}
      if(!response.ok)throw new Error(typeof data.error==='string'?data.error:`Sign-in service failed (HTTP ${response.status}).`)
      setUser(data.user);setAuthReady(true)
    }).catch(error=>{setUser(null);setAuthReady(true);setApiError(error instanceof Error?error.message:'Could not connect to the sign-in service.')})
  },[])
  useEffect(()=>{if(user) void loadWorkspace(user)},[user?.id])
  const signedIn = (account:User) => {
    setUser(account);setApiError('');setPage('Home');window.history.replaceState(null,'','#/home')
  }
  const signOut = async () => {
    try {await fetch(apiUrl('auth/logout'),{credentials:'include',method:'POST'})} finally {
      setUser(null);setRows([]);setPatients([]);setLoaded(false);setSelected(null);setPage('Home');window.history.replaceState(null,'','#/home')
    }
  }
  const refresh = async () => {
    setRefreshing(true)
    try {
      const response = await fetch(apiUrl('referrals'),{credentials:'include'})
      if (!response.ok) throw new Error()
      setRows(await response.json() as Referral[]);setApiError('');setNotice('Referrals refreshed')
    } catch {setApiError('Could not refresh referrals. Please try again.')}
    finally {setRefreshing(false)}
  }
  useEffect(()=>{
    if (!searchOpen) return
    const close = (e:KeyboardEvent) => {if(e.key==='Escape') setSearchOpen(false)}
    window.addEventListener('keydown',close)
    return ()=>window.removeEventListener('keydown',close)
  },[searchOpen])
  const persist = async (r:Referral):Promise<{ok:boolean;error?:string}> => {
    setSaving(true)
    try {
      const response = await fetch(apiUrl('referrals/'+encodeURIComponent(r.id)),{credentials:'include',method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(r)})
      const body=await response.json().catch(()=>({}))
      if (!response.ok) throw new Error(typeof body.error==='string'?body.error:`Save failed (HTTP ${response.status}).`)
      setRows(prev=>[r,...prev.filter(x=>x.id!==r.id)]);setApiError('');return {ok:true}
    } catch(error) {const message=error instanceof Error?error.message:'The referral could not be saved. Please try again.';setApiError(message);return {ok:false,error:message}}
    finally {setSaving(false)}
  }
  const savePatient = async (p:Patient) => {
    setSaving(true)
    try {
      const response=await fetch(apiUrl('patients/'+encodeURIComponent(p.id)),{credentials:'include',method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(p)})
      if (!response.ok) throw new Error()
      setPatients(prev=>[p,...prev.filter(x=>x.id!==p.id)].sort((a,b)=>a.name.localeCompare(b.name)))
      setApiError('');setNotice('Patient saved');return true
    } catch {setApiError('Patient could not be saved.');return false}
    finally {setSaving(false)}
  }
  const saveFacilities = async (settings:FacilitySettings) => {
    try {
      const response = await fetch(apiUrl('facilities'),{credentials:'include',method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(settings)})
      if (!response.ok) {const body=await response.json().catch(()=>({}));throw new Error(typeof body.error==='string'?body.error:'Facility settings could not be saved.')}
      facilities[0]=settings.from;facilities[1]=settings.to;setFacility(settings);setApiError('');setNotice('Facility settings saved');return true
    } catch(error) {setApiError(error instanceof Error?error.message:'Facility settings could not be saved.');return false}
  }
  const registerFacility = async(type:'HEALTH_CENTRE'|'DISTRICT_HOSPITAL',name:string) => {
    try{const response=await fetch(apiUrl('facilities/registry'),{credentials:'include',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type,name})});const body=await response.json();if(!response.ok)throw new Error(body.error||'Facility could not be registered');if(user)await loadWorkspace(user);setNotice(`${body.facility.name} registered · ${body.facility.id}`);return true}
    catch(error){setApiError(error instanceof Error?error.message:'Facility could not be registered');return false}
  }
  const updateRegisteredFacility = async(type:'HEALTH_CENTRE'|'DISTRICT_HOSPITAL',id:string,name:string) => {
    try{const response=await fetch(apiUrl('facilities/registry/'+encodeURIComponent(id)),{credentials:'include',method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({type,name})});const body=await response.json();if(!response.ok)throw new Error(body.error||'Facility could not be updated');if(user)await loadWorkspace(user);setNotice('Facility updated');return true}
    catch(error){setApiError(error instanceof Error?error.message:'Facility could not be updated');return false}
  }
  const deleteRegisteredFacility = async(type:'HEALTH_CENTRE'|'DISTRICT_HOSPITAL',id:string) => {
    try{const response=await fetch(apiUrl('facilities/registry/'+encodeURIComponent(id)),{credentials:'include',method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({type})});const body=await response.json();if(!response.ok)throw new Error(body.error||'Facility could not be deleted');if(user)await loadWorkspace(user);setNotice('Facility deleted');return true}
    catch(error){setApiError(error instanceof Error?error.message:'Facility could not be deleted');return false}
  }
  const repairFacilityIds = async() => {
    try{const response=await fetch(apiUrl('facilities/repair-ids'),{credentials:'include',method:'POST'});const body=await response.json();if(!response.ok)throw new Error(body.error||'Facility IDs could not be updated');if(user)await loadWorkspace(user);setNotice(body.updated?`${body.updated} legacy facility ID${body.updated===1?' was':'s were'} updated and linked to user accounts`:'All facility IDs are already connected');return true}
    catch(error){setApiError(error instanceof Error?error.message:'Facility IDs could not be updated');return false}
  }
  const cancelTransfer = async (record:Referral) => {
    setSaving(true)
    try {
      const response=await fetch(apiUrl('referrals/'+encodeURIComponent(record.id)),{credentials:'include',method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({reason:cancelReason.trim()})})
      const body=await response.json()
      if(!response.ok) throw new Error(body.error||'Transfer could not be cancelled.')
      setRows(previous=>previous.map(item=>item.id===record.id?body.referral:item));setSelected(null);setShowCancel(false);setCancelReason('');setApiError('');setNotice('Transfer cancelled and retained in history')
    } catch(error){setApiError(error instanceof Error?error.message:'Transfer could not be cancelled.')}
    finally{setSaving(false)}
  }
  const deletePatient = async (patient:Patient) => {
    if(!window.confirm(`Delete patient ${patient.name}? This cannot be undone.`))return
    const reason=window.prompt('Enter a reason for deleting this patient (at least 5 characters):')?.trim()||''
    if(reason.length<5)return
    try{const response=await fetch(apiUrl('patients/'+encodeURIComponent(patient.id)),{credentials:'include',method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({reason})});const body=await response.json();if(!response.ok)throw new Error(body.error||'Patient could not be deleted');setPatients(previous=>previous.filter(p=>p.id!==patient.id));setNotice('Patient deleted')}
    catch(error){setApiError(error instanceof Error?error.message:'Patient could not be deleted.')}
  }
  const deleteTransfer = async (record:Referral) => {
    if(!window.confirm(`Permanently delete transfer ${record.id} for ${record.name}? The transfer details will be removed.`))return
    const reason=window.prompt('Enter a reason for deleting this transfer (at least 5 characters):')?.trim()||''
    if(reason.length<5)return
    setSaving(true)
    try{const response=await fetch(apiUrl('admin/referrals/'+encodeURIComponent(record.id)),{credentials:'include',method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({reason})});const body=await response.json();if(!response.ok)throw new Error(body.error||'Transfer could not be deleted');setRows(previous=>previous.filter(item=>item.id!==record.id));setSelected(null);setNotice('Transfer deleted and recorded in audit logs')}
    catch(error){setApiError(error instanceof Error?error.message:'Transfer could not be deleted.')}
    finally{setSaving(false)}
  }
  useEffect(()=>{if(notice){const t=setTimeout(()=>setNotice(''),3500);return ()=>clearTimeout(t)}},[notice])
  const t = (s:string) => language === 'rw' ? (translations[s] || s) : s
  const permitted:Record<User['role'],Page[]> = {
    ADMIN:['Home','Dashboard','Referrals','Incoming referrals','Outgoing referrals','Transfer tracking','Patients','Feedback','Reports','Notifications','Facilities','Users','Audit logs','Settings','User guide'],
    HEALTH_CENTRE:['Home','Dashboard','Referrals','Outgoing referrals','Transfer tracking','Patients','Feedback','Reports','Notifications','Settings','User guide'],
    DISTRICT_HOSPITAL:['Home','Dashboard','Incoming referrals','Transfer tracking','Feedback','Reports','Notifications','User guide']
  }
  const canVisit=(p:Page)=>!!user&&permitted[user.role].includes(p)
  const go = (requested:Page) => {
    const p=canVisit(requested)?requested:'Home'
    if (window.location.hash !== '#/'+pageSlug(p)) window.history.pushState(null,'','#/'+pageSlug(p))
    setPage(p);setQuery('');setFilter('All statuses');setLimit(10);setMenu(false);setSelected(null);setShowDocument(false)
  }
  useEffect(()=>{
    const sync = () => {const requested=pageFromHash();setPage(canVisit(requested)?requested:'Home');setQuery('');setFilter('All statuses');setLimit(10);setMenu(false);setSelected(null);setShowDocument(false)}
    window.addEventListener('popstate',sync);window.addEventListener('hashchange',sync)
    return ()=>{window.removeEventListener('popstate',sync);window.removeEventListener('hashchange',sync)}
  },[user])
  const active = rows.find(r=>r.id===selected)
  const canEditActive=!!active&&!!user&&active.status!=='Cancelled'&&(user.role==='ADMIN'||(user.role==='HEALTH_CENTRE'&&['Draft','Submitted','Acknowledged'].includes(active.status)))
  const canCancelActive=!!active&&!!user&&!['Completed','Cancelled'].includes(active.status)&&(user.role==='ADMIN'||(user.role==='HEALTH_CENTRE'&&!['Departed','Arrived'].includes(active.status)))
  const sorted = useMemo(()=>[...rows].sort((a,b)=>b.created.localeCompare(a.created)),[rows])
  const period = useMemo(()=> {
    const start = new Date(); start.setHours(0,0,0,0); start.setDate(start.getDate()-range+1)
    return sorted.filter(r=>new Date(r.created)>=start && r.status!=='Draft')
  },[sorted,range])
  const roleRows=sorted.filter(r=>!!user&&(user.role==='ADMIN'||(user.role==='HEALTH_CENTRE'&&r.fromFacilityId===user.facilityId)||(user.role==='DISTRICT_HOSPITAL'&&r.toFacilityId===user.facilityId)))
  const sideFacilityLabel=user?.role==='HEALTH_CENTRE'?'Referring facility':user?.role==='DISTRICT_HOSPITAL'?'Receiving hospital':'System workspace'
  const sideFacilityName=user?.role==='HEALTH_CENTRE'?(facility.from||'Facility not configured'):user?.role==='DISTRICT_HOSPITAL'?(facility.to||'Facility not configured'):'All facilities'
  const scoped = roleRows.filter(r=>page==='Incoming referrals' ? r.status!=='Draft' : page==='Transfer tracking' ? ['Acknowledged','Departed','Arrived'].includes(r.status) : true)
  const filtered = scoped.filter(r=>(filter==='All statuses'||r.status===filter) && [r.id,r.name,r.service,r.type,r.status].join(' ').toLowerCase().includes(query.toLowerCase()))
  const advance = async (r:Referral) => {
    const next = user?.role==='HEALTH_CENTRE' ? (r.status==='Acknowledged'?'Departed':null)
      : user?.role==='DISTRICT_HOSPITAL' ? (r.status==='Submitted'?'Acknowledged':r.status==='Departed'?'Arrived':null)
      : statusList[statusList.indexOf(r.status)+1]
    if (!next) return
    const time = eventTime ? new Date(eventTime).toISOString() : new Date().toISOString()
    if ((await persist({...r,status:next,details:{...r.details,...(next==='Departed'?{departure:time}:{}),...(next==='Arrived'?{arrival:time}:{})},events:[...r.events,{label:next,time}]})).ok) {setEventTime('');setNotice(next+' recorded')}
  }
  const create = async (r:Referral) => {
    const result=await persist(r)
    if (!result.ok) return result
    setEditing(null);setPatientDraft(null);setModal(null);setNotice(r.status==='Draft'?'Draft saved':'Referral submitted');go('Referrals');setSelected(r.id);return result
  }
  const beginReferral = () => {
    const sourceExists=user?.role==='HEALTH_CENTRE'?Boolean(user.facilityId):Boolean(facility.healthCentres?.length||(facility.from&&facility.fromFacilityId))
    if (!loaded || !sourceExists || !(facility.receivingFacilities?.length||facility.toFacilityId)) {go(user?.role==='ADMIN'?'Facilities':'Home');setNotice('Ask an administrator to assign your facility and configure at least one receiving hospital before creating a referral');return false}
    setPatientDraft(null);setModal('new');return true
  }
  const pending = roleRows.filter(r=>r.status==='Submitted')
  const unread = pending.filter(r=>!read.includes(r.id)).length
  const stats = [
    {label:'Total referrals',value:period.length,icon:ClipboardList,sub:'In selected period'},
    {label:'Awaiting acknowledgement',value:period.filter(r=>r.status==='Submitted').length,icon:Clock3,sub:'Needs review'},
    {label:'In transfer',value:period.filter(r=>['Acknowledged','Departed'].includes(r.status)).length,icon:Truck,sub:'Active transfers'},
    {label:'Arrived / completed',value:period.filter(r=>['Arrived','Completed'].includes(r.status)).length,icon:CheckCircle2,sub:'Received at hospital'}
  ]
  const dayLabels = Array.from({length:range},(_,i)=>{const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()-range+1+i);return d})
  const counts = dayLabels.map(d=>period.filter(r=>new Date(r.created).toDateString()===d.toDateString()).length)
  const statusCounts = ['Submitted','Acknowledged','Departed','Arrived','Completed','Cancelled'].map(s=>roleRows.filter(r=>r.status===s).length)
  function table(list:Referral[], compact=false) {
    return <div className="table-scroll"><table><thead><tr><th>{t('Reference')}</th><th>{t('Patient')}</th><th>{t('Transfer type')}</th><th>{t('Status')}</th><th>{t('Date')}</th><th></th></tr></thead><tbody>
      {list.map(r=><tr key={r.id} onClick={()=>setSelected(r.id)}><td><button className="link ref-id" onClick={()=>setSelected(r.id)}>{r.id}</button></td><td><div className="patient-cell"><span className="initials">{r.name.split(' ').map(x=>x[0]).slice(0,2).join('')}</span><span><strong>{r.name}</strong>{!compact&&<small>{r.emr || 'No EMR ID (UPID)'}</small>}</span></div></td><td>{t(r.type)}</td><td><Badge status={r.status}/></td><td className="date-cell">{formatDate(r.created)}</td><td><ChevronRight size={16}/></td></tr>)}
      {!list.length&&<tr><td colSpan={6} className="empty">No referrals found for this selection.</td></tr>}
    </tbody></table></div>
  }
  if(!authReady) return <div className="auth-loading">Loading secure workspace…</div>
  if(!user) return <><Login onLogin={signedIn}/>{apiError&&<div className="toast auth-toast">{apiError}</div>}</>
  return <div className="app">
    {menu&&<div className="mobile-scrim" onClick={()=>setMenu(false)}/>}
    <aside className={'sidebar '+(menu?'open':'')}>
      <div className="brand"><Logo/><div><b>Referral<span>Hub</span></b><small>Patient transfer system</small></div></div>
      <div className="side-content">{groups.map(g=>({...g,items:g.items.filter(item=>canVisit(item.label))})).filter(g=>g.items.length>0).map(g=><div className="nav-group" key={g.title}><div className="nav-title">{g.title}</div>{g.items.map(({label,icon:Icon})=><button key={label} aria-current={page===label?'page':undefined} className={'nav-item '+(page===label?'active':'')} onClick={()=>go(label)}><Icon size={19} strokeWidth={1.8}/><span>{t(label)}</span>{label==='Notifications'&&unread>0&&<em>{unread}</em>}</button>)}</div>)}</div>
      <div className="side-bottom"><div className="facility-icon"><Building2 size={20}/></div><div><small>{sideFacilityLabel}</small><strong>{sideFacilityName}</strong></div></div>
    </aside>
    <div className="workspace min-w-0 flex-1">
      <header className="topbar"><div className="crumb"><button className="mobile-menu icon-btn" onClick={()=>setMenu(true)} aria-label="Open navigation"><Menu size={21}/></button><span>Workspace</span><ChevronRight size={15}/><strong>{t(page)}</strong></div>
        <div className="top-actions"><button className="icon-btn" aria-label="Search workspace" onClick={()=>{setGlobalQuery('');setSearchOpen(true)}}><Search size={19}/></button><span className="demo-tag">Database workspace</span><button className="language" onClick={()=>{setLanguage(language==='en'?'rw':'en');localStorage.setItem('referral-language',language==='en'?'rw':'en')}}><Globe size={17}/>{language==='en'?'EN':'RW'}<ChevronDown size={13}/></button>
          <button className="icon-btn bell" aria-label="Notifications" onClick={()=>go('Notifications')}><Bell size={20}/>{unread>0&&<i/>}</button>
          <div className="profile"><span className="avatar"><Building2 size={18}/></span><div><strong>{user.fullName}</strong><small>{user.role.replaceAll('_',' ')}</small></div><button className="icon-btn signout" onClick={signOut} aria-label="Sign out"><LogOut size={17}/></button></div>
        </div>
      </header>
      <main>{apiError&&<div className="error">{apiError}</div>}{!loaded&&!apiError&&<p>Loading workspace…</p>}<div className="workspace-warning">Clinical use requires completed account and facility access controls. Use synthetic records for now.</div>
      {page==='Home' ? <Home rows={roleRows} from={facility.from} to={facility.to} ready={!!(facility.from&&facility.to&&facility.fromFacilityId&&facility.toFacilityId)} role={user.role} navigate={go} onNew={beginReferral} onRecord={id=>{setShowDocument(false);setSelected(id)}}/> : page==='Dashboard' ? <>
        <div className="page-heading"><div><div className="eyebrow"><span/> {t('Clinical workspace')}</div><h1>{t('Referral overview')}</h1><p>{t('Monitor patient referrals and transfer activity across your facilities.')}</p></div>
          <div className="heading-actions"><label className="select-wrap"><CalendarDays size={17}/><select value={range} onChange={e=>setRange(Number(e.target.value))}><option value={7}>Last 7 days</option><option value={14}>Last 14 days</option><option value={30}>Last 30 days</option></select><ChevronDown size={15}/></label>
          {user.role!=='DISTRICT_HOSPITAL'&&<button className="primary" onClick={beginReferral}><Plus size={19}/>{t('New referral')}</button>}</div>
        </div>
        <div className="stats">{stats.map(({label,value,icon:Icon,sub},i)=><div className="stat card" key={label}><div className="stat-top"><span className="stat-icon"><Icon size={21}/></span><span className="stat-index">0{i+1}</span></div><div className="stat-value">{value}</div><strong>{t(label)}</strong><small>{sub}</small></div>)}</div>
        <div className="charts">
          <section className="card trend"><div className="section-head"><div><h2>{t('Referral activity')}</h2><p>Daily referral submissions</p></div><span className="chart-key"><i/> Referrals</span></div>
            <Trend counts={counts} days={dayLabels}/>
          </section>
          <section className="card distribution"><div className="section-head"><div><h2>{t('Transfer status')}</h2><p>All referral records</p></div></div>
            <Donut values={statusCounts}/>
          </section>
        </div>
          <section className="card recent"><div className="section-head"><div><h2>{t('Recent referrals')}</h2><p>Latest activity from your workspace</p></div><button className="outline" onClick={()=>go(user.role==='DISTRICT_HOSPITAL'?'Incoming referrals':'Referrals')}>{user.role==='DISTRICT_HOSPITAL'?'View incoming':'View all'} <ArrowRight size={16}/></button></div>{table(sorted.slice(0,5),true)}</section>
      </> : <>
        <div className="page-heading"><div><div className="eyebrow"><span/> {t('Clinical workspace')}</div><h1>{t(page)}</h1><p>{pageDescriptions[page]}</p></div>
          {['Referrals','Outgoing referrals'].includes(page)&&<button className="primary" onClick={beginReferral}><Plus size={18}/>{t('New referral')}</button>}
          {page==='Reports'&&<button className="primary" onClick={()=>exportCsv(period)}><Download size={18}/>Export CSV</button>}
        </div>
        {(['Incoming referrals','Outgoing referrals','Transfer tracking'] as Page[]).includes(page)&&<div className="queue-summary">
          {(page==='Incoming referrals'?['Submitted','Acknowledged','Arrived','Completed','Cancelled']:page==='Outgoing referrals'?['Draft','Submitted','Acknowledged','Departed','Completed','Cancelled']:['Acknowledged','Departed','Arrived']).map(status=><button key={status} className={'queue-chip '+(filter===status?'chosen':'')} onClick={()=>setFilter(filter===status?'All statuses':status)}><span>{status}</span><b>{scoped.filter(r=>r.status===status).length}</b></button>)}
        </div>}
        {(['Referrals','Incoming referrals','Outgoing referrals','Transfer tracking'] as Page[]).includes(page)&&<section className="card list-card"><div className="toolbar"><label className="search"><Search size={18}/><input placeholder="Search reference, patient or service" value={query} onChange={e=>{setQuery(e.target.value);setLimit(10)}}/></label><label className="select-wrap"><Filter size={16}/><select value={filter} onChange={e=>setFilter(e.target.value)}><option>All statuses</option>{[...statusList,'Draft'].map(s=><option key={s}>{s}</option>)}</select><ChevronDown size={14}/></label><button className="icon-btn" aria-label="Refresh referrals" disabled={refreshing} onClick={refresh}><RefreshCw size={17} className={refreshing?'spin':''}/></button></div>
          {table(filtered.slice(0,limit))}<div className="list-footer">Showing {Math.min(limit,filtered.length)} of {filtered.length} <button className="outline" disabled={limit>=filtered.length} onClick={()=>setLimit(limit+10)}>Load more</button></div></section>}
        {page==='Users'&&user.role==='ADMIN'&&<UserManagement facilityOptions={{healthCentres:facility.healthCentres||[],receivingFacilities:facility.receivingFacilities||[]}} onFacilitiesChanged={()=>{void loadWorkspace(user)}} onError={setApiError} onNotice={setNotice}/>}
        {page==='Audit logs'&&user.role==='ADMIN'&&<AuditLogs onError={setApiError} onNotice={setNotice}/>}
        {page==='Facilities'&&<section className="card padded"><h2>Facility directory</h2><p>Register referring health centres and receiving hospitals for transfer forms.</p><FacilityEditor key={JSON.stringify(facility)} value={facility} onSave={saveFacilities} onCreate={registerFacility} onUpdate={updateRegisteredFacility} onDelete={deleteRegisteredFacility} onRepair={repairFacilityIds}/></section>}
        {page==='User guide'&&<UserGuide navigate={go}/>}
        {page==='Patients'&&<PatientDirectory patients={patients} referrals={rows} saving={saving} facilityId={user.facilityId} onSave={savePatient} onRefer={p=>{if(beginReferral()) setPatientDraft(p)}} isAdmin={user.role==='ADMIN'} onDelete={deletePatient}/>}
        {page==='Feedback'&&<section className="card padded"><h2>Hospital feedback</h2>{sorted.filter(r=>r.feedback||r.status==='Arrived').map(r=><div className="item-row" key={r.id}><div><button className="link" onClick={()=>setSelected(r.id)}>{r.id}</button><p>{r.feedback||'Awaiting feedback'}</p></div><Badge status={r.status}/></div>)}</section>}
        {page==='Notifications'&&<section className="card padded"><div className="section-head"><h2>Referral notifications</h2><button className="outline" onClick={()=>{const ids=pending.map(r=>r.id).join(',');setRead(ids);localStorage.setItem('referral-read',ids);setNotice('Notifications marked as read')}}>Mark all read</button></div>{pending.map(r=><div className="item-row" key={r.id}><div><strong>Referral awaiting acknowledgement</strong><p>{r.id} · {formatDate(r.created)}</p></div><button className="outline" onClick={()=>setSelected(r.id)}>Review</button></div>)}{!pending.length&&<p>No new notifications.</p>}</section>}
        {page==='Reports'&&<section className="card padded"><div className="section-head"><div><h2>Referral report</h2><p>Summary for the selected period</p></div><label className="select-wrap"><CalendarDays size={16}/><select value={range} onChange={e=>setRange(+e.target.value)}><option value={7}>Last 7 days</option><option value={14}>Last 14 days</option><option value={30}>Last 30 days</option></select></label></div><Trend counts={counts} days={dayLabels}/>{table(period)}</section>}
        {page==='Settings'&&<section className="card padded"><h2>Workspace settings</h2><div className="item-row"><div><strong>Interface language</strong><p>Choose your preferred language.</p></div><select className="plain-select" value={language} onChange={e=>{setLanguage(e.target.value);localStorage.setItem('referral-language',e.target.value)}}><option value="en">English</option><option value="rw">Kinyarwanda</option></select></div><div className="item-row"><div><strong>Facility details</strong><p>Manage the referring and receiving facilities.</p></div>{user.role==='ADMIN'&&<button className="outline" onClick={()=>go('Facilities')}>Open facilities <ArrowRight size={15}/></button>}</div><PasswordChange onNotice={setNotice} onError={setApiError}/></section>}
      </>}
      <footer><span>ReferralHub · Patient transfer workspace</span><span>Database workspace</span></footer>
      </main>
    </div>
    {searchOpen&&<div className="overlay" onMouseDown={()=>setSearchOpen(false)}><div className="dialog search-dialog" role="dialog" aria-modal="true" aria-label="Search workspace" onMouseDown={e=>e.stopPropagation()}>
      <div className="dialog-head"><div><div className="eyebrow"><span/> Workspace</div><h2>Search referrals</h2></div><button className="icon-btn" aria-label="Close search" onClick={()=>setSearchOpen(false)}><X size={20}/></button></div>
      <div className="dialog-body"><label className="search global-search"><Search size={18}/><input autoFocus value={globalQuery} onChange={e=>setGlobalQuery(e.target.value)} placeholder="Reference, patient or service"/></label>
      {globalQuery.trim() ? <div className="search-results">{sorted.filter(r=>[r.id,r.name,r.service].join(' ').toLowerCase().includes(globalQuery.trim().toLowerCase())).slice(0,12).map(r=><button className="activity-row" key={r.id} onClick={()=>{setSearchOpen(false);setSelected(r.id)}}><span className="activity-dot"><FileHeart size={16}/></span><span><strong>{r.name}</strong><small>{r.id}</small></span><Badge status={r.status}/></button>)}
      {!sorted.some(r=>[r.id,r.name,r.service].join(' ').toLowerCase().includes(globalQuery.trim().toLowerCase()))&&<p>No matching referrals.</p>}</div> : <p className="search-hint">Enter a reference, patient name or receiving service.</p>}</div>
    </div></div>}
    {(modal==='new'||editing)&&<ReferralForm facility={facility} user={user} initial={editing} patient={patientDraft} patients={patients} onClose={()=>{setModal(null);setEditing(null);setPatientDraft(null)}} onSave={create}/>}
    {active&&createPortal(<TransferDocument record={active}/>,document.body)}
    {active&&showDocument&&<div className="overlay document-overlay"><div className="dialog document-dialog"><div className="dialog-head"><div><div className="eyebrow"><span/> Transfer document</div><h2>External transfer form</h2></div><button className="icon-btn" onClick={()=>setShowDocument(false)} aria-label="Close preview"><X size={20}/></button></div><div className="dialog-body document-preview"><TransferDocument record={active}/></div><div className="dialog-actions"><button className="outline" onClick={()=>setShowDocument(false)}>Back to record</button><button className="primary" onClick={()=>window.print()}><Printer size={16}/>Print / Save PDF</button></div></div></div>}
    {active&&<div className="overlay" onMouseDown={()=>{setSelected(null);setFeedback('');setShowCancel(false);setCancelReason('')}}><div className="dialog detail" onMouseDown={e=>e.stopPropagation()}>
      <div className="dialog-head"><div><div className="eyebrow"><span/> Referral record</div><h2>{active.id}</h2></div><button className="icon-btn" onClick={()=>{setSelected(null);setShowCancel(false);setCancelReason('')}}><X size={20}/></button></div>
      <div className="dialog-body"><div className="detail-title"><h3>{active.name}</h3><Badge status={active.status}/></div>
      <div className="detail-grid">{[['EMR ID (UPID)',active.emr||'Not recorded'],['Sex',active.sex||'Not recorded'],['Date of birth',active.dob||'Not recorded'],['Age',age(active.dob)||'Not recorded'],['District',active.district||'Not recorded'],['Telephone',active.phone||'Not recorded'],['Caregiver',active.caregiver||'Not recorded'],['From',active.from],['To',active.to],['Service',active.service],['Transfer type',active.type],['Transport',active.transport],['Date',formatDate(active.created)],['Reason',active.reason],['Diagnosis',active.diagnosis||'Not recorded'],['Significant findings',active.findings||'Not recorded'],['Clinical presentation',active.presentation||'Not recorded'],['Other notes',active.notes||'Not recorded']].map(([k,v])=><div key={k}><small>{k}</small><strong>{v}</strong></div>)}</div>
      <div className="detail-grid">{Object.entries(active.details || {}).filter(([k,v])=>v&&!['name','emr','sex','dob','district','type','service','transport','reason','findings','presentation','diagnosis','notes'].includes(k)).map(([k,v])=><div key={k}><small>{extraFields.find(([key])=>key===k)?.[1] || k}</small><strong>{v}</strong></div>)}</div><h3>Transfer timeline</h3><div className="timeline">{active.events.map((ev,i)=><div key={i}><i/><strong>{ev.label}</strong><small>{formatDate(ev.time)} · {formatTime(ev.time)}</small>{ev.reason&&<p>{ev.reason}</p>}</div>)}</div>
      {(active.status==='Arrived'||active.feedback)&&<div className="feedback-box"><h3>Hospital feedback</h3>{active.feedback?<p>{active.feedback}</p>:user.role==='DISTRICT_HOSPITAL'||user.role==='ADMIN'?<><textarea value={feedback} onChange={e=>setFeedback(e.target.value)} placeholder="Enter hospital feedback"/><button className="outline" disabled={!feedback.trim()} onClick={async()=>{if((await persist({...active,feedback:feedback.trim(),status:'Completed',events:[...active.events,{label:'Feedback provided',time:new Date().toISOString()},{label:'Completed',time:new Date().toISOString()}]})).ok){setFeedback('');setNotice('Feedback saved')}}}>Save feedback & complete</button></>:<p>Awaiting feedback from the receiving hospital.</p>}</div>}
      {active.cancellationReason&&<div className="cancelled-note"><strong>Cancellation reason</strong><p>{active.cancellationReason}</p></div>}
      {showCancel&&<div className="cancel-panel"><h3>Cancel this transfer?</h3><p>The transfer will be removed from active work queues and kept in the history with this reason.</p><label className="field"><span>Reason for cancellation</span><textarea required minLength={5} maxLength={1000} value={cancelReason} onChange={e=>setCancelReason(e.target.value)} placeholder="Explain why this transfer is being cancelled"/></label><div className="action-right"><button className="outline" disabled={saving} onClick={()=>{setShowCancel(false);setCancelReason('')}}>Keep transfer</button><button className="danger-action" disabled={saving||cancelReason.trim().length<5} onClick={()=>void cancelTransfer(active)}>{saving?'Cancelling…':'Confirm cancellation'}</button></div></div>}
      {!['Draft','Arrived','Completed'].includes(active.status)&&<label className="field event-time"><span>Event date and time (optional)</span><input type="datetime-local" value={eventTime} onChange={e=>setEventTime(e.target.value)}/><small>Leave blank to record the current time.</small></label>}
      </div><div className="dialog-actions"><button className="outline" onClick={()=>setShowDocument(true)}><FileText size={16}/>View transfer form</button><div className="action-right">{canEditActive&&<button className="outline" onClick={()=>{setEditing(active);setSelected(null)}}>{active.status==='Draft'?'Edit draft':'Edit transfer'}</button>}{canCancelActive&&<button className="danger-action" onClick={()=>{setShowCancel(true);setCancelReason('')}}>Cancel transfer</button>}{user.role==='ADMIN'&&<button className="danger-action" disabled={saving} onClick={()=>void deleteTransfer(active)}><Trash2 size={16}/>Delete transfer</button>}{((user.role==='ADMIN'&&!['Completed','Arrived','Cancelled'].includes(active.status))||(user.role==='HEALTH_CENTRE'&&active.status==='Acknowledged')||(user.role==='DISTRICT_HOSPITAL'&&['Submitted','Departed'].includes(active.status)))&&<button className="primary" disabled={saving} onClick={()=>advance(active)}><Check size={16}/>Record {user.role==='HEALTH_CENTRE'?'Departed':user.role==='DISTRICT_HOSPITAL'&&active.status==='Departed'?'Arrived':statusList[statusList.indexOf(active.status)+1]}</button>}</div></div>
    </div></div>}
    {notice&&<div className="toast"><CheckCircle2 size={18}/>{notice}</div>}
  </div>
}

const pageDescriptions: Record<Exclude<Page,'Dashboard'|'Home'>,string> = {
  'Incoming referrals':'Review submitted referrals received by the hospital.',
  'Outgoing referrals':'Manage referrals and drafts from the referring facility.',
  Facilities:'Maintain facility information for transfer documents.',
  Users:'Manage accounts, roles and facility assignments.',
  'Audit logs':'Review and clear administrative record changes.',
  'User guide':'Follow the referral workflow from setup to completion.',
  Referrals:'Create, review and manage patient referral records.',
  'Transfer tracking':'Follow the progress of each patient transfer.',
  Patients:'Browse patient information associated with referrals.',
  Feedback:'Review feedback from the receiving hospital.',
  Reports:'Explore referral activity and export summaries.',
  Notifications:'Review referrals that need your attention.',
  Settings:'Manage workspace preferences and facility information.'
}
function Trend({counts,days}:{counts:number[];days:Date[]}) {
  const [hover,setHover] = useState<number|null>(null)
  const max = Math.max(4,...counts)
  const ceiling = Math.ceil(max/4)*4
  const points = counts.map((v,i)=>[44+i* (650-44)/Math.max(1,counts.length-1), 153-v/ceiling*124])
  const line = points.map(([x,y],i)=>i ? 'C '+(points[i-1][0]+x)/2+' '+points[i-1][1]+', '+(points[i-1][0]+x)/2+' '+y+', '+x+' '+y : 'M '+x+' '+y).join(' ')
  const step = Math.max(1,Math.ceil(days.length/7))
  return <div className="trend-plot"><svg viewBox="0 0 670 185" role="img" aria-label="Daily referral activity chart" preserveAspectRatio="none">
    <defs><linearGradient id="area" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#08b8d0" stopOpacity=".24"/><stop offset="100%" stopColor="#08b8d0" stopOpacity=".015"/></linearGradient></defs>
    {[0,1,2,3,4].map(i=><g key={i}><line x1="44" x2="650" y1={153-i*31} y2={153-i*31} stroke="#e4e9eb" strokeDasharray={i?'4 5':undefined}/><text x="27" y={158-i*31} textAnchor="end">{ceiling*i/4}</text></g>)}
    <path d={line+' L650 153 L44 153 Z'} fill="url(#area)"/><path d={line} stroke="#00a9c3" strokeWidth="3" fill="none" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke"/>
    {points.map(([x,y],i)=><g key={i} onMouseEnter={()=>setHover(i)} onMouseLeave={()=>setHover(null)}>
      <circle cx={x} cy={y} r="12" fill="transparent"/><circle cx={x} cy={y} r={hover===i?6:4} fill="white" stroke="#00a9c3" strokeWidth="2.5"/>
      {(i%step===0||i===days.length-1)&&<text x={x} y="179" textAnchor="middle">{days[i].toLocaleDateString('en-GB',{weekday:days.length<=7?'short':undefined,day:days.length>7?'numeric':undefined,month:days.length>7?'short':undefined})}</text>}
    </g>)}
    {hover!==null&&<g pointerEvents="none"><rect x={Math.min(620,Math.max(35,points[hover][0]-19))} y={Math.max(0,points[hover][1]-28)} width="38" height="20" rx="5" fill="#10262b"/><text x={Math.min(620,Math.max(35,points[hover][0]-19))+19} y={Math.max(0,points[hover][1]-28)+14} textAnchor="middle" style={{fill:'white'}}>{counts[hover]}</text></g>}
  </svg></div>
}
function Donut({values}:{values:number[]}) {
  const total = values.reduce((a,b)=>a+b,0)
  const colors = ['#00a9c3','#28bdd0','#65cddd','#9cdee7','#c8edf2','#b8c4c7']
  let cursor = 0
  const segments = values.map((v,i)=>{const start=cursor;cursor+=total?v/total*100:0;return colors[i]+' '+start+'% '+cursor+'%'})
  return <div className="donut-content"><div className="donut" style={{background:total?'conic-gradient('+segments.join(',')+')':'#e5f1f3'}}><div><strong>{total}</strong><small>Transfers</small></div></div>
    <div className="legend">{['Submitted','Acknowledged','Departed','Arrived','Completed','Cancelled'].map((s,i)=><div key={s}><i style={{background:colors[i]}}/><span>{s}</span><b>{values[i]}</b></div>)}</div></div>
}
const extraFields = [
  ['admission','Admission date and time','datetime-local'],['decision','Transfer decision time','datetime-local'],
  ['calling','Calling time','datetime-local'],['clinician','Doctor / receiving clinician','text'],['clinicianSpecialty','Clinician specialty','text'],['clinicianPhone','Receiving clinician phone','tel'],
  ['ambulanceCalled','Ambulance called','datetime-local'],['departure','Departure time','datetime-local'],
  ['ambulanceArrival','Ambulance arrival time','datetime-local'],['delay','Delay reason','text'],
  ['temperature','Temperature (°C)','number'],['spo2','SpO₂ (%)','number'],['rr','Respiratory rate','number'],['pulse','Pulse rate','number'],
  ['bp','Blood pressure','text'],['weight','Weight (kg)','number'],['height','Height (cm)','number'],['muac','MUAC (cm)','number'],
  ['arrival','Arrival time','datetime-local'],['observed','Observation time','datetime-local'],['labName','Laboratory test','text'],['labResult','Result','text'],['labUnit','Unit','text'],
  ['labTime','Laboratory time','datetime-local'],['labNotes','Laboratory notes','text'],
  ['insurance','Insurance (CBHI, RSSB, MMI, Other, None)','text'],['insuranceOther','Other insurance','text'],
  ['provider','Care provider','text'],['providerId','Professional identifier','text'],['specialty','Specialty','text'],
  ['consultation','Consultation type','text'],['consultTime','Consultation date and time','datetime-local'],['providerPhone','Provider phone','tel'],
  ['sector','Sector','text'],['cell','Cell','text'],['village','Village','text'],['caregiverPhone','Caregiver telephone','tel'],
  ['disabilityType','Disability description','text']
]
function patientFields(p:Patient):Record<string,string> {
  return {patientId:p.id,patientFacilityId:p.facilityId,name:p.name,emr:p.emr,sex:p.sex,dob:p.dob,district:p.district,phone:p.phone,caregiver:p.caregiver,
    caregiverPhone:p.caregiverPhone,sector:p.sector,cell:p.cell,village:p.village}
}
function ReferralForm({onClose,onSave,initial,facility,user,patient,patients}:{onClose:()=>void;onSave:(r:Referral)=>Promise<{ok:boolean;error?:string}>;initial:Referral|null;facility:FacilitySettings;user:User|null;patient:Patient|null;patients:Patient[]}) {
  const [step,setStep] = useState(0)
  const defaultSourceId=initial?.fromFacilityId||(user?.role==='HEALTH_CENTRE'?user.facilityId:facility.fromFacilityId)
  const defaultSource=facility.healthCentres?.find(item=>item.id===defaultSourceId)||{id:defaultSourceId,name:initial?.from||facility.from}
  const [form,setForm] = useState<Record<string,string>>({name:'',emr:'',sex:'',dob:'',district:'',phone:'',caregiver:'',type:'Non-emergency',service:'',sourceFacilityId:defaultSource.id,sourceFacilityName:defaultSource.name,receivingFacilityId:initial?.toFacilityId||facility.toFacilityId,receivingFacilityName:initial?.to||facility.to,transport:'Not applicable',reason:'',findings:'',presentation:'',diagnosis:'',notes:'',disability:'Not recorded',labs:'No results available',...(patient?patientFields(patient):{}),...initial?.details,...(initial?{name:initial.name,emr:initial.emr,sex:initial.sex,dob:initial.dob,district:initial.district,phone:initial.phone,caregiver:initial.caregiver,type:initial.type,service:initial.service,sourceFacilityId:initial.fromFacilityId,sourceFacilityName:initial.from,receivingFacilityId:initial.toFacilityId,receivingFacilityName:initial.to,transport:initial.transport,reason:initial.reason,findings:initial.findings,presentation:initial.presentation,diagnosis:initial.diagnosis,notes:initial.notes}:{})})
  const [error,setError] = useState('')
  const [saving,setSaving] = useState(false)
  const [treatments,setTreatments] = useState<Record<string,string>[]>(()=>{ const entries:Record<string,string>[] = []; for (const [k,v] of Object.entries(initial?.details || {})) { const m=k.match(/^Treatment (\d+) (.+)$/); if(m){const i=Number(m[1])-1; entries[i] = {...entries[i],[m[2]]:v}}} return entries.filter(Boolean) })
  const assignedSource=user?.role==='HEALTH_CENTRE'?facility.healthCentres?.find(item=>item.id===user.facilityId)||{id:user.facilityId,name:facility.from}:undefined
  const configuredSources=user?.role==='ADMIN'?(facility.healthCentres?.length?facility.healthCentres:[{id:facility.fromFacilityId,name:facility.from}]):assignedSource?[assignedSource]:[{id:defaultSource.id,name:defaultSource.name}]
  const sources=initial&&form.sourceFacilityId&&!configuredSources.some(item=>item.id===form.sourceFacilityId)?[...configuredSources,{id:form.sourceFacilityId,name:form.sourceFacilityName||initial.from}]:configuredSources
  const configuredDestinations=facility.receivingFacilities?.length?facility.receivingFacilities:(facility.to&&facility.toFacilityId?[{id:facility.toFacilityId,name:facility.to}]:[])
  const destinations=initial&&form.receivingFacilityId&&!configuredDestinations.some(option=>option.id===form.receivingFacilityId)?[...configuredDestinations,{id:form.receivingFacilityId,name:form.receivingFacilityName||initial.to}]:configuredDestinations
  const put = (k:string,v:string)=>setForm(f=>({...f,[k]:v}))
  const input = (k:string,label:string,type='text',required=false)=><label className="field" key={k}><span>{label}{required?' *':''}</span><input type={type} value={form[k]||''} onChange={e=>put(k,e.target.value)} min={type==='number'?'0':undefined} step={type==='number'?'any':undefined} max={k==='dob'?new Date().toISOString().slice(0,10):undefined}/></label>
  const select = (k:string,label:string,opts:string[])=><label className="field" key={k}><span>{label}</span><select value={form[k]||''} onChange={e=>put(k,e.target.value)}>{opts.map(o=><option key={o} value={o}>{o}</option>)}</select></label>
  const area = (k:string,label:string)=><label className="field full" key={k}><span>{label}</span><textarea value={form[k]||''} onChange={e=>put(k,e.target.value)}/></label>
  const valid = () => {
    if (!form.name.trim()||!form.sex||!form.district.trim()) {setStep(0);setError('Enter the patient name, sex and district.');return false}
    if (form.dob && new Date(form.dob)>new Date()) {setStep(0);setError('Date of birth cannot be in the future.');return false}
    if(!form.sourceFacilityId||!form.sourceFacilityName.trim()){setStep(1);setError('Select a referring facility.');return false}
    if(!form.receivingFacilityId||!form.receivingFacilityName.trim()){setStep(1);setError('Select a receiving facility.');return false}
    if(!form.service.trim()){setStep(1);setError('Enter the receiving service.');return false}
    if (!form.reason.trim()) {setStep(1);setError('Enter a reason for transfer.');return false}
    return true
  }
  const save = async (draft:boolean) => {
    if ((!draft||initial)&&!valid()) return
    if (draft&&!initial&&!form.name.trim()) {setStep(0);setError('Enter a patient name to save a draft.');return}
    const now = new Date().toISOString()
    const id = initial?.id || 'REF-'+crypto.randomUUID()
    const nextStatus=initial?(initial.status==='Acknowledged'?'Submitted':initial.status==='Draft'?(draft?'Draft':'Submitted'):initial.status):draft?'Draft':'Submitted'
    const eventLabel=initial?(initial.status==='Acknowledged'?'Referral amended and resubmitted':nextStatus==='Draft'?'Draft updated':'Referral updated'):draft?'Draft saved':'Submitted'
    setSaving(true)
    const result = await onSave({id,name:form.name,emr:form.emr,sex:form.sex,dob:form.dob,district:form.district,from:form.sourceFacilityName,to:form.receivingFacilityName,fromFacilityId:form.sourceFacilityId,toFacilityId:form.receivingFacilityId,service:form.service,type:form.type as Referral['type'],status:nextStatus,created:initial?.created || now,
      reason:form.reason,findings:form.findings,presentation:form.presentation,diagnosis:form.diagnosis,transport:form.transport,phone:form.phone,caregiver:form.caregiver,notes:form.notes,
      details:{province:initial?.details?.province||facility.province,facilityDistrict:initial?.details?.facilityDistrict||facility.district,fromFacilityId:form.sourceFacilityId,toFacilityId:form.receivingFacilityId,unit:initial?.details?.unit||facility.unit,...Object.fromEntries(Object.entries(form).filter(([k])=>!k.startsWith('Treatment '))),...Object.fromEntries(treatments.flatMap((tr,i)=>Object.entries(tr).map(([k,v])=>['Treatment '+(i+1)+' '+k,v])))},events:[...(initial?.events || [{label:'Created',time:now}]),{label:eventLabel,time:now}]})
    setSaving(false);if (!result.ok) setError(result.error||'The referral could not be saved. Please try again.')
  }
  const fields = (keys:string[])=>extraFields.filter(([k])=>keys.includes(k)).map(([k,l,ty])=>input(k,l,ty))
  const titles = ['Patient','Transfer','Clinical','Measurements','Additional']
  return <div className="overlay" onMouseDown={onClose}><div className="dialog form-dialog" onMouseDown={e=>e.stopPropagation()}>
    <div className="dialog-head"><div><div className="eyebrow"><span/> Digital transfer form</div><h2>{initial ? (initial.status==='Draft'?'Edit draft':'Edit transfer') : 'New referral'}</h2></div><button className="icon-btn" onClick={onClose} aria-label="Close form"><X size={20}/></button></div>
    <div className="steps">{titles.map((s,i)=><button key={s} className={step===i?'current':''} onClick={()=>{setStep(i);setError('')}}><b>{i+1}</b>{s}</button>)}</div>
    <div className="dialog-body">
      {error&&<div className="error">{error}</div>}
      {step===0&&<><h3>Patient information</h3>
        {!initial&&patients.length>0&&<label className="field patient-picker"><span>Choose a registered patient</span><select value={form.patientId||''} onChange={e=>{const p=patients.find(x=>x.id===e.target.value);if(p) setForm(f=>({...f,...patientFields(p)}));else setForm(f=>({...f,patientId:''}))}}><option value="">Enter patient details manually</option>{patients.map(p=><option key={p.id} value={p.id}>{p.name}{p.emr?' · '+p.emr:''}</option>)}</select></label>}<p className="muted">Enter the patient’s available identification details.</p><div className="form-grid">{input('name','Patient full name','text',true)}{input('emr','EMR ID (UPID)')}{input('dob','Date of birth','date')}{form.dob?<div className="field"><span>Calculated age</span><strong>{age(form.dob)} years</strong></div>:input('ageYears','Age in years if date of birth is unknown','number')}{select('sex','Sex *',['','Female','Male','Other'])}{input('phone','Telephone','tel')}{input('district','District','text',true)}{input('caregiver','Caregiver name')}{fields(['caregiverPhone','sector','cell','village'])}</div></>}
      {step===1&&<><h3>Transfer information</h3><div className="form-grid"><label className="field"><span>Referring facility *</span><select required disabled={user?.role==='HEALTH_CENTRE'} value={form.sourceFacilityId||''} onChange={e=>{const chosen=sources.find(item=>item.id===e.target.value);setForm(f=>({...f,sourceFacilityId:e.target.value,sourceFacilityName:chosen?.name||''}))}}><option value="">Select a referring facility</option>{sources.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label className="field"><span>Receiving facility *</span><select required value={form.receivingFacilityId||''} onChange={e=>{const chosen=destinations.find(item=>item.id===e.target.value);setForm(f=>({...f,receivingFacilityId:e.target.value,receivingFacilityName:chosen?.name||''}))}}><option value="">Select a receiving facility</option>{destinations.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>{select('type','Transfer type',['Emergency','Non-emergency','Follow-up'])}{input('service','Receiving service','text',true)}{select('transport','Transportation',['Ambulance','Private vehicle','Other','Not applicable'])}{form.transport==='Other'&&input('transportOther','Other transportation')}{fields(['admission','decision','calling','clinician','clinicianSpecialty','clinicianPhone','ambulanceCalled','departure','ambulanceArrival','delay'])}{area('reason','Reason for transfer *')}</div>{form.type==='Emergency'&&<div className="warning">Emergency transfers require immediate telephone communication and ambulance activation as appropriate.</div>}</>}
      {step===2&&<><h3>Clinical information</h3><div className="form-grid">{area('findings','Significant findings')}{area('presentation','Clinical presentation')}{area('diagnosis','Documented diagnosis')}{select('disability','Disability status',['Not recorded','Yes','No'])}{form.disability==='Yes'&&fields(['disabilityType'])}</div><div className="section-head"><h3>Procedures and treatments</h3><button className="outline" onClick={()=>setTreatments([...treatments,{}])}><Plus size={16}/>Add entry</button></div>
        {treatments.map((tr,i)=><div className="form-grid treatment" key={i}>{['Type','Description','Medication','Dosage','Time','Notes'].map(k=><label className="field" key={k}><span>{k}</span>{k==='Type'?<select value={tr[k]||'Procedure'} onChange={e=>setTreatments(treatments.map((v,j)=>j===i?{...v,[k]:e.target.value}:v))}>{['Procedure','Treatment','Prescription'].map(v=><option key={v}>{v}</option>)}</select>:<input value={tr[k]||''} onChange={e=>setTreatments(treatments.map((v,j)=>j===i?{...v,[k]:e.target.value}:v))}/>}</label>)}<button className="outline" onClick={()=>setTreatments(treatments.filter((_,j)=>j!==i))}>Remove entry</button></div>)}</>}
      {step===3&&<><h3>Vital signs</h3><p className="muted">Leave unavailable measurements blank.</p><div className="form-grid">{fields(['temperature','spo2','rr','pulse','bp','weight','height','muac','observed'])}</div><h3>Laboratory information</h3><div className="form-grid">{select('labs','Laboratory results',['No results available','Results available'])}{form.labs==='Results available'&&fields(['labName','labResult','labUnit','labTime','labNotes'])}</div></>}
      {step===4&&<><h3>Additional information</h3><div className="form-grid">{select('insurance','Health insurance',['','CBHI (Mutuelle)','RSSB','MMI','Other','None'])}{form.insurance==='Other'&&fields(['insuranceOther'])}{fields(['provider','providerId','specialty','consultation','consultTime','providerPhone'])}{area('notes','Other notes')}</div></>}
    </div>
    <div className="dialog-actions">{(!initial||initial.status==='Draft')&&<button className="outline" disabled={saving} onClick={()=>save(true)}>{initial?'Save draft changes':'Save draft'}</button>}<div className="action-right">{step>0&&<button className="outline" onClick={()=>setStep(step-1)}><ChevronLeft size={15}/>Back</button>}{step<4?<button className="primary" onClick={()=>{setStep(step+1);setError('')}}>Next <ChevronRight size={15}/></button>:<button className="primary" disabled={saving} onClick={()=>save(false)}><Check size={16}/>{initial?.status==='Acknowledged'?'Save & resubmit':initial?'Save changes':'Submit referral'}</button>}</div></div>
  </div></div>
}
const translations:Record<string,string> = {
  Dashboard:'Incamake',Referrals:'Kohereza abarwayi','Transfer tracking':'Gukurikirana iyoherezwa',Patients:'Abarwayi',Feedback:'Ibitekerezo',Reports:'Raporo',Notifications:'Amakuru',Settings:'Igenamiterere',
  'Clinical workspace':'Aho gukorera','Referral overview':'Incamake y’iyoherezwa','Monitor patient referrals and transfer activity across your facilities.':'Kurikirana iyoherezwa ry’abarwayi hagati y’ibigo.',
  'New referral':'Ohereza umurwayi','Total referrals':'Aboherejwe bose','Awaiting acknowledgement':'Bategereje kwemezwa','In transfer':'Mu nzira','Arrived / completed':'Abageze / barangije',
  'Referral activity':'Ibikorwa byo kohereza','Transfer status':'Imiterere y’iyoherezwa','Recent referrals':'Abaherutse koherezwa','Reference':'Nimero','Patient':'Umurwayi','Transfer type':'Ubwoko','Status':'Imiterere','Date':'Itariki',
  Emergency:'Byihutirwa','Non-emergency':'Bitihutirwa','Follow-up':'Gukurikirana'
}
createRoot(document.getElementById('root')!).render(<App/>)






function FacilityEditor({value,onSave,onCreate,onUpdate,onDelete,onRepair}:{value:FacilitySettings;onSave:(s:FacilitySettings)=>Promise<boolean>;onCreate:(type:'HEALTH_CENTRE'|'DISTRICT_HOSPITAL',name:string)=>Promise<boolean>;onUpdate:(type:'HEALTH_CENTRE'|'DISTRICT_HOSPITAL',id:string,name:string)=>Promise<boolean>;onDelete:(type:'HEALTH_CENTRE'|'DISTRICT_HOSPITAL',id:string)=>Promise<boolean>;onRepair:()=>Promise<boolean>}) {
  const healthCentres=value.healthCentres?.length?value.healthCentres:value.from&&value.fromFacilityId?[{id:value.fromFacilityId,name:value.from}]:[]
  const hospitals=value.receivingFacilities?.length?value.receivingFacilities:value.to&&value.toFacilityId?[{id:value.toFacilityId,name:value.to}]:[]
  const [form,setForm]=useState({...value,healthCentres,receivingFacilities:hospitals})
  const [query,setQuery]=useState(''),[busy,setBusy]=useState(false)
  const [dialog,setDialog]=useState<{mode:'create'|'edit';type:'HEALTH_CENTRE'|'DISTRICT_HOSPITAL';facility?:RegisteredFacility}|null>(null)
  const [facilityName,setFacilityName]=useState('')
  const fields:[keyof FacilitySettings,string][]=[['province','Province'],['district','Facility district'],['unit','Referring unit']]
  const filtered=(items:RegisteredFacility[])=>items.filter(item=>`${item.name} ${item.id}`.toLowerCase().includes(query.toLowerCase()))
  const openCreate=(type:'HEALTH_CENTRE'|'DISTRICT_HOSPITAL')=>{setFacilityName('');setDialog({mode:'create',type})}
  const openEdit=(type:'HEALTH_CENTRE'|'DISTRICT_HOSPITAL',facility:RegisteredFacility)=>{setFacilityName(facility.name);setDialog({mode:'edit',type,facility})}
  const submitFacility=async(e:React.FormEvent)=>{e.preventDefault();if(!dialog||!facilityName.trim())return;setBusy(true);const ok=dialog.mode==='create'?await onCreate(dialog.type,facilityName.trim()):await onUpdate(dialog.type,dialog.facility!.id,facilityName.trim());setBusy(false);if(ok)setDialog(null)}
  const remove=async(type:'HEALTH_CENTRE'|'DISTRICT_HOSPITAL',item:RegisteredFacility)=>{if(!window.confirm(`Delete ${item.name} (${item.id})? Facilities with user accounts or transfer history cannot be deleted.`))return;setBusy(true);await onDelete(type,item.id);setBusy(false)}
  const card=(type:'HEALTH_CENTRE'|'DISTRICT_HOSPITAL',item:RegisteredFacility)=>{const Icon=type==='HEALTH_CENTRE'?FacilityIcon:Hospital;const isDefault=type==='HEALTH_CENTRE'?form.fromFacilityId===item.id:form.toFacilityId===item.id;return <article className="facility-record" key={item.id}><span className="facility-record-icon"><Icon size={20}/></span><div className="facility-record-main"><div className="facility-record-title"><strong>{item.name}</strong>{isDefault&&<span className="facility-default">Default</span>}</div><code>{item.id}</code><small>{type==='HEALTH_CENTRE'?'Referring facility':'Receiving hospital'}</small></div><div className="facility-record-actions"><button className="outline" disabled={busy} onClick={()=>openEdit(type,item)}><Pencil size={15}/>Edit</button><button className="danger-action" disabled={busy} onClick={()=>void remove(type,item)}><Trash2 size={15}/>Delete</button></div></article>}
  return <div className="facility-editor">
    <div className="facility-overview"><div><span className="facility-overview-icon"><Building2 size={21}/></span><div><h3>Facility network</h3><p>Manage registered locations and transfer routing from one directory.</p></div></div><button className="outline" type="button" disabled={busy} onClick={()=>void onRepair()}><RefreshCw size={15}/>Update legacy IDs</button></div>
    <div className="facility-metrics"><div><strong>{healthCentres.length}</strong><span>Referring facilities</span></div><div><strong>{hospitals.length}</strong><span>Receiving facilities</span></div><div><strong>{healthCentres.length+hospitals.length}</strong><span>Total facilities</span></div></div>
    <div className="facility-defaults"><div className="section-head"><div><h3>Transfer document defaults</h3><p>Defaults are used on forms unless an administrator chooses another facility.</p></div></div><div className="form-grid"><label className="field"><span>Default referring facility</span><select value={form.fromFacilityId} onChange={e=>{const item=healthCentres.find(row=>row.id===e.target.value);setForm(f=>({...f,fromFacilityId:e.target.value,from:item?.name||''}))}}>{healthCentres.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label className="field"><span>Default receiving hospital</span><select value={form.toFacilityId} onChange={e=>{const item=hospitals.find(row=>row.id===e.target.value);setForm(f=>({...f,toFacilityId:e.target.value,to:item?.name||''}))}}>{hospitals.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>{fields.map(([key,label])=><label className="field" key={key}><span>{label}</span><input maxLength={255} value={form[key] as string} onChange={e=>setForm(f=>({...f,[key]:e.target.value}))}/></label>)}</div><button className="primary" disabled={busy||!form.fromFacilityId||!form.toFacilityId} onClick={async()=>{setBusy(true);await onSave(form);setBusy(false)}}>Save document defaults</button></div>
    <div className="facility-directory-toolbar"><div><h3>Registered facilities</h3><p>Facility IDs connect user accounts, transfer forms and receiving queues.</p></div><label className="search"><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search name or facility ID"/></label></div>
    <section className="facility-list-section"><div className="facility-list-heading"><div><span className="facility-overview-icon"><FacilityIcon size={20}/></span><div><h3>Health centres</h3><p>Facilities where patient transfers begin</p></div><b>{healthCentres.length}</b></div><button className="primary" onClick={()=>openCreate('HEALTH_CENTRE')}><Plus size={16}/>Add health centre</button></div><div className="facility-record-grid">{filtered(healthCentres).map(item=>card('HEALTH_CENTRE',item))}{!filtered(healthCentres).length&&<p className="empty">No health centres match this search.</p>}</div></section>
    <section className="facility-list-section"><div className="facility-list-heading"><div><span className="facility-overview-icon"><Hospital size={20}/></span><div><h3>Receiving hospitals</h3><p>Facilities that receive incoming transfers</p></div><b>{hospitals.length}</b></div><button className="primary" onClick={()=>openCreate('DISTRICT_HOSPITAL')}><Plus size={16}/>Add hospital</button></div><div className="facility-record-grid">{filtered(hospitals).map(item=>card('DISTRICT_HOSPITAL',item))}{!filtered(hospitals).length&&<p className="empty">No hospitals match this search.</p>}</div></section>
    {dialog&&<div className="overlay" onMouseDown={()=>setDialog(null)}><form className="dialog" role="dialog" aria-modal="true" aria-label="Facility details" onSubmit={submitFacility} onMouseDown={e=>e.stopPropagation()}><div className="dialog-head"><div><div className="eyebrow"><span/> Facility directory</div><h2>{dialog.mode==='create'?'Add':'Edit'} {dialog.type==='HEALTH_CENTRE'?'health centre':'receiving hospital'}</h2></div><button className="icon-btn" type="button" onClick={()=>setDialog(null)} aria-label="Close">×</button></div><div className="dialog-body"><label className="field"><span>Facility name</span><input required autoFocus maxLength={255} value={facilityName} onChange={e=>setFacilityName(e.target.value)}/></label>{dialog.facility&&<label className="field facility-id-field"><span>Generated facility ID</span><input readOnly value={dialog.facility.id}/></label>}<p className="muted">{dialog.mode==='create'?'A unique ID will be generated automatically.':'The generated ID stays the same, keeping accounts and transfer history linked.'}</p></div><div className="dialog-actions"><button className="outline" type="button" onClick={()=>setDialog(null)}>Cancel</button><button className="primary" disabled={busy||!facilityName.trim()}>{dialog.mode==='create'?<><Plus size={15}/>Create facility</>:<><Check size={15}/>Save changes</>}</button></div></form></div>}
  </div>
}
