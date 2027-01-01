import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api.js'
import { Empty, ErrorNote, Modal, PageHead, day, isoDay, money, useAction, useLoad } from '../ui.jsx'

export default function Trips() {
  const navigate = useNavigate()
  const { data, error } = useLoad('/trips')
  const [creating, setCreating] = useState(false)
  const today = isoDay(new Date())
  return (
    <div className="page">
      <PageHead title="Trips" sub="Plan together, day by day."><button className="btn" onClick={() => setCreating(true)}>Plan a trip</button></PageHead>
      <ErrorNote>{error}</ErrorNote>
      {data?.length === 0 && <Empty title="No trips yet"><p>Pick a place and dates, then invite people to fill in the days.</p></Empty>}
      {[['Coming up', data?.filter((t) => t.endDate >= today)], ['Past', data?.filter((t) => t.endDate < today)]].map(([title, list]) => list?.length > 0 && <section key={title}><h2>{title}</h2>
        <ul className="cards trips">{list.map((t) => <li key={t.id}><Link to={`/trips/${t.id}`}><h3>{t.destination}</h3><p>{t.title}</p><footer>{day(t.startDate)} to {day(t.endDate)}{t.budget > 0 && <span>{money(t.budget)}</span>}</footer></Link></li>)}</ul></section>)}
      {creating && <TripForm title="Plan a trip" onClose={() => setCreating(false)} save={async (b) => navigate(`/trips/${(await api.post('/trips', b)).trip.id}`)} />}
    </div>
  )
}

export function TripForm({ title, trip, onClose, save }) {
  const [start, setStart] = useState(trip?.startDate || '')
  const { run, busy, error } = useAction((form) => { const b = Object.fromEntries(new FormData(form)); return save({ ...b, budget: b.budget || 0 }) })
  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); run(e.currentTarget) }}>
        <label className="field"><span>Where to?</span><input name="destination" required maxLength={100} defaultValue={trip?.destination} placeholder="Jaipur" /></label>
        <label className="field"><span>Trip name</span><input name="title" required maxLength={100} defaultValue={trip?.title} placeholder="Winter break" /></label>
        <div className="two"><label className="field"><span>From</span><input name="startDate" type="date" required value={start} onChange={(e) => setStart(e.target.value)} /></label>
          <label className="field"><span>To</span><input name="endDate" type="date" required min={start} defaultValue={trip?.endDate} /></label></div>
        <label className="field"><span>Budget (₹, optional)</span><input name="budget" type="number" min="0" step="0.01" defaultValue={trip?.budget || ''} /></label>
        <label className="field"><span>Notes</span><textarea name="notes" rows={3} maxLength={2000} defaultValue={trip?.notes} /></label>
        <ErrorNote>{error}</ErrorNote><button className="btn" disabled={busy}>Save trip</button>
      </form>
    </Modal>
  )
}
