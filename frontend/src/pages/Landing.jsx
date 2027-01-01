import { Link } from 'react-router-dom'
import { BookOpen, Briefcase, IndianRupee, MessageCircle, Phone, Plane } from 'lucide-react'
import { Logo } from '../components/Shell.jsx'

const features = [
  [MessageCircle, 'Chats and groups', 'Message one person or a whole crew. See who is typing and what has been read.'],
  [BookOpen, 'Study rooms', 'A chat for the exam, with a focus timer next to it.'],
  [Briefcase, 'Business chats', 'Keep client talk apart from family talk, with payment requests close by.'],
  [Phone, 'Voice and video', 'Call from any direct chat. Every call stays in your history.'],
  [IndianRupee, 'Payments', 'Ask for your share of dinner, or settle up by UPI or card.'],
  [Plane, 'Trips', 'A shared day-by-day plan with costs, a budget and the weather.'],
]

export default function Landing() {
  return (
    <div className="landing">
      <header><Logo /><nav><Link to="/login">Log in</Link><Link className="btn" to="/register">Create account</Link></nav></header>
      <section className="hero">
        <div>
          <h1>Everyone you know, in the right circle.</h1>
          <p>Friends, classmates, clients and travel plans stop competing for one inbox. CircleUp gives each its own space, and keeps calls and payments within reach.</p>
          <Link className="btn big" to="/register">Create your first circle</Link>
        </div>
        <div className="rings" aria-hidden="true">
          <span className="r1">Friends</span><span className="r2">Study</span><span className="r3">Business</span><span className="r4">Trips</span>
        </div>
      </section>
      <section className="features"><h2>What you can do here</h2>
        <ul>{features.map(([Icon, title, text]) => <li key={title}><Icon aria-hidden="true" /><div><h3>{title}</h3><p>{text}</p></div></li>)}</ul>
      </section>
      <footer><Logo /><Link to="/login">Already have an account? Log in</Link></footer>
    </div>
  )
}
