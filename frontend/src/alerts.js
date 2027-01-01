// Sounds and desktop pop-ups. Browsers allow pop-ups only after the person agrees, and sound only after a first click.
let audio
const context = () => (audio ||= new AudioContext())
addEventListener('pointerdown', () => context().resume(), { once: true })
addEventListener('keydown', () => context().resume(), { once: true })

function tone(frequency, delay, length, volume = 0.12) {
  const ctx = context()
  if (ctx.state !== 'running') return
  const at = ctx.currentTime + delay
  const osc = ctx.createOscillator(), gain = ctx.createGain()
  osc.frequency.value = frequency
  gain.gain.setValueAtTime(0, at)
  gain.gain.linearRampToValueAtTime(volume, at + 0.02)
  gain.gain.linearRampToValueAtTime(0, at + length)
  osc.connect(gain).connect(ctx.destination)
  osc.start(at)
  osc.stop(at + length)
}

export const chime = () => { tone(880, 0, 0.12); tone(1175, 0.11, 0.18) }

/** Rings until the returned function is called. The caller hears a softer tone than the person being called. */
export function ring(incoming) {
  const once = incoming
    ? () => [0, 0.2, 0.4, 0.6].forEach((d, i) => tone(i % 2 ? 784 : 659, d, 0.18, 0.2))
    : () => tone(425, 0, 1, 0.05)
  once()
  const timer = setInterval(once, incoming ? 2000 : 3500)
  return () => clearInterval(timer)
}

export const popupState = () => ('Notification' in window ? Notification.permission : 'unsupported')
export const askForPopups = () => Notification.requestPermission()

/** Shows a desktop pop-up when CircleUp is not the tab in view. Returns a function that closes it. */
export function popup(title, body, tag, onClick) {
  if (!document.hidden || popupState() !== 'granted') return () => {}
  try {
    const n = new Notification(title, { body, tag, icon: '/icon.svg' })
    n.onclick = () => { window.focus(); onClick?.(); n.close() }
    return () => n.close()
  } catch { return () => {} } // Android Chrome only allows pop-ups from a service worker
}
