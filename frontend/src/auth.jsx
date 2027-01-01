import { createContext, useContext, useEffect, useState } from 'react'
import { api, getToken, setToken } from './api.js'

const AuthContext = createContext(null)
export const useAuth = () => useContext(AuthContext)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(!!getToken())
  const [error, setError] = useState(null)

  const load = () => {
    setError(null)
    setLoading(true)
    api.get('/users/me').then(setUser).catch((e) => getToken() && setError(e.message)).finally(() => setLoading(false))
  }

  useEffect(() => {
    if (getToken()) load()
    const out = () => setUser(null)
    window.addEventListener('circleup:signed-out', out)
    return () => window.removeEventListener('circleup:signed-out', out)
  }, [])

  const start = (session) => { setToken(session.token); setUser(session.user) }
  const logout = () => { setToken(null); setUser(null) }

  if (loading) return <p className="center-note">Opening CircleUp…</p>
  if (error) return <div className="center-note"><p>{error}</p><button className="btn" onClick={load}>Try again</button></div>
  return <AuthContext.Provider value={{ user, start, logout }}>{children}</AuthContext.Provider>
}
