import { useState } from 'react'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import { Avatar, ErrorNote, PageHead, useAction } from '../ui.jsx'

export default function Profile() {
  const { user, start, logout } = useAuth()
  const [saved, setSaved] = useState(false)
  const { run, busy, error } = useAction(async (form) => { setSaved(false); start(await api.put('/users/me', Object.fromEntries(new FormData(form)))); setSaved(true) })
  return (
    <div className="page narrow">
      <PageHead title="Profile"><button className="btn quiet" onClick={logout}>Log out</button></PageHead>
      <div className="profile"><Avatar name={user.name} id={user.id} size={88} /><div><b>@{user.username}</b><p>{user.email}</p><small>Only you can see your email.</small></div></div>
      <form onSubmit={(e) => { e.preventDefault(); run(e.currentTarget) }}>
        <label className="field"><span>Name</span><input name="name" required maxLength={80} defaultValue={user.name} /></label>
        <label className="field"><span>About</span><input name="bio" maxLength={200} defaultValue={user.bio} /></label>
        <ErrorNote>{error}</ErrorNote>{saved && <p role="status">Profile saved.</p>}
        <button className="btn" disabled={busy}>Save profile</button>
      </form>
    </div>
  )
}
