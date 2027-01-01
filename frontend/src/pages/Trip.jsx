import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Cloud, CloudFog, CloudLightning, CloudRain, CloudSnow, Sun, Trash2 } from 'lucide-react'
import { api } from '../api.js'
import { useLive } from '../live.jsx'
import { Avatar, ErrorNote, Modal, PageHead, day, isoDay, money, useAction, useLoad } from '../ui.jsx'
import Invite from '../components/Invite.jsx'
import { TripForm } from './Trips.jsx'

const SKY = [[1, Sun, 'Clear'], [3, Cloud, 'Cloudy'], [48, CloudFog, 'Fog'], [67, CloudRain, 'Rain'], [77, CloudSnow, 'Snow'], [82, CloudRain, 'Showers'], [86, CloudSnow, 'Snow showers'], [99, CloudLightning, 'Thunderstorm']]

// Up to this length every day is listed. Longer trips list only the days that have plans.
const LIST_ALL = 60

function daysOf(t, items) {
  if (isLong(t)) return [...new Set(items.map((i) => i.itemDate))]
  const out = []
  for (const d = new Date(`${t.startDate}T00:00`); isoDay(d) <= t.endDate; d.setDate(d.getDate() + 1)) out.push(isoDay(d))
  return out
}

const isLong = (t) => (new Date(t.endDate) - new Date(t.startDate)) / 86400000 >= LIST_ALL

export default function Trip() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { me } = useLive()
  const { data, error, reload } = useLoad(`/trips/${id}`)
  const weather = useLoad(`/trips/${id}/weather`)
  const [dialog, setDialog] = useState(null)
  const remove = useAction(async (item) => { await api.del(`/trips/${id}/items/${item.id}`); reload() })
  const destroy = useAction(async () => { await api.del(`/trips/${id}`); navigate('/trips') })
  if (!data) return <div className="page"><ErrorNote>{error}</ErrorNote>{error ? <Link to="/trips">Back to trips</Link> : <p className="muted">Loading trip…</p>}</div>
  const { trip, members, items } = data
  const spent = items.reduce((n, i) => n + i.cost, 0)
  const going = members.filter((m) => m.status === 'JOINED').length
  const forecast = Object.fromEntries((weather.data?.days || []).map((d) => [d.date, d]))
  const days = daysOf(trip, items)
  const covered = days.some((d) => forecast[d])
  return (
    <div className="page">
      <PageHead title={trip.destination} sub={`${trip.title}, ${day(trip.startDate)} to ${day(trip.endDate)}`}>
        <button className="btn" onClick={() => setDialog({ invite: true })}>Invite people</button>
        <button className="btn quiet" onClick={() => setDialog({ edit: true })}>Edit</button>
        {trip.ownerId === me.id && <button className="btn danger" disabled={destroy.busy} onClick={() => confirm('Delete this trip for everyone?') && destroy.run()}>Delete</button>}
      </PageHead>
      <ErrorNote>{error || remove.error || destroy.error}</ErrorNote>
      <div className="trip">
        <div>{isLong(trip) && <div className="ask"><button className="btn quiet" onClick={() => setDialog({ day: trip.startDate, pick: true })}>Add plan</button><p className="muted">This is a long trip, so only days with plans are listed.</p></div>}
        <ol className="days">{days.map((d) => {
          const w = forecast[d]
          const [, Icon, label] = w ? SKY.find(([max]) => w.code <= max) || SKY[1] : []
          return <li key={d}><header><h2>{day(d)}</h2>{w && <span className="sky" title={label}><Icon size={18} aria-label={label} /> {Math.round(w.max)}° / {Math.round(w.min)}°{w.rainChance > 20 && `, ${w.rainChance}% rain`}</span>}<button className="link" onClick={() => setDialog({ day: d })}>Add plan</button></header>
            <ul>{items.filter((i) => i.itemDate === d).map((i) => <li key={i.id}><time>{i.startTime || 'Any time'}</time><div><b>{i.title}</b>{i.place && <p>{i.place}</p>}</div>{i.cost > 0 && <span>{money(i.cost)}</span>}<button className="icon-btn" aria-label={`Remove ${i.title}`} disabled={remove.busy} onClick={() => remove.run(i)}><Trash2 size={17} /></button></li>)}</ul></li>
        })}</ol></div>
        <aside>
          <section className="tile"><h2>Costs</h2><strong>{money(spent)}</strong>{trip.budget > 0 && <><progress max={trip.budget} value={Math.min(spent, trip.budget)} aria-label="Budget used" /><p>{spent > trip.budget ? `${money(spent - trip.budget)} over budget` : `${money(trip.budget - spent)} left of ${money(trip.budget)}`}</p></>}{going > 1 && <p>{money(Math.round((spent / going) * 100) / 100)} each for {going} people</p>}</section>
          <section className="tile"><h2>Who is going</h2><ul className="rows flat">{members.map((m) => <li key={m.id}><Avatar name={m.userName} id={m.userId} size={32} /><div><b>{m.userName}</b></div>{m.status === 'INVITED' && <small>Invited</small>}</li>)}</ul><button className="btn quiet" onClick={() => setDialog({ invite: true })}>Invite people</button></section>
          <section className="tile"><h2>Weather</h2><p>{weather.error || (!weather.data ? 'Checking the forecast…' : covered ? `Forecast for ${weather.data.place} is shown on each day.` : 'The forecast reaches 16 days ahead. Check back closer to the trip.')}</p><small>Data from <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a></small></section>
          {trip.notes && <section className="tile"><h2>Notes</h2><p className="pre">{trip.notes}</p></section>}
        </aside>
      </div>
      {dialog?.edit && <TripForm title="Edit trip" trip={trip} onClose={() => setDialog(null)} save={async (b) => { await api.put(`/trips/${id}`, b); setDialog(null); reload(); weather.reload() }} />}
      {dialog?.invite && <Invite to={`t${id}`} onClose={() => setDialog(null)} onSent={reload} />}
      {dialog?.day && <AddItem tripId={id} date={dialog.day} trip={dialog.pick && trip} onClose={() => setDialog(null)} onDone={() => { setDialog(null); reload() }} />}
    </div>
  )
}

function AddItem({ tripId, date, trip, onClose, onDone }) {
  const { run, busy, error } = useAction(async (form) => { const b = Object.fromEntries(new FormData(form)); await api.post(`/trips/${tripId}/items`, { itemDate: date, ...b, cost: b.cost || 0 }); onDone() })
  return (
    <Modal title={trip ? 'Add a plan' : `Add a plan for ${day(date)}`} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); run(e.currentTarget) }}>
        {trip && <label className="field"><span>Day</span><input name="itemDate" type="date" required min={trip.startDate} max={trip.endDate} defaultValue={date} /></label>}
        <label className="field"><span>What?</span><input name="title" required maxLength={120} placeholder="Amber Fort" /></label>
        <label className="field"><span>Where? (optional)</span><input name="place" maxLength={120} /></label>
        <div className="two"><label className="field"><span>Time (optional)</span><input name="startTime" type="time" /></label><label className="field"><span>Total cost (₹)</span><input name="cost" type="number" min="0" step="0.01" /></label></div>
        <ErrorNote>{error}</ErrorNote><button className="btn" disabled={busy}>Add plan</button>
      </form>
    </Modal>
  )
}
