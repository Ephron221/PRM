import React, { useEffect, useState } from 'react'
import { RefreshCw, Trash2 } from 'lucide-react'
import { apiUrl } from './api'

type Log={id:string;actor_id:string;actor_name:string;action:string;entity_type:string;entity_id:string;details:{reason?:string};created_at:string}
export function AuditLogs({onError,onNotice}:{onError:(s:string)=>void;onNotice:(s:string)=>void}){
  const [logs,setLogs]=useState<Log[]>([]),[busy,setBusy]=useState(false)
  async function reload(){const response=await fetch(apiUrl('audit-logs'),{credentials:'include'});const data=await response.json();if(!response.ok)throw new Error(data.error||'Audit logs could not be loaded');setLogs(Array.isArray(data)?data:[])}
  useEffect(()=>{reload().catch(e=>onError(e.message))},[])
  async function clear(){
    if(!window.confirm('Clear all audit logs? A single log entry will record that the history was cleared.'))return
    const reason=window.prompt('Enter a reason for clearing the logs (at least 5 characters):')?.trim()||''
    if(reason.length<5)return
    setBusy(true)
    try{const response=await fetch(apiUrl('audit-logs'),{credentials:'include',method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({reason})});const data=await response.json();if(!response.ok)throw new Error(data.error||'Audit logs could not be cleared');await reload();onNotice('Audit logs cleared')}
    catch(e){onError(e instanceof Error?e.message:'Audit logs could not be cleared')}finally{setBusy(false)}
  }
  return <section className="card list-card"><div className="toolbar"><div><h2>Administrative activity</h2><p>Record of account and data deletions performed by administrators.</p></div><div className="patient-actions"><button className="outline" disabled={busy} onClick={()=>void reload().catch(e=>onError(e.message))}><RefreshCw size={16}/>Refresh</button><button className="danger-action" disabled={busy||!logs.length} onClick={()=>void clear()}><Trash2 size={16}/>Clear logs</button></div></div>
    <div className="table-scroll"><table><thead><tr><th>When</th><th>Administrator</th><th>Action</th><th>Record</th><th>Reason</th></tr></thead><tbody>{logs.map(log=><tr key={log.id}><td>{new Date(log.created_at).toLocaleString()}</td><td>{log.actor_name}</td><td>{log.action} {log.entity_type}</td><td>{log.entity_id}</td><td>{log.details?.reason||'—'}</td></tr>)}{!logs.length&&<tr><td colSpan={5} className="empty">No administrative actions have been logged.</td></tr>}</tbody></table></div>
    <p className="muted padded">The latest 500 entries are shown. Clearing history leaves a new entry with the administrator and reason.</p>
  </section>
}
