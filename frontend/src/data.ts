export type Status = 'Submitted' | 'Acknowledged' | 'Departed' | 'Arrived' | 'Completed' | 'Cancelled' | 'Draft'
export type Referral = {
  id: string; name: string; fromFacilityId:string; toFacilityId:string; emr: string; sex: string; dob: string; district: string;
  from: string; to: string; service: string; type: 'Emergency' | 'Non-emergency' | 'Follow-up';
  status: Status; created: string; reason: string; findings: string; presentation: string;
  diagnosis: string; transport: string; phone: string; caregiver: string; notes: string;
  events: { label: string; time: string; reason?:string }[]; feedback?: string; cancellationReason?:string; details?: Record<string,string>;
}
export const facilities = ['', '']
export const statusList: Status[] = ['Submitted','Acknowledged','Departed','Arrived','Completed','Cancelled']
export const services = ['Emergency care','Internal medicine','Pediatrics','Maternity','Surgery','Outpatient']
export function age(dob: string) {
  if (!dob) return ''
  const d = new Date(dob + 'T12:00:00'), n = new Date()
  return String(n.getFullYear()-d.getFullYear() - (n.getMonth()<d.getMonth() || (n.getMonth()===d.getMonth() && n.getDate()<d.getDate()) ? 1 : 0))
}
export const formatDate = (s: string) => new Date(s).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})
export const formatTime = (s: string) => new Date(s).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})
export function exportCsv(rows: Referral[]) {
  const quote = (s: string) => '"' + s.replaceAll('"','""') + '"'
  const csv = [['Reference','Patient','Type','Status','Service','Created'], ...rows.map(r=>[r.id,r.name,r.type,r.status,r.service,formatDate(r.created)])].map(row=>row.map(quote).join(',')).join('\n')
  const url = URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}))
  const a = document.createElement('a'); a.href=url; a.download='referral-report.csv'; a.click(); URL.revokeObjectURL(url)
}



export type Patient = {
  id:string; name:string; emr:string; sex:string; dob:string; district:string; phone:string; caregiver:string;
  caregiverPhone:string; sector:string; cell:string; village:string; facilityId:string; sourceReferralId?:string
}
