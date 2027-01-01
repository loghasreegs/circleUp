import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api.js'
import { useLive } from '../live.jsx'
import { Avatar, Empty, ErrorNote, Modal, PageHead, PeoplePicker, useAction } from '../ui.jsx'

const COPY = {
  GROUP: { title: 'Groups', sub: 'Friends, family, flatmates, teams.', create: 'New group', empty: 'No groups yet', hint: 'Create one and invite people by username or link.', example: 'Sunday football' },
  STUDY: { title: 'Study rooms', sub: 'One room per subject or exam.', create: 'New study room', empty: 'No study rooms yet', hint: 'Open a room for your next exam and bring classmates in.', example: 'Organic chemistry' },
  BUSINESS: { title: 'Business', sub: 'Clients and colleagues, kept apart from everything else.', create: 'New business chat', empty: 'No business chats yet', hint: 'Start one for a client or a project.', example: 'Website redesign' },
}

export default function Spaces({ type }) {
  const { conversations } = useLive()
  const [creating, setCreating] = useState(false)
  const t = COPY[type]
  const list = conversations?.filter((c) => c.type === type)
  return (
    <div className="page">
      <PageHead title={t.title} sub={t.sub}>
        {type === 'BUSINESS' && <Link className="btn quiet" to="/payments?new=REQUEST">Request payment</Link>}
        <button className="btn" onClick={() => setCreating(true)}>{t.create}</button>
      </PageHead>
      {type === 'STUDY' && <FocusTimer />}
      {list?.length === 0 && <Empty title={t.empty}><p>{t.hint}</p></Empty>}
      <ul className="cards">{list?.map((c) => <li key={c.id}><Link to={`/chat/${c.id}`}>
        <Avatar name={c.name} id={c.id} kind="group" size={48} /><h3>{c.name}</h3>{c.description && <p>{c.description}</p>}
        <footer>{c.members.length} {c.members.length === 1 ? 'member' : 'members'}{c.unread > 0 && <b className="count">{c.unread} new</b>}</footer></Link></li>)}</ul>
      {creating && <Create type={type} t={t} onClose={() => setCreating(false)} />}
    </div>
  )
}

function Create({ type, t, onClose }) {
  const navigate = useNavigate()
  const { refresh } = useLive()
  const [people, setPeople] = useState([])
  const { run, busy, error } = useAction(async (form) => {
    const c = await api.post('/chat/conversations', { type, ...Object.fromEntries(new FormData(form)), memberIds: people.map((p) => p.id) })
    await refresh()
    navigate(`/chat/${c.id}`)
  })
  return (
    <Modal title={t.create} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); run(e.currentTarget) }}>
        <label className="field"><span>Name</span><input name="name" required maxLength={80} placeholder={t.example} /></label>
        <label className="field"><span>Description (optional)</span><input name="description" maxLength={300} /></label>
        <PeoplePicker value={people} onChange={setPeople} label="Invite people (optional)" />
        <ErrorNote>{error}</ErrorNote><button className="btn" disabled={busy}>{t.create}</button>
      </form>
    </Modal>
  )
}

const LENGTHS = { Focus: 25 * 60, Break: 5 * 60 }
function FocusTimer() {
  const [mode, setMode] = useState('Focus')
  const [left, setLeft] = useState(LENGTHS.Focus)
  const [end, setEnd] = useState(null) // wall-clock end, so background tabs stay accurate
  useEffect(() => {
    if (!end) return
    const t = setInterval(() => {
      const s = Math.max(0, Math.round((end - Date.now()) / 1000))
      setLeft(s)
      if (s === 0) setEnd(null)
    }, 250)
    return () => clearInterval(t)
  }, [end])
  const choose = (m) => { setMode(m); setLeft(LENGTHS[m]); setEnd(null) }
  return (
    <section className="timer" style={{ '--done': `${100 - (left / LENGTHS[mode]) * 100}%` }}>
      <div className="dial"><strong>{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</strong></div>
      <div><h2>{left === 0 ? (mode === 'Focus' ? 'Done. Take a break.' : 'Break is over.') : 'Focus timer'}</h2>
        <div className="filters" role="group" aria-label="Timer">{Object.keys(LENGTHS).map((m) => <button key={m} aria-pressed={mode === m} onClick={() => choose(m)}>{m} {LENGTHS[m] / 60} min</button>)}</div>
        <button className="btn" onClick={() => { if (end) setEnd(null); else { const s = left || LENGTHS[mode]; setLeft(s); setEnd(Date.now() + s * 1000) } }}>{end ? 'Pause' : 'Start'}</button></div>
    </section>
  )
}
