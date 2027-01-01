import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { X } from 'lucide-react'
import { api, getToken } from './api.js'
import { chime, popup } from './alerts.js'

// Shared live state: the WebSocket, conversations, people's names and the unread notification count.
const LiveContext = createContext(null)
export const useLive = () => useContext(LiveContext)

export function LiveProvider({ me, children }) {
  const [conversations, setConversations] = useState(null)
  const [people, setPeople] = useState({ [me.id]: me })
  const [unseen, setUnseen] = useState(0)
  const [connected, setConnected] = useState(false)
  const [error, setError] = useState(null)
  const [alert, setAlert] = useState(null)
  const navigate = useNavigate()
  const go = useRef(navigate)
  go.current = navigate
  const socket = useRef(null)
  const listeners = useRef(new Set())
  const asked = useRef(new Set([me.id]))

  const refresh = useCallback(async () => {
    try {
      const list = await api.get('/chat/conversations')
      setConversations(list)
      setError(null)
      const missing = [...new Set(list.flatMap((c) => c.members.map((m) => m.userId)))].filter((id) => !asked.current.has(id))
      for (let i = 0; i < missing.length; i += 100) {
        const part = missing.slice(i, i + 100)
        const found = await api.get(`/users?ids=${part.join(',')}`)
        part.forEach((id) => asked.current.add(id))
        setPeople((p) => ({ ...p, ...Object.fromEntries(found.map((u) => [u.id, u])) }))
      }
    } catch (e) { setError(e.message) }
  }, [])

  const announce = useCallback((title, body, link) => {
    chime()
    setAlert({ title, body, link, key: Date.now() })
    popup(title, body, link, () => go.current(link))
  }, [])

  const refreshUnseen = useCallback(() => {
    api.get('/notifications/unread-count').then((r) => setUnseen(r.count)).catch(() => {})
  }, [])

  useEffect(() => {
    if (!alert) return
    const t = setTimeout(() => setAlert(null), 6000)
    return () => clearTimeout(t)
  }, [alert])

  const subscribe = useCallback((fn) => { listeners.current.add(fn); return () => listeners.current.delete(fn) }, [])
  const send = useCallback((event) => {
    if (socket.current?.readyState !== WebSocket.OPEN) return false
    socket.current.send(JSON.stringify(event))
    return true
  }, [])

  useEffect(() => { setPeople((p) => ({ ...p, [me.id]: me })) }, [me])

  useEffect(() => {
    let stopped = false, retry, wait = 1000
    const connect = () => {
      if (!getToken()) return
      const ws = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/ws`)
      socket.current = ws
      ws.onopen = () => ws.send(JSON.stringify({ type: 'auth', token: getToken() }))
      ws.onmessage = (e) => {
        const event = JSON.parse(e.data)
        if (event.type === 'ready') { wait = 1000; setConnected(true); refresh(); refreshUnseen() }
        if (['message', 'read', 'members', 'presence'].includes(event.type)) refresh()
        if (event.type === 'message' && event.message.senderId !== me.id) {
          const { senderName, body, conversationId } = event.message
          const link = `/chat/${conversationId}`
          if (document.hidden || location.pathname !== link) announce(senderName, body, link)
        }
        if (event.type === 'notification') {
          const { title, body, link } = event.notification
          announce(title, body, link)
          refreshUnseen()
        }
        listeners.current.forEach((fn) => fn(event))
      }
      ws.onclose = () => {
        setConnected(false)
        if (stopped) return
        listeners.current.forEach((fn) => fn({ type: 'disconnected' }))
        retry = setTimeout(connect, wait)
        wait = Math.min(wait * 2, 30000)
      }
    }
    connect()
    refresh()
    refreshUnseen()
    const ping = setInterval(() => send({ type: 'ping' }), 25000) // keeps proxies from closing an idle socket
    const poll = setInterval(refreshUnseen, 30000)
    return () => { stopped = true; clearTimeout(retry); clearInterval(ping); clearInterval(poll); socket.current?.close() }
  }, [me.id, refresh, refreshUnseen, send, announce])

  const value = useMemo(() => {
    const nameOf = (id) => people[id]?.name || 'Someone'
    const other = (c) => c.members.find((m) => m.userId !== me.id)
    return {
      me, conversations, people, unseen, connected, error, refresh, refreshUnseen, subscribe, send, nameOf, other,
      titleOf: (c) => (c.type === 'DIRECT' ? nameOf(other(c)?.userId) : c.name),
    }
  }, [me, conversations, people, unseen, connected, error, refresh, refreshUnseen, subscribe, send])

  return (
    <LiveContext.Provider value={value}>
      {children}
      {alert && <div className="alert" key={alert.key} role="status">
        <button onClick={() => { navigate(alert.link); setAlert(null) }}><b>{alert.title}</b>{alert.body && <span>{alert.body}</span>}</button>
        <button className="icon-btn" aria-label="Dismiss" onClick={() => setAlert(null)}><X size={18} /></button>
      </div>}
    </LiveContext.Provider>
  )
}
