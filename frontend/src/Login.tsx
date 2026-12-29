import React, { useState } from 'react'
import { apiUrl } from './api'
import { Eye, EyeOff, HeartPulse, LockKeyhole } from 'lucide-react'

export type User = { id:string; username:string; fullName:string; role:'ADMIN'|'HEALTH_CENTRE'|'DISTRICT_HOSPITAL'; facilityId:string }
export function Login({onLogin}:{onLogin:(user:User)=>void}) {
  const [username,setUsername]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[show,setShow]=useState(false),[error,setError]=useState('')
  async function submit(e:React.FormEvent) {
    e.preventDefault();setError('');setBusy(true)
    try {
      const response=await fetch(apiUrl('auth/login'),{method:'POST',headers:{'Content-Type':'application/json'},credentials:'include',body:JSON.stringify({username,password})})
      const data=await response.json().catch(()=>({}))
      if(!response.ok)throw new Error(typeof data.error==='string'?data.error:`Sign-in service failed (HTTP ${response.status}).`)
      onLogin(data.user)
    } catch(err) {setError(err instanceof Error?err.message:'The sign-in service is unavailable.')}
    finally {setBusy(false)}
  }
  return <main className="login-page"><section className="login-card">
    <div className="login-brand"><span className="login-logo"><HeartPulse size={26}/></span><span><strong>Referral<span>Hub</span></strong><small>Patient transfer system</small></span></div>
    <div className="login-welcome"><div className="eyebrow"><span/> Secure workspace</div><h1>Welcome back</h1><p>Sign in with your facility account to continue.</p></div>
    {error&&<div className="error" role="alert">{error}</div>}
    <form onSubmit={submit}><label className="field"><span>Username</span><input autoComplete="username" required maxLength={100} value={username} onChange={e=>setUsername(e.target.value)} placeholder="Enter your username"/></label>
      <label className="field"><span>Password</span><span className="password-field"><input type={show?'text':'password'} autoComplete="current-password" required maxLength={512} value={password} onChange={e=>setPassword(e.target.value)} placeholder="Enter your password"/><button type="button" aria-label={show?'Hide password':'Show password'} onClick={()=>setShow(!show)}>{show?<EyeOff size={18}/>:<Eye size={18}/>}</button></span></label>
      <button className="primary login-submit" disabled={busy}>{busy?'Signing in…':<><LockKeyhole size={17}/>Sign in</>}</button>
    </form><div className="login-foot">Access is managed by your system administrator.</div>
  </section><aside className="login-aside"><div className="eyebrow"><span/> Connected care</div><h2>Clear referrals.<br/>Connected facilities.</h2><p>Coordinate patient transfers from referral through arrival and receiving hospital feedback.</p><div className="login-route"><span>Health centre</span><i/><HeartPulse size={20}/><i/><span>District hospital</span></div></aside></main>
}
