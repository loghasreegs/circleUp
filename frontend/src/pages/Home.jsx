import { Link } from 'react-router-dom'
import { useLive } from '../live.jsx'
import { Avatar, Empty, PageHead, day, isoDay, money, useLoad, when } from '../ui.jsx'

export default function Home() {
  const { me, conversations, titleOf, other } = useLive()
  const trips = useLoad('/trips')
  const payments = useLoad('/payments')
  const today = isoDay(new Date())
  const next = trips.data?.find((t) => t.endDate >= today)
  const owed = payments.data?.filter((p) => p.payerId === me.id && p.status === 'PENDING')
  return (
    <div className="page">
      <PageHead title={`Hello, ${me.name.split(' ')[0]}`}><Link className="btn quiet" to="/invitations?send=1">Invite people</Link><Link className="btn" to="/chat?new=1">New chat</Link></PageHead>
      <div className="home">
        <section><h2>Recent chats</h2>
          {conversations?.length === 0 && <Empty title="No chats yet"><p>Find someone by username, or start a <Link to="/groups">group</Link>.</p></Empty>}
          <ul className="rows">{conversations?.slice(0, 7).map((c) => <li key={c.id}><Link to={`/chat/${c.id}`}>
            <Avatar name={titleOf(c)} id={c.type === 'DIRECT' ? other(c)?.userId : c.id} kind={c.type !== 'DIRECT' ? 'group' : ''} />
            <div><b>{titleOf(c)}</b><p>{c.lastMessage?.body || 'No messages yet'}</p></div>
            {c.unread > 0 ? <b className="count">{c.unread}</b> : <time>{c.lastMessage && when(c.lastMessage.createdAt)}</time>}</Link></li>)}</ul>
        </section>
        <div>
          <section className="tile trip-tile"><h2>Next trip</h2>
            {next ? <Link to={`/trips/${next.id}`}><strong>{next.destination}</strong><p>{next.title}</p><p>{day(next.startDate)} to {day(next.endDate)}</p></Link>
              : <p>{trips.error || <>Nothing planned. <Link to="/trips">Plan a trip</Link></>}</p>}
          </section>
          <section className="tile"><h2>To pay</h2>
            {owed?.length ? <Link to="/payments"><strong>{money(owed.reduce((n, p) => n + p.amount, 0))}</strong><p>{owed.length} {owed.length === 1 ? 'payment' : 'payments'} waiting</p></Link>
              : <p>{payments.error || 'You are all settled up.'}</p>}
          </section>
        </div>
      </div>
    </div>
  )
}
