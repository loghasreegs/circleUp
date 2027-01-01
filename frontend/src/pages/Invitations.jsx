import { useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../api.js'
import { useLive } from '../live.jsx'
import Invite from '../components/Invite.jsx'
import { Empty, ErrorNote, PageHead, day, useAction, useLoad } from '../ui.jsx'

const KIND = { GROUP: 'Group', STUDY: 'Study room', BUSINESS: 'Business chat' }

export default function Invitations() {
  const navigate = useNavigate()
  const { refresh, subscribe } = useLive()
  const [params, setParams] = useSearchParams()
  const chats = useLoad('/chat/invitations')
  const trips = useLoad('/trips/invitations')
  useEffect(() => subscribe((e) => e.type === 'invitation' && chats.reload()), [subscribe])
  const answer = useAction(async (base, id, yes, to) => {
    await api.post(`${base}/${id}/${yes ? 'accept' : 'decline'}`)
    if (yes) { await refresh(); navigate(to) } else { chats.reload(); trips.reload() }
  })
  const row = (key, title, sub, base, id, to) => <li key={key}><div><b>{title}</b><p>{sub}</p></div>
    <button className="btn quiet" disabled={answer.busy} onClick={() => answer.run(base, id, false)}>Decline</button><button className="btn" disabled={answer.busy} onClick={() => answer.run(base, id, true, to)}>Accept</button></li>
  return (
    <div className="page narrow">
      <PageHead title="Invitations" sub="Bring people into your groups and trips, and answer invitations here."><button className="btn" onClick={() => setParams({ send: 1 })}>Invite people</button></PageHead>
      <h2>Received</h2>
      <ErrorNote>{answer.error || chats.error || trips.error}</ErrorNote>
      {chats.data?.length === 0 && trips.data?.length === 0 && <Empty title="No invitations waiting"><p>When someone invites you, you can accept or decline here.</p></Empty>}
      <ul className="rows flat">
        {chats.data?.map((i) => row(`c${i.id}`, i.conversationName, `${KIND[i.type]}, from ${i.inviterName}`, '/chat/invitations', i.id, `/chat/${i.conversationId}`))}
        {trips.data?.map((i) => row(`t${i.tripId}`, i.title, `Trip to ${i.destination} on ${day(i.startDate)}, from ${i.inviterName}`, '/trips', i.tripId, `/trips/${i.tripId}`))}
      </ul>
      {params.get('send') && <Invite onClose={() => setParams({})} />}
    </div>
  )
}
