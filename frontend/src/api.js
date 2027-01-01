// All server access goes through here. The JWT is kept in localStorage so a reload keeps you signed in.
const KEY = 'circleup.token'
export const getToken = () => localStorage.getItem(KEY)
export const setToken = (t) => (t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY))

async function request(method, path, body) {
  const headers = {}
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  let res
  try {
    res = await fetch(`/api${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  } catch {
    throw new Error('Cannot reach CircleUp. Check your connection.')
  }
  if (res.status === 401 && token) {
    setToken(null)
    window.dispatchEvent(new Event('circleup:signed-out'))
    throw new Error('Your session has ended. Log in again.')
  }
  const text = await res.text()
  let data = null
  try { data = text ? JSON.parse(text) : null } catch { /* not JSON: a proxy error page */ }
  if (!res.ok) throw new Error(data?.message || 'Something went wrong on our side. Try again in a moment.')
  return data
}

export const api = {
  get: (p) => request('GET', p),
  post: (p, b) => request('POST', p, b),
  put: (p, b) => request('PUT', p, b),
  del: (p) => request('DELETE', p),
}
