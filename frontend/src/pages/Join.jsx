import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../api.js'
import { useLive } from '../live.jsx'
import { Empty, ErrorNote, useAction } from '../ui.jsx'

export default function Join() {
  const { code } = useParams()
  const navigate = useNavigate()
  const { refresh } = useLive()
  const { run, busy, error } = useAction(async () => { const c = await api.post(`/chat/join/${encodeURIComponent(code)}`); await refresh(); navigate(`/chat/${c.id}`, { replace: true }) })
  return <div className="page"><Empty title="You have an invite link"><p>Join to see the chat. Members will see your name.</p><ErrorNote>{error}</ErrorNote><div className="actions"><Link className="btn quiet" to="/">Not now</Link><button className="btn" disabled={busy} onClick={run}>Join chat</button></div></Empty></div>
}
