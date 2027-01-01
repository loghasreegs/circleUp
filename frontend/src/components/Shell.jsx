import { NavLink } from 'react-router-dom'
import { Bell, BookOpen, Briefcase, House, IndianRupee, Mail, MessageCircle, Phone, Plane, Users } from 'lucide-react'
import { useLive } from '../live.jsx'
import { Avatar } from '../ui.jsx'

export const Logo = () => <span className="logo"><svg viewBox="0 0 30 20" width="30" height="20" aria-hidden="true"><circle cx="10.5" cy="10" r="8" /><circle cx="19.5" cy="10" r="8" /></svg>CircleUp</span>

export default function Shell({ children }) {
  const { me, conversations, unseen, connected, error, refresh } = useLive()
  const unread = (conversations || []).reduce((n, c) => n + c.unread, 0)
  const links = [
    ['/', House, 'Home'], ['/chat', MessageCircle, 'Chats', unread], ['/groups', Users, 'Groups'], ['/study', BookOpen, 'Study'],
    ['/business', Briefcase, 'Business'], ['/calls', Phone, 'Calls'], ['/trips', Plane, 'Trips'], ['/payments', IndianRupee, 'Payments'],
    ['/invitations', Mail, 'Invitations'], ['/notifications', Bell, 'Notifications', unseen],
  ]
  return (
    <div className="shell">
      <nav className="side" aria-label="Main">
        <Logo />
        <div className="links">
          {links.map(([to, Icon, label, count]) => (
            <NavLink key={to} to={to} end={to === '/'}><Icon size={20} aria-hidden="true" /><span>{label}</span>
              {count > 0 && <b className="count" aria-label={`${count} new`}>{count > 99 ? '99+' : count}</b>}</NavLink>
          ))}
        </div>
        <NavLink to="/profile" className="me"><Avatar name={me.name} id={me.id} size={34} /><span>{me.name}</span></NavLink>
      </nav>
      <main>
        {error && <p className="banner" role="status">{error} <button className="link" onClick={refresh}>Try again</button></p>}
        {!connected && !error && conversations && <p className="banner" role="status">Reconnecting. New messages may be delayed.</p>}
        {children}
      </main>
    </div>
  )
}
