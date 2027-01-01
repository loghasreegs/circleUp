// End-to-end test of a running CircleUp. Creates throwaway users.  node scripts/smoke-test.mjs [http://localhost:8080]
import assert from 'node:assert/strict'
const base = process.argv[2] || 'http://localhost:8080'
const tag = Date.now().toString(36)
let passed = 0
async function call(user, method, path, body, expected = 200) {
  const res = await fetch(base + path, { method, headers: { ...(user && { Authorization: `Bearer ${user.token}` }), ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) })
  const text = await res.text()
  assert.equal(res.status, expected, `${method} ${path}: ${res.status} ${text}`)
  return text ? JSON.parse(text) : null
}
const test = async (name, fn) => { await fn(); passed++; console.log(`ok  ${name}`) }
const until = async (fn, what) => { for (let i = 0; i < 50; i++) { const r = await fn(); if (r) return r; await new Promise((r) => setTimeout(r, 100)) } assert.fail(`timed out: ${what}`) }
function connect(user) {
  const ws = new WebSocket(`${base.replace(/^http/, 'ws')}/ws`), events = []
  ws.onopen = () => ws.send(JSON.stringify({ type: 'auth', token: user.token }))
  ws.onmessage = (e) => events.push(JSON.parse(e.data))
  return { events, close: () => ws.close(), send: (e) => ws.send(JSON.stringify(e)),
    next: (what, match) => until(() => { const i = events.findIndex(match); return i >= 0 && events.splice(i, 1)[0] }, what) }
}
const signUp = async (n) => { const s = await call(null, 'POST', '/api/auth/register', { name: `${n} Test`, username: `${n}_${tag}`, email: `${n}_${tag}@example.com`, password: 'correct horse' }, 201); return { token: s.token, ...s.user } }

