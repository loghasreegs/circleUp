import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Check, CheckCheck, Info, Phone, Plus, Send, UserPlus, Video } from 'lucide-react'
import { api } from '../api.js'
import { useLive } from '../live.jsx'
import { useCalls } from '../calls.jsx'
import Invite from '../components/Invite.jsx'
import { Avatar, Empty, ErrorNote, Modal, PeoplePicker, day, time, useAction, when } from '../ui.jsx'

const FILTERS = [['ALL', 'All'], ['DIRECT', 'Direct'], ['GROUP', 'Groups'], ['STUDY', 'Study'], ['BUSINESS', 'Business']]

export default function Chat() {
  const { id } = useParams()
  const { conversations, titleOf, other } = useLive()
  const [filter, setFilter] = useState('ALL')
  const [q, setQ] = useState('')
  const [params, setParams] = useSearchParams()
  const current = conversations?.find((c) => c.id === Number(id))
  const shown = conversations?.filter((c) => (filter === 'ALL' || c.type === filter) && titleOf(c).toLowerCase().includes(q.toLowerCase()))
  return (
    <div className={`chat ${id ? 'open' : ''}`}>
      <aside>
        <header><h1>Chats</h1><button className="icon-btn" aria-label="New chat" onClick={() => setParams({ new: 1 })}><Plus /></button></header>
        <input type="search" aria-label="Search chats" placeholder="Search chats" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="filters" role="group" aria-label="Show">{FILTERS.map(([k, label]) => <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>{label}</button>)}</div>
        <ul className="rows">{shown?.map((c) => <li key={c.id}><Link to={`/chat/${c.id}`} aria-current={c.id === current?.id || undefined}>
          <Avatar name={titleOf(c)} id={c.type === 'DIRECT' ? other(c)?.userId : c.id} kind={c.type !== 'DIRECT' ? 'group' : ''} online={c.type === 'DIRECT' && other(c)?.online} />
          <div><b>{titleOf(c)}</b><p>{c.lastMessage?.body || 'No messages yet'}</p></div>
          <span><time>{c.lastMessage && when(c.lastMessage.createdAt)}</time>{c.unread > 0 && <b className="count">{c.unread}</b>}</span></Link></li>)}</ul>
        {shown?.length === 0 && <p className="muted pad">{conversations.length ? 'No chats match.' : 'Your chats will show up here.'}</p>}
      </aside>
      {current ? <Thread key={current.id} c={current} />
        : <section className="thread none">{id && conversations ? <Empty title="This chat is not available"><Link to="/chat">Back to chats</Link></Empty>
          : <Empty title="Pick a chat"><button className="btn" onClick={() => setParams({ new: 1 })}>New chat</button></Empty>}</section>}
      {params.get('new') && <NewChat onClose={() => setParams({})} />}
    </div>
  )
}

function NewChat({ onClose }) {
  const navigate = useNavigate()
  const { refresh } = useLive()
  const { run, error } = useAction(async ([u]) => {
    const c = await api.post('/chat/direct', { userId: u.id })
    await refresh()
    navigate(`/chat/${c.id}`)
  })
  return <Modal title="New chat" onClose={onClose}><PeoplePicker single value={[]} onChange={run} label="Who do you want to talk to?" /><ErrorNote>{error}</ErrorNote><p className="muted">Want several people? <Link to="/groups">Create a group</Link></p></Modal>
}

