import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './auth.jsx'
import { LiveProvider } from './live.jsx'
import { CallProvider } from './calls.jsx'
import Shell from './components/Shell.jsx'
import Landing from './pages/Landing.jsx'
import { Login, Register } from './pages/Sign.jsx'
import Home from './pages/Home.jsx'
import Chat from './pages/Chat.jsx'
import Spaces from './pages/Spaces.jsx'
import Calls from './pages/Calls.jsx'
import Invitations from './pages/Invitations.jsx'
import Notifications from './pages/Notifications.jsx'
import Payments from './pages/Payments.jsx'
import Trips from './pages/Trips.jsx'
import Trip from './pages/Trip.jsx'
import Profile from './pages/Profile.jsx'
import Join from './pages/Join.jsx'

export default function App() {
  const { user } = useAuth()
  const location = useLocation()
  if (!user) {
    const next = location.pathname + location.search
    return (
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="*" element={<Navigate to="/login" state={{ next }} replace />} />
      </Routes>
    )
  }
  return (
    <LiveProvider me={user}>
      <CallProvider>
        <Shell>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/chat/:id?" element={<Chat />} />
            <Route path="/groups" element={<Spaces key="g" type="GROUP" />} />
            <Route path="/study" element={<Spaces key="s" type="STUDY" />} />
            <Route path="/business" element={<Spaces key="b" type="BUSINESS" />} />
            <Route path="/calls" element={<Calls />} />
            <Route path="/invitations" element={<Invitations />} />
            <Route path="/notifications" element={<Notifications />} />
            <Route path="/payments" element={<Payments />} />
            <Route path="/trips" element={<Trips />} />
            <Route path="/trips/:id" element={<Trip />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/join/:code" element={<Join />} />
            <Route path="*" element={<Navigate to={location.state?.next || '/'} replace />} />
          </Routes>
        </Shell>
      </CallProvider>
    </LiveProvider>
  )
}