let asha, ben, eve, direct, group, trip, a, b
await test('register and log in', async () => {
  ;[asha, ben, eve] = await Promise.all(['asha', 'ben', 'eve'].map(signUp))
  await call(null, 'POST', '/api/auth/login', { login: asha.username.toUpperCase(), password: 'correct horse' })
  await call(null, 'POST', '/api/auth/login', { login: asha.email, password: 'wrong' }, 401)
  await call(null, 'POST', '/api/auth/register', { name: 'X', username: asha.username, email: 'x@example.com', password: 'correct horse' }, 409)
  await call(null, 'POST', '/api/auth/register', { name: 'X', username: `x_${tag}`, email: 'bad', password: 'correct horse' }, 400)
})
await test('reject missing and forged tokens on every service', async () => {
  for (const p of ['users/me', 'chat/conversations', 'notifications', 'payments', 'trips']) {
    await call(null, 'GET', `/api/${p}`, undefined, 401)
    await call({ token: asha.token.slice(0, -6) + 'AAAAAA' }, 'GET', `/api/${p}`, undefined, 401)
  }
})
await test('internal endpoints are not reachable', async () => {
  const res = await fetch(`${base}/internal/users/${asha.id}`, { headers: { Authorization: `Bearer ${asha.token}` } })
  // The gateway answers 404. Behind nginx, unknown paths return the website's HTML page.
  assert.ok(res.status === 404 || res.headers.get('content-type').startsWith('text/html'), `status ${res.status}`)
  assert.ok(!(await res.text()).includes(asha.username))
})
await test('search people', async () => {
  const r = await call(asha, 'GET', `/api/users/search?q=ben_${tag}`)
  assert.deepEqual(r.map((u) => u.id), [ben.id]); assert.equal(r[0].email, undefined)
  assert.equal((await call(asha, 'GET', '/api/users/search?q=%25%25')).length, 0)
})
await test('direct chat is shared and private', async () => {
  direct = await call(asha, 'POST', '/api/chat/direct', { userId: ben.id })
  assert.equal((await call(ben, 'POST', '/api/chat/direct', { userId: asha.id })).id, direct.id)
  await call(eve, 'GET', `/api/chat/conversations/${direct.id}/messages`, undefined, 404)
  await call(eve, 'POST', `/api/chat/conversations/${direct.id}/messages`, { body: 'hi' }, 404)
  await call(asha, 'POST', '/api/chat/direct', { userId: 999999999 }, 404)
})
await test('offline message becomes a notification', async () => {
  await call(asha, 'POST', `/api/chat/conversations/${direct.id}/messages`, { body: 'Are you there? 👋' }, 201)
  const n = await until(async () => (await call(ben, 'GET', '/api/notifications')).find((x) => x.type === 'MESSAGE'), 'notification')
  assert.equal(n.body, 'Are you there? 👋')
  await call(eve, 'POST', `/api/notifications/${n.id}/read`, undefined, 204)
  assert.equal((await call(ben, 'GET', '/api/notifications/unread-count')).count, 1)
  await call(ben, 'POST', `/api/notifications/${n.id}/read`, undefined, 204)
  assert.equal((await call(ben, 'GET', '/api/notifications/unread-count')).count, 0)
})
await test('live messages, typing, read receipts', async () => {
  a = connect(asha); b = connect(ben)
  await Promise.all([a, b].map((s) => s.next('ready', (e) => e.type === 'ready')))
  await call(asha, 'POST', `/api/chat/conversations/${direct.id}/messages`, { body: 'live' }, 201)
  await b.next('message', (e) => e.type === 'message' && e.message.body === 'live')
  assert.equal((await call(ben, 'GET', '/api/chat/conversations'))[0].unread, 2)
  await call(ben, 'POST', `/api/chat/conversations/${direct.id}/read`, undefined, 204)
  await a.next('read', (e) => e.type === 'read' && e.userId === ben.id)
  assert.equal((await call(ben, 'GET', '/api/chat/conversations'))[0].unread, 0)
  b.send({ type: 'typing', conversationId: direct.id })
  await a.next('typing', (e) => e.type === 'typing' && e.userId === ben.id)
})
await test('bad socket token is refused', () => new Promise((ok, fail) => {
  const ws = new WebSocket(`${base.replace(/^http/, 'ws')}/ws`)
  ws.onopen = () => ws.send('{"type":"auth","token":"nope"}'); ws.onclose = ok; setTimeout(() => fail(new Error('still open')), 5000).unref()
}))
await test('call: ring, answer, signal, hang up, history', async () => {
  a.send({ type: 'call.start', conversationId: direct.id, video: true })
  const { call: c } = await b.next('ring', (e) => e.type === 'call' && e.call.status === 'RINGING')
  b.send({ type: 'call.accept', callId: c.id })
  await a.next('active', (e) => e.type === 'call' && e.call.status === 'ACTIVE')
  a.send({ type: 'call.signal', callId: c.id, data: { description: { type: 'offer', sdp: 'x'.repeat(20000) } } })
  assert.equal((await b.next('signal', (e) => e.type === 'call.signal')).data.description.sdp.length, 20000)
  b.send({ type: 'call.end', callId: c.id })
  await a.next('ended', (e) => e.type === 'call' && e.call.status === 'ENDED')
  assert.equal((await call(asha, 'GET', '/api/chat/calls'))[0].status, 'ENDED')
  assert.equal((await call(eve, 'GET', '/api/chat/calls')).length, 0)
})
await test('calling someone offline is a missed call', async () => {
  b.close()
  await a.next('offline', (e) => e.type === 'presence' && e.userId === ben.id && !e.online)
  a.send({ type: 'call.start', conversationId: direct.id, video: false })
  await a.next('missed', (e) => e.type === 'call' && e.call.status === 'MISSED')
  await until(async () => (await call(ben, 'GET', '/api/notifications')).some((n) => n.type === 'CALL'), 'missed call notification')
})
await test('study, business and group chats with invitations', async () => {
  for (const type of ['STUDY', 'BUSINESS', 'GROUP']) group = await call(asha, 'POST', '/api/chat/conversations', { type, name: `${type} ${tag}`, memberIds: [ben.id] }, 201)
  assert.equal(group.members.length, 1)
  const inv = await call(ben, 'GET', '/api/chat/invitations'); assert.equal(inv.length, 3)
  await call(eve, 'POST', `/api/chat/invitations/${inv[0].id}/accept`, undefined, 404)
  assert.equal((await call(ben, 'POST', `/api/chat/invitations/${inv[0].id}/accept`)).members.length, 2)
  await call(ben, 'POST', `/api/chat/invitations/${inv[1].id}/decline`, undefined, 204)
  assert.equal((await call(ben, 'GET', '/api/chat/invitations')).length, 1)
})
await test('notifications are pushed live', async () => {
  const p = await call(ben, 'POST', '/api/payments', { userId: asha.id, direction: 'REQUEST', amount: '10', note: 'Push' }, 201)
  await a.next('pushed notification', (e) => e.type === 'notification' && e.notification.type === 'PAYMENT')
  await call(ben, 'POST', `/api/payments/${p.id}/cancel`)
})
await test('invite link and leaving', async () => {
  assert.equal((await call(eve, 'POST', `/api/chat/join/${group.inviteCode}`)).members.length, 3)
  await call(asha, 'POST', `/api/chat/conversations/${group.id}/leave`, undefined, 204)
  const g = await call(ben, 'GET', `/api/chat/conversations/${group.id}`)
  assert.equal(g.members.filter((m) => m.role === 'ADMIN').length, 1)
})
await test('payment request, permissions, payment', async () => {
  const p = await call(asha, 'POST', '/api/payments', { userId: ben.id, direction: 'REQUEST', amount: '249.50', note: 'Dinner' }, 201)
  await call(asha, 'POST', `/api/payments/${p.id}/checkout`, undefined, 404)
  await call(eve, 'POST', `/api/payments/${p.id}/cancel`, undefined, 404)
  await call(asha, 'POST', '/api/payments', { userId: ben.id, direction: 'SEND', amount: -5, note: '' }, 400)
  await call(ben, 'POST', `/api/payments/${p.id}/verify`, { paymentId: 'fake', signature: 'fake' }, 400)
  const c = await call(ben, 'POST', `/api/payments/${p.id}/checkout`); assert.equal(c.amount, 24950)
  if (c.mode === 'mock') {
    assert.equal((await call(ben, 'POST', `/api/payments/${p.id}/mock-pay`)).status, 'PAID')
    await call(ben, 'POST', `/api/payments/${p.id}/mock-pay`, undefined, 409)
    await until(async () => (await call(asha, 'GET', '/api/notifications')).some((n) => n.type === 'PAYMENT'), 'paid notification')
  }
})
await test('trip: plan, invite, itinerary, delete', async () => {
  const t = { title: 'Winter', destination: 'Jaipur', startDate: '2027-01-05', endDate: '2027-01-07', budget: 20000, notes: '' }
  trip = (await call(asha, 'POST', '/api/trips', t, 201)).trip
  await call(asha, 'POST', '/api/trips', { ...t, endDate: '2027-01-01' }, 400)
  const long = await call(asha, 'POST', '/api/trips', { ...t, endDate: '2029-01-05' }, 201) // no length limit
  await call(asha, 'DELETE', `/api/trips/${long.trip.id}`, undefined, 204)
  await call(ben, 'GET', `/api/trips/${trip.id}`, undefined, 404)
  await call(asha, 'POST', `/api/trips/${trip.id}/invite`, { userId: ben.id }, 204)
  await call(ben, 'GET', `/api/trips/${trip.id}`, undefined, 404)
  assert.equal((await call(ben, 'GET', '/api/trips/invitations')).length, 1)
  await call(ben, 'POST', `/api/trips/${trip.id}/accept`)
  const item = { itemDate: '2027-01-06', startTime: '09:30', title: 'Amber Fort', place: '', cost: 500 }
  await call(ben, 'POST', `/api/trips/${trip.id}/items`, item, 201)
  await call(ben, 'POST', `/api/trips/${trip.id}/items`, { ...item, itemDate: '2027-02-06' }, 400)
  assert.equal((await call(asha, 'GET', `/api/trips/${trip.id}`)).items.length, 1)
  await call(ben, 'DELETE', `/api/trips/${trip.id}`, undefined, 403)
})
try { const w = await call(asha, 'GET', `/api/trips/${trip.id}/weather`); assert.ok(w.days.length); console.log(`ok  weather for ${w.place}`) } catch (e) { console.log(`--  weather not checked: ${e.message}`) }
await call(asha, 'DELETE', `/api/trips/${trip.id}`, undefined, 204)
a.close()
console.log(`\n${passed} tests passed`)
process.exit()
