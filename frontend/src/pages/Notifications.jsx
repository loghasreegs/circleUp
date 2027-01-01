import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, IndianRupee, Mail, MessageCircle, Phone, Plane } from 'lucide-react'
import { api } from '../api.js'
import { askForPopups, popupState } from '../alerts.js'
import { useLive } from '../live.jsx'
import { Empty, ErrorNote, PageHead, useAction, useLoad, when } from '../ui.jsx'

const ICONS = { MESSAGE: MessageCircle, INVITATION: Mail, CALL: Phone, PAYMENT: IndianRupee, TRIP: Plane }

export default function Notifications() {
  const navigate = useNavigate()
  const { unseen, refreshUnseen } = useLive()
  const { data, error, reload } = useLoad('/notifications')
  useEffect(() => { reload() }, [unseen])
  const [popups, setPopups] = useState(popupState())
  const open = async (n) => { if (!n.seen) await api.post(`/notifications/${n.id}/read`).catch(() => {}); refreshUnseen(); navigate(n.link) }
  const all = useAction(async () => { await api.post('/notifications/read-all'); refreshUnseen(); reload() })
  return (
    <div className="page narrow">
      <PageHead title="Notifications">{data?.some((n) => !n.seen) && <button className="btn quiet" disabled={all.busy} onClick={all.run}>Mark all as read</button>}</PageHead>
      {popups === 'default' && <section className="tile ask"><p>Get a pop-up for new messages and calls while CircleUp is open in another tab.</p><button className="btn" onClick={async () => setPopups(await askForPopups())}>Turn on pop-ups</button></section>}
      {popups === 'denied' && <p className="muted ask">Pop-ups are blocked. Allow notifications for this site in your browser settings to get them.</p>}
      <ErrorNote>{error || all.error}</ErrorNote>
      {data?.length === 0 && <Empty title="Nothing new"><p>Missed messages, calls, invitations and payments show up here.</p></Empty>}
      <ul className="rows">{data?.map((n) => { const Icon = ICONS[n.type] || Bell; return <li key={n.id}><button className={n.seen ? '' : 'new'} onClick={() => open(n)}><Icon size={20} aria-hidden="true" /><div><b>{n.title}</b>{n.body && <p>{n.body}</p>}</div><time>{when(n.createdAt)}</time></button></li> })}</ul>
    </div>
  )
}
