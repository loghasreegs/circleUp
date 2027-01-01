import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { MessageCircle, Phone, PhoneIncoming, PhoneMissed, PhoneOutgoing, Video } from 'lucide-react'
import { api } from '../api.js'
import { useLive } from '../live.jsx'
import { useCalls } from '../calls.jsx'
import { Empty, ErrorNote, Modal, PageHead, PeoplePicker, useAction, useLoad, when } from '../ui.jsx'

const length = (c) => { const s = Math.round((new Date(c.endedAt) - new Date(c.answeredAt)) / 1000); return s < 60 ? `${s} sec` : `${Math.floor(s / 60)} min ${s % 60} sec` }

export default function Calls() {
  const { me, subscribe } = useLive()
  const calls = useCalls()
  const { data, error, reload } = useLoad('/chat/calls')
  const [dialing, setDialing] = useState(false)
  useEffect(() => subscribe((e) => e.type === 'call' && reload()), [subscribe])
  return (
    <div className="page narrow">
      <PageHead title="Calls" sub="Call someone, or see your call history."><button className="btn" onClick={() => setDialing(true)}>New call</button></PageHead>
      <ErrorNote>{error}</ErrorNote>
      {data?.length === 0 && <Empty title="No calls yet"><p>Start one with New call, or from any <Link to="/chat">direct chat</Link>.</p></Empty>}
      <ul className="rows flat">{data?.map((c) => {
        const out = c.callerId === me.id
        const missed = c.status === 'MISSED'
        const Icon = missed && !out ? PhoneMissed : out ? PhoneOutgoing : PhoneIncoming
        const text = { MISSED: out ? 'No answer' : 'Missed', DECLINED: 'Declined', RINGING: 'Ringing', ACTIVE: 'In progress' }[c.status] || length(c)
        return <li key={c.id}><Icon size={20} className={missed && !out ? 'bad' : 'muted'} aria-label={out ? 'Outgoing' : 'Incoming'} />
          <div><b>{out ? c.calleeName : c.callerName}</b><p>{c.video ? 'Video' : 'Voice'}, {text}</p></div><time>{when(c.startedAt)}</time>
          <Link className="icon-btn" to={`/chat/${c.conversationId}`} aria-label={`Message ${out ? c.calleeName : c.callerName}`}><MessageCircle size={20} /></Link>
          <button className="icon-btn" disabled={calls.busy} aria-label={`Call ${out ? c.calleeName : c.callerName}`} onClick={() => calls.start(c.conversationId, c.video)}>{c.video ? <Video size={20} /> : <Phone size={20} />}</button></li>
      })}</ul>
      {dialing && <NewCall onClose={() => setDialing(false)} />}
    </div>
  )
}

function NewCall({ onClose }) {
  const navigate = useNavigate()
  const { refresh } = useLive()
  const calls = useCalls()
  const [who, setWho] = useState([])
  const { run, busy, error } = useAction(async (then) => {
    const c = await api.post('/chat/direct', { userId: who[0].id })
    refresh()
    onClose()
    then(c.id)
  })
  const off = !who.length || busy
  return (
    <Modal title="New call" onClose={onClose}>
      <PeoplePicker single value={who} onChange={setWho} label="Who do you want to call?" />
      <ErrorNote>{error}</ErrorNote>
      <div className="actions">
        <button className="btn" disabled={off || calls.busy} onClick={() => run((id) => calls.start(id, false))}><Phone size={18} aria-hidden="true" />&nbsp;Voice call</button>
        <button className="btn" disabled={off || calls.busy} onClick={() => run((id) => calls.start(id, true))}><Video size={18} aria-hidden="true" />&nbsp;Video call</button>
        <button className="btn quiet" disabled={off} onClick={() => run((id) => navigate(`/chat/${id}`))}><MessageCircle size={18} aria-hidden="true" />&nbsp;Message</button>
      </div>
    </Modal>
  )
}
