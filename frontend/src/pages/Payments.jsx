import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../api.js'
import { useLive } from '../live.jsx'
import { Empty, ErrorNote, Modal, PageHead, PeoplePicker, money, useAction, useLoad, when } from '../ui.jsx'

let script
const loadRazorpay = () => (script ||= new Promise((ok, fail) => {
  const el = document.createElement('script')
  el.src = 'https://checkout.razorpay.com/v1/checkout.js'
  el.onload = ok
  el.onerror = () => { script = null; el.remove(); fail(new Error('The payment window could not load. Check your connection.')) }
  document.head.append(el)
}))

export default function Payments() {
  const { me } = useLive()
  const { data, error, reload } = useLoad('/payments')
  const [params, setParams] = useSearchParams()
  const [testing, setTesting] = useState(null)
  const pay = useAction(async (p) => {
    const c = await api.post(`/payments/${p.id}/checkout`)
    if (c.mode === 'mock') { setTesting(p); return }
    await loadRazorpay()
    await new Promise((done, fail) => {
      const rzp = new window.Razorpay({
        key: c.keyId, order_id: c.orderId, amount: c.amount, currency: c.currency, name: 'CircleUp', description: p.note || `Payment to ${p.payeeName}`,
        prefill: { name: me.name, email: me.email }, theme: { color: '#4b57c9' }, modal: { ondismiss: done },
        handler: (r) => api.post(`/payments/${p.id}/verify`, { paymentId: r.razorpay_payment_id, signature: r.razorpay_signature }).then(done, fail),
      })
      rzp.open()
    })
    reload()
  })
  const cancel = useAction(async (p) => { await api.post(`/payments/${p.id}/cancel`); reload() })
  const mock = useAction(async () => { await api.post(`/payments/${testing.id}/mock-pay`); setTesting(null); reload() })
  const sum = (key) => data?.filter((p) => p.status === 'PENDING' && p[key] === me.id).reduce((n, p) => n + p.amount, 0) || 0
  const create = params.get('new')
  return (
    <div className="page narrow">
      <PageHead title="Payments"><button className="btn quiet" onClick={() => setParams({ new: 'REQUEST' })}>Request</button><button className="btn" onClick={() => setParams({ new: 'SEND' })}>Pay someone</button></PageHead>
      <div className="sums"><div><span>You owe</span><strong>{money(sum('payerId'))}</strong></div><div><span>Owed to you</span><strong>{money(sum('payeeId'))}</strong></div></div>
      <ErrorNote>{error || pay.error || cancel.error}</ErrorNote>
      {data?.length === 0 && <Empty title="No payments yet"><p>Pay someone back, or ask for your share.</p></Empty>}
      <ul className="rows flat">{data?.map((p) => {
        const out = p.payerId === me.id
        return <li key={p.id}><div><b>{out ? `To ${p.payeeName}` : `From ${p.payerName}`}</b><p>{p.note || 'No note'}, {when(p.paidAt || p.createdAt)}</p></div>
          <span className="amount"><strong>{money(p.amount)}</strong><small className={`status ${p.status.toLowerCase()}`}>{{ PENDING: 'Waiting', PAID: 'Paid', CANCELLED: 'Cancelled' }[p.status]}</small></span>
          {p.status === 'PENDING' && <span className="actions"><button className="btn quiet" disabled={cancel.busy} onClick={() => cancel.run(p)}>Cancel</button>{out && <button className="btn" disabled={pay.busy} onClick={() => pay.run(p)}>Pay</button>}</span>}</li>
      })}</ul>
      {create && <NewPayment key={create} direction={create === 'SEND' ? 'SEND' : 'REQUEST'} onClose={() => setParams({})} onDone={(p) => { setParams({}); reload(); if (p.payerId === me.id) pay.run(p) }} />}
      {testing && <Modal title="Test payment" onClose={() => setTesting(null)}><p>This server is in test mode, so no money will move. Mark {money(testing.amount)} to {testing.payeeName} as paid?</p><ErrorNote>{mock.error}</ErrorNote><button className="btn" disabled={mock.busy} onClick={mock.run}>Complete test payment</button></Modal>}
    </div>
  )
}

function NewPayment({ direction, onClose, onDone }) {
  const [who, setWho] = useState([])
  const send = direction === 'SEND'
  const { run, busy, error } = useAction(async (form) => {
    if (!who[0]) throw new Error('Choose a person first.')
    const f = new FormData(form)
    onDone(await api.post('/payments', { userId: who[0].id, direction, amount: f.get('amount'), note: f.get('note') }))
  })
  return (
    <Modal title={send ? 'Pay someone' : 'Request a payment'} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); run(e.currentTarget) }}>
        <PeoplePicker single value={who} onChange={setWho} label={send ? 'Pay to' : 'Ask'} />
        <label className="field"><span>Amount (₹)</span><input name="amount" type="number" inputMode="decimal" min="1" max="500000" step="0.01" required /></label>
        <label className="field"><span>What is it for?</span><input name="note" maxLength={200} /></label>
        <ErrorNote>{error}</ErrorNote><button className="btn" disabled={busy}>{send ? 'Continue to payment' : 'Send request'}</button>
      </form>
    </Modal>
  )
}
