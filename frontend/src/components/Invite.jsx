import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api.js'
import { useLive } from '../live.jsx'
import { ErrorNote, Modal, PeoplePicker, useAction, useLoad } from '../ui.jsx'

const KINDS = [['GROUP', 'Groups'], ['STUDY', 'Study rooms'], ['BUSINESS', 'Business chats']]

/** Invites people to a group or a trip. `to` preselects one: "c12" is conversation 12, "t3" is trip 3. */
export default function Invite({ to = '', onClose, onSent }) {
  const { conversations } = useLive()
  const trips = useLoad('/trips')
  const [target, setTarget] = useState(to)
  const [people, setPeople] = useState([])
  const [sent, setSent] = useState(null)
  const [copied, setCopied] = useState(false)
  const groups = (conversations || []).filter((c) => c.type !== 'DIRECT')
  const group = target[0] === 'c' && groups.find((c) => c.id === Number(target.slice(1)))
  const link = group && `${location.origin}/join/${group.inviteCode}`
  const nothing = conversations && trips.data && !groups.length && !trips.data.length

  const { run, busy, error } = useAction(async () => {
    const id = target.slice(1)
    setSent(null)
    if (group) {
      const { invited } = await api.post(`/chat/conversations/${id}/invite`, { userIds: people.map((p) => p.id) })
      setSent(invited ? 'Invitation sent. They will see it under Invitations.' : 'They are already in this group or invited.')
      setPeople([])
    } else {
      // One at a time, so that if one fails the people already invited leave the list.
      for (const p of people) {
        await api.post(`/trips/${id}/invite`, { userId: p.id })
        setPeople((list) => list.filter((x) => x.id !== p.id))
      }
      setSent('Invitation sent. They will see it under Invitations.')
    }
    onSent?.()
  })

  return (
    <Modal title="Invite people" onClose={onClose}>
      {nothing ? <p>You need something to invite people to. Create a <Link to="/groups">group</Link>, a <Link to="/study">study room</Link>, a <Link to="/business">business chat</Link> or a <Link to="/trips">trip</Link> first.</p> : <>
        <label className="field"><span>Invite to</span>
          <select value={target} onChange={(e) => { setTarget(e.target.value); setSent(null); setCopied(false) }}>
            <option value="" disabled>Choose a group or trip</option>
            {KINDS.map(([type, label]) => { const list = groups.filter((c) => c.type === type); return list.length > 0 && <optgroup key={type} label={label}>{list.map((c) => <option key={c.id} value={`c${c.id}`}>{c.name}</option>)}</optgroup> })}
            {trips.data?.length > 0 && <optgroup label="Trips">{trips.data.map((t) => <option key={t.id} value={`t${t.id}`}>{t.title}, {t.destination}</option>)}</optgroup>}
          </select>
        </label>
        <PeoplePicker value={people} onChange={setPeople} label="Who do you want to invite?" />
        <ErrorNote>{error || trips.error}</ErrorNote>
        {sent && <p role="status">{sent}</p>}
        <button className="btn" disabled={busy || !target || !people.length} onClick={run}>Send invitation</button>
        {link ? <label className="field"><span>Or share this link</span><input readOnly value={link} onFocus={(e) => e.target.select()} />
          <button type="button" className="btn quiet" onClick={() => navigator.clipboard.writeText(link).then(() => setCopied(true), () => {})}>{copied ? 'Link copied' : 'Copy link'}</button></label>
          : <p className="muted">People need a CircleUp account before you can find them.</p>}
      </>}
    </Modal>
  )
}
