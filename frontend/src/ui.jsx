import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { api } from './api.js'

const TONES = ['#4b57c9', '#2f7d6b', '#b4583a', '#7b55a8', '#a8476b', '#5c7a34']

export function Avatar({ name = '?', id = 0, online, size = 40, kind }) {
  const letters = name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()
  return (
    <span className={`avatar ${kind === 'group' ? 'avatar-ring' : ''}`} aria-hidden="true"
      style={{ width: size, height: size, fontSize: size * 0.38, '--tone': TONES[id % TONES.length] }}>
      {letters}{online && <i />}
    </span>
  )
}

export function Modal({ title, onClose, children }) {
  const ref = useRef(null)
  useEffect(() => { ref.current.showModal() }, [])
  return (
    <dialog ref={ref} className="modal" onClose={onClose} aria-label={title}>
      <header><h2>{title}</h2><button className="icon-btn" aria-label="Close" onClick={() => ref.current.close()}><X size={20} /></button></header>
      {children}
    </dialog>
  )
}

export const ErrorNote = ({ children }) => (children ? <p className="error" role="alert">{children}</p> : null)

export function Empty({ title, children }) {
  return <div className="empty"><span className="empty-mark" aria-hidden="true" /><h3>{title}</h3><div>{children}</div></div>
}

export function PageHead({ title, sub, children }) {
  return <header className="page-head"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>{children && <div className="actions">{children}</div>}</header>
}

/** Loads on mount and whenever `path` changes. */
export function useLoad(path) {
  const [state, setState] = useState({ data: null, error: null })
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let live = true
    api.get(path).then((data) => live && setState({ data, error: null })).catch((e) => live && setState((s) => ({ ...s, error: e.message })))
    return () => { live = false }
  }, [path, tick])
  return { ...state, reload: () => setTick((t) => t + 1) }
}

/** Wraps an action with busy and error state. */
export function useAction(fn) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const run = async (...args) => {
    setBusy(true); setError(null)
    try { return await fn(...args) } catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  return { run, busy, error, setError }
}

/** Finds people by name or username. `value` is an array of users. */
export function PeoplePicker({ value, onChange, single, label = 'People' }) {
  const [q, setQ] = useState('')
  const [found, setFound] = useState(null)
  useEffect(() => {
    if (q.trim().length < 2) { setFound(null); return }
    let live = true
    const t = setTimeout(() => api.get(`/users/search?q=${encodeURIComponent(q)}`).then((r) => live && setFound(r)).catch(() => live && setFound([])), 250)
    return () => { live = false; clearTimeout(t) }
  }, [q])
  const pick = (u) => { onChange(single ? [u] : [...value, u]); setQ('') }
  const options = found?.filter((u) => !value.some((v) => v.id === u.id))
  return (
    <div className="picker">
      <label className="field"><span>{label}</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or username" autoComplete="off" />
      </label>
      {options && <ul className="picker-list">
        {options.map((u) => <li key={u.id}><button type="button" onClick={() => pick(u)}><Avatar name={u.name} id={u.id} size={30} /><b>{u.name}</b><span>@{u.username}</span></button></li>)}
        {options.length === 0 && <li className="muted">No one found for “{q}”.</li>}
      </ul>}
      {value.length > 0 && <div className="chips">{value.map((u) => <button type="button" className="chip" key={u.id} aria-label={`Remove ${u.name}`} onClick={() => onChange(value.filter((v) => v.id !== u.id))}>{u.name}<X size={14} /></button>)}</div>}
    </div>
  )
}

export const money = (n) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: n % 1 ? 2 : 0 }).format(n)
export const time = (d) => new Date(d).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
export const day = (d) => {
  const date = new Date(typeof d === 'string' && d.length === 10 ? `${d}T00:00` : d)
  return date.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })
}
export const when = (d) => (new Date(d).toDateString() === new Date().toDateString() ? time(d) : day(d))
export const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