function Thread({ c }) {
  const { me, titleOf, other, nameOf, subscribe, send, refresh } = useLive()
  const calls = useCalls()
  const [messages, setMessages] = useState(null)
  const [more, setMore] = useState(false)
  const [draft, setDraft] = useState('')
  const [typing, setTyping] = useState(null)
  const [info, setInfo] = useState(false)
  const [inviting, setInviting] = useState(false)
  const [error, setError] = useState(null)
  const list = useRef(null)
  const stick = useRef(true)
  const keep = useRef(null)
  const lastTyping = useRef(0)
  const direct = c.type === 'DIRECT'
  const them = other(c)

  const merge = (a, b) => [...new Map([...(a || []), ...b].map((m) => [m.id, m])).values()].sort((x, y) => x.id - y.id)
  const read = useCallback(() => { if (!document.hidden) api.post(`/chat/conversations/${c.id}/read`).catch(() => {}) }, [c.id])
  const load = useCallback(() => api.get(`/chat/conversations/${c.id}/messages`).then((page) => {
    setMessages((m) => { if (!m) setMore(page.length === 50); return merge(m, page) })
    setError(null)
    read()
  }).catch((e) => setError(e.message)), [c.id, read])

  useEffect(() => {
    load()
    let timer
    const off = subscribe((e) => {
      if (e.type === 'ready') load() // catch up after a reconnect
      if (e.type === 'message' && e.message.conversationId === c.id) {
        setMessages((m) => merge(m, [e.message]))
        if (e.message.senderId !== me.id) { setTyping(null); read() }
      }
      if (e.type === 'typing' && e.conversationId === c.id) { setTyping(e.name); clearTimeout(timer); timer = setTimeout(() => setTyping(null), 3500) }
    })
    document.addEventListener('visibilitychange', read)
    return () => { off(); clearTimeout(timer); document.removeEventListener('visibilitychange', read) }
  }, [c.id, load, me.id, read, subscribe])

  useLayoutEffect(() => {
    const el = list.current
    if (keep.current != null) { el.scrollTop = el.scrollHeight - keep.current; keep.current = null }
    else if (stick.current) el.scrollTop = el.scrollHeight
  }, [messages, typing])

  const older = async () => {
    try {
      const page = await api.get(`/chat/conversations/${c.id}/messages?before=${messages[0].id}`)
      keep.current = list.current.scrollHeight - list.current.scrollTop
      setMore(page.length === 50)
      setMessages((m) => merge(m, page))
    } catch (e) { setError(e.message) }
  }
  const submit = async (e) => {
    e.preventDefault()
    const body = draft.trim()
    if (!body) return
    setDraft(''); setError(null); stick.current = true
    try { const m = await api.post(`/chat/conversations/${c.id}/messages`, { body }); setMessages((x) => merge(x, [m])) }
    catch (err) { setDraft((d) => d || body); setError(`Not sent. ${err.message}`) }
  }
  const type = (e) => {
    setDraft(e.target.value)
    if (Date.now() - lastTyping.current > 2000) { lastTyping.current = Date.now(); send({ type: 'typing', conversationId: c.id }) }
  }
  const everyoneRead = (m) => c.members.length > 1 && c.members.every((x) => x.userId === me.id || x.lastReadId >= m.id)
  const sub = typing ? (direct ? 'typing…' : `${typing} is typing…`) : direct ? (them?.online ? 'Online' : 'Offline') : `${c.members.length} ${c.members.length === 1 ? 'member' : 'members'}`

  return (
    <section className="thread">
      <header>
        <Link to="/chat" className="icon-btn back" aria-label="Back to chats"><ArrowLeft /></Link>
        <Avatar name={titleOf(c)} id={direct ? them?.userId : c.id} kind={direct ? '' : 'group'} />
        <div><h2>{titleOf(c)}</h2><p aria-live="polite">{sub}</p></div>
        {direct ? <>
          <button className="icon-btn" aria-label="Voice call" disabled={calls.busy} onClick={() => calls.start(c.id, false)}><Phone size={20} /></button>
          <button className="icon-btn" aria-label="Video call" disabled={calls.busy} onClick={() => calls.start(c.id, true)}><Video size={20} /></button>
        </> : <>
          <button className="btn quiet" onClick={() => setInviting(true)}><UserPlus size={18} aria-hidden="true" />&nbsp;Invite</button>
          <button className="icon-btn" aria-label="Group details" onClick={() => setInfo(true)}><Info size={20} /></button>
        </>}
      </header>
      <div className="messages" ref={list} onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80 }}>
        {more && <button className="link older" onClick={older}>Show earlier messages</button>}
        {messages?.length === 0 && <p className="muted start">Say hello. This is the start of the chat.</p>}
        {messages?.map((m, i) => {
          const prev = messages[i - 1]
          const mine = m.senderId === me.id
          const newDay = !prev || new Date(prev.createdAt).toDateString() !== new Date(m.createdAt).toDateString()
          return <div key={m.id}>{newDay && <p className="day">{day(m.createdAt)}</p>}
            <div className={`bubble ${mine ? 'mine' : ''}`}>{!mine && !direct && (newDay || prev.senderId !== m.senderId) && <b>{m.senderName}</b>}<p>{m.body}</p>
              <span>{time(m.createdAt)}{mine && (everyoneRead(m) ? <CheckCheck size={15} className="seen" aria-label="Read" /> : <Check size={15} aria-label="Sent" />)}</span></div></div>
        })}
      </div>
      <ErrorNote>{error}</ErrorNote>
      <form className="composer" onSubmit={submit}>
        <textarea rows={1} aria-label="Message" placeholder="Message" maxLength={4000} value={draft} onChange={type} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) submit(e) }} />
        <button className="round send" aria-label="Send" disabled={!draft.trim()}><Send size={20} /></button>
      </form>
      {inviting && <Invite to={`c${c.id}`} onClose={() => setInviting(false)} />}
      {info && <Details c={c} onClose={() => setInfo(false)} nameOf={nameOf} refresh={refresh} />}
    </section>
  )
}

function Details({ c, onClose, nameOf, refresh }) {
  const navigate = useNavigate()
  const [picked, setPicked] = useState([])
  const [done, setDone] = useState(null)
  const link = `${location.origin}/join/${c.inviteCode}`
  const invite = useAction(async () => { const r = await api.post(`/chat/conversations/${c.id}/invite`, { userIds: picked.map((u) => u.id) }); setPicked([]); setDone(r.invited ? 'Invitations sent.' : 'They are already in or invited.') })
  const leave = useAction(async () => { await api.post(`/chat/conversations/${c.id}/leave`); navigate('/chat'); refresh() })
  const copy = useAction(async () => { await navigator.clipboard.writeText(link); setDone('Link copied.') })
  return (
    <Modal title={c.name} onClose={onClose}>
      {c.description && <p>{c.description}</p>}
      <PeoplePicker value={picked} onChange={setPicked} label="Invite people" />
      {picked.length > 0 && <button className="btn" disabled={invite.busy} onClick={invite.run}>Send invitations</button>}
      <label className="field"><span>Invite link</span><input readOnly value={link} onFocus={(e) => e.target.select()} /><small>Anyone with an account and this link can join.</small></label>
      <button className="btn quiet" onClick={copy.run}>Copy link</button>
      {done && <p role="status">{done}</p>}<ErrorNote>{invite.error || leave.error || (copy.error && 'Copying is blocked. Select the link and copy it.')}</ErrorNote>
      <h3>Members</h3>
      <ul className="rows flat">{c.members.map((m) => <li key={m.userId}><Avatar name={nameOf(m.userId)} id={m.userId} size={32} online={m.online} /><div><b>{nameOf(m.userId)}</b></div>{m.role === 'ADMIN' && <small>Admin</small>}</li>)}</ul>
      <button className="btn danger" disabled={leave.busy} onClick={() => confirm(`Leave ${c.name}?`) && leave.run()}>Leave {c.name}</button>
    </Modal>
  )
}
