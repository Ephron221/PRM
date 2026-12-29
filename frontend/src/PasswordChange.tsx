import React, { useState } from 'react'
import { apiUrl } from './api'
import { KeyRound } from 'lucide-react'
export function PasswordChange({onNotice,onError}:{onNotice:(s:string)=>void;onError:(s:string)=>void}) {
  const [currentPassword,setCurrent]=useState(''),[newPassword,setNext]=useState(''),[confirm,setConfirm]=useState(''),[busy,setBusy]=useState(false)
  async function submit(e:React.FormEvent){
    e.preventDefault();onError('')
    if(!validPassword(newPassword)){onError('Use 8+ characters with uppercase, lowercase, a number and a special character.');return}
    if(newPassword!==confirm){onError('The new password entries do not match.');return}
    setBusy(true)
    try{const r=await fetch(apiUrl('auth/password'),{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({currentPassword,newPassword})});const data=await r.json();if(!r.ok)throw new Error(data.error);setCurrent('');setNext('');setConfirm('');onNotice('Password updated')}
    catch(e){onError(e instanceof Error?e.message:'Password could not be updated.')}finally{setBusy(false)}
  }
  return <section className="card padded password-card"><div className="section-head"><div><h2>Change password</h2><p>Use 8+ characters with uppercase, lowercase, a number and a special character.</p></div><KeyRound size={19}/></div>
    <form className="password-change-form" onSubmit={submit}><label className="field"><span>Current password</span><input type="password" autoComplete="current-password" required value={currentPassword} onChange={e=>setCurrent(e.target.value)}/></label><label className="field"><span>New password</span><input type="password" autoComplete="new-password" minLength={8} required value={newPassword} onChange={e=>setNext(e.target.value)}/></label><label className="field"><span>Confirm new password</span><input type="password" autoComplete="new-password" minLength={8} required value={confirm} onChange={e=>setConfirm(e.target.value)}/></label><button className="primary" disabled={busy}>Update password</button></form>
  </section>
}

function validPassword(value:string) {
  return value.length>=8 && value.length<=512 && /[A-Z]/.test(value) && /[a-z]/.test(value) && /[0-9]/.test(value) && /[^A-Za-z0-9]/.test(value)
}
