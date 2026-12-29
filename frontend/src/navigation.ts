export const pages = ['Home','Dashboard','Referrals','Incoming referrals','Outgoing referrals','Transfer tracking','Patients','Feedback','Reports','Notifications','Facilities','Users','Audit logs','Settings','User guide'] as const
export type Page = typeof pages[number]
export const pageSlug = (page:Page) => page.toLowerCase().replaceAll(' ','-')
export function pageFromHash():Page {
  const slug = window.location.hash.replace(/^#\/?/,'')
  return pages.find(p=>pageSlug(p)===slug) || 'Home'
}
