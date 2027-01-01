import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth.jsx'
import { api } from '../api.js'
import { ErrorNote, useAction } from '../ui.jsx'
import { Logo } from '../components/Shell.jsx'

function Sign({ path, title, button, children, other }) {
  const { start } = useAuth()
  const navigate = useNavigate()
  const { state } = useLocation()
  const { run, busy, error } = useAction(async (form) => {
    const session = await api.post(path, Object.fromEntries(new FormData(form)))
    navigate(state?.next || '/', { replace: true })
    start(session)
  })
  return (
    <div className="sign">
      <Link to="/" aria-label="CircleUp home"><Logo /></Link>
      <form onSubmit={(e) => { e.preventDefault(); run(e.currentTarget) }}>
        <h1>{title}</h1>{children}<ErrorNote>{error}</ErrorNote>
        <button className="btn big" disabled={busy}>{busy ? 'One moment…' : button}</button>
        <p>{other(state)}</p>
      </form>
    </div>
  )
}

export const Login = () => (
  <Sign path="/auth/login" title="Log in" button="Log in" other={(s) => <>New here? <Link to="/register" state={s}>Create an account</Link></>}>
    <label className="field"><span>Email or username</span><input name="login" required autoComplete="username" autoFocus /></label>
    <label className="field"><span>Password</span><input name="password" type="password" required autoComplete="current-password" /></label>
  </Sign>
)

export const Register = () => (
  <Sign path="/auth/register" title="Create your account" button="Create account" other={(s) => <>Have an account? <Link to="/login" state={s}>Log in</Link></>}>
    <label className="field"><span>Name</span><input name="name" required maxLength={80} autoComplete="name" autoFocus /></label>
    <label className="field"><span>Username</span><input name="username" required pattern="[A-Za-z0-9_]{3,30}" title="3-30 letters, numbers or underscores" autoComplete="username" /><small>People find you by this. Letters, numbers and underscores.</small></label>
    <label className="field"><span>Email</span><input name="email" type="email" required maxLength={190} autoComplete="email" /></label>
    <label className="field"><span>Password</span><input name="password" type="password" required minLength={8} maxLength={72} autoComplete="new-password" /><small>At least 8 characters.</small></label>
  </Sign>
)
