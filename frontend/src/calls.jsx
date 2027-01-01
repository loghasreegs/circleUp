import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { Mic, MicOff, Phone, PhoneOff, Video, VideoOff } from 'lucide-react'
import { popup, ring } from './alerts.js'
import { useLive } from './live.jsx'
import { Avatar } from './ui.jsx'

// One-to-one WebRTC calls. The server only relays signalling; audio and video go browser to browser.
// Behind strict firewalls a TURN relay is needed: set VITE_TURN_URL, VITE_TURN_USER and VITE_TURN_PASSWORD at build time.
const env = import.meta.env
const iceServers = [{ urls: 'stun:stun.l.google.com:19302' }]
if (env.VITE_TURN_URL) iceServers.push({ urls: env.VITE_TURN_URL, username: env.VITE_TURN_USER, credential: env.VITE_TURN_PASSWORD })

const RING_SECONDS = 35
const CallContext = createContext(null)
export const useCalls = () => useContext(CallContext)

function mediaError(e) {
  if (!navigator.mediaDevices) return 'Calls need a secure (https) address.'
  if (e.name === 'NotAllowedError') return 'Allow microphone and camera access in your browser, then try again.'
  if (e.name === 'NotFoundError') return 'No microphone or camera was found.'
  return 'Your microphone or camera could not be started.'
}

export function CallProvider({ children }) {
  const { me, send, subscribe } = useLive()
  const [call, setCall] = useState(null)
  const [notice, setNotice] = useState(null)
  const [remote, setRemote] = useState(null)
  const [local, setLocal] = useState(null)
  const [muted, setMuted] = useState(false)
  const [cameraOff, setCameraOff] = useState(false)
  // `mine` is true only in the tab that placed or answered the call; other tabs just stop ringing.
  const s = useRef({ call: null, mine: false, pc: null, stream: null, early: [] }).current

  const cleanUp = useCallback(() => {
    s.pc?.close()
    s.stream?.getTracks().forEach((t) => t.stop())
    Object.assign(s, { call: null, mine: false, pc: null, stream: null, early: [] })
    setCall(null); setRemote(null); setLocal(null); setMuted(false); setCameraOff(false)
  }, [s])

  const openMedia = useCallback(async (video) => {
    s.stream = await navigator.mediaDevices.getUserMedia({ audio: true, video }).catch((e) => {
      // No camera, or another app is using it: join the video call with sound only.
      if (video && ['NotFoundError', 'NotReadableError'].includes(e.name)) return navigator.mediaDevices.getUserMedia({ audio: true })
      throw e
    })
    setLocal(s.stream)
  }, [s])

  const openPeer = useCallback((callId) => {
    const pc = new RTCPeerConnection({ iceServers })
    s.pc = pc
    s.stream.getTracks().forEach((t) => pc.addTrack(t, s.stream))
    // Without a camera of our own, still ask to receive the other person's video.
    if (s.call.video && s.call.callerId === me.id && !s.stream.getVideoTracks().length) pc.addTransceiver('video', { direction: 'recvonly' })
    pc.onicecandidate = (e) => e.candidate && send({ type: 'call.signal', callId, data: { candidate: e.candidate } })
    pc.ontrack = (e) => setRemote(e.streams[0])
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') {
        setNotice('The call connection was lost.')
        send({ type: 'call.end', callId })
      }
    }
    return pc
  }, [s, send, me.id])

  const onSignal = useCallback(async ({ callId, data }) => {
    if (!s.mine || s.call?.id !== callId) return
    if (data.candidate) {
      if (s.pc?.remoteDescription) await s.pc.addIceCandidate(data.candidate)
      else s.early.push(data.candidate)
      return
    }
    const pc = s.pc || openPeer(callId)
    await pc.setRemoteDescription(data.description)
    for (const c of s.early.splice(0)) await pc.addIceCandidate(c)
    if (data.description.type === 'offer') {
      await pc.setLocalDescription(await pc.createAnswer())
      send({ type: 'call.signal', callId, data: { description: pc.localDescription } })
    }
  }, [s, openPeer, send])

  const onCall = useCallback(async (c) => {
    const outgoing = c.callerId === me.id
    if (c.status === 'RINGING') {
      if (outgoing && !s.mine) return // placed from another tab
      s.call = c; setCall(c)
    } else if (c.status === 'ACTIVE') {
      if (s.call?.id !== c.id) return
      if (!s.mine) { cleanUp(); return } // answered in another tab
      s.call = c; setCall(c)
      if (outgoing) {
        const pc = openPeer(c.id)
        await pc.setLocalDescription(await pc.createOffer())
        send({ type: 'call.signal', callId: c.id, data: { description: pc.localDescription } })
      }
    } else if (s.call?.id === c.id || (outgoing && s.mine && !s.call?.id)) {
      if (s.mine && outgoing && c.status === 'MISSED') setNotice(`${c.calleeName} did not answer. They will see a missed call.`)
      if (s.mine && outgoing && c.status === 'DECLINED') setNotice(`${c.calleeName} declined the call.`)
      cleanUp()
    }
  }, [me.id, s, cleanUp, openPeer, send])

  useEffect(() => subscribe((e) => {
    const fail = () => { setNotice('The call could not be connected.'); if (s.call?.id) send({ type: 'call.end', callId: s.call.id }); cleanUp() }
    if (e.type === 'call') onCall(e.call).catch(fail)
    if (e.type === 'call.signal') onSignal(e).catch(fail)
    if (e.type === 'error' && e.about.startsWith('call.') && s.mine) { setNotice(e.message); cleanUp() }
    if (e.type === 'disconnected' && s.call) { setNotice('Connection lost. The call has ended.'); cleanUp() }
  }), [subscribe, onCall, onSignal, cleanUp, send, s])

  useEffect(() => cleanUp, [cleanUp])

  // Ring while waiting for an answer. Stops as soon as the call is answered, declined or given up.
  const ringing = call?.status === 'RINGING'
  const incoming = ringing && call.callerId !== me.id
  const answering = incoming && !!local
  useEffect(() => {
    if (!ringing || answering) return
    const stop = ring(incoming)
    const close = incoming ? popup(call.callerName, `Incoming ${call.video ? 'video' : 'voice'} call`, 'call') : () => {}
    return () => { stop(); close() }
  }, [call?.id, ringing, incoming, answering])

  useEffect(() => {
    if (call?.status !== 'RINGING' || call.callerId !== me.id) return
    const t = setTimeout(() => send({ type: 'call.end', callId: call.id }), RING_SECONDS * 1000)
    return () => clearTimeout(t)
  }, [call, me.id, send])

  const start = async (conversationId, video) => {
    if (s.mine || s.call) return
    s.mine = true
    setNotice(null)
    try {
      await openMedia(video)
      if (!send({ type: 'call.start', conversationId, video })) throw Object.assign(new Error(), { offline: true })
    } catch (e) {
      cleanUp()
      setNotice(e.offline ? 'You are offline. Try again when CircleUp reconnects.' : mediaError(e))
    }
  }

  const answer = async () => {
    const { id, video } = s.call
    s.mine = true
    try {
      await openMedia(video)
      if (s.call?.id !== id) { cleanUp(); return } // caller hung up while the permission prompt was open
      send({ type: 'call.accept', callId: id })
    } catch (e) { send({ type: 'call.end', callId: id }); cleanUp(); setNotice(mediaError(e)) }
  }

  const hangUp = () => { const id = s.call?.id; cleanUp(); if (id) send({ type: 'call.end', callId: id }) }
  const toggle = (kind, off, setOff) => { s.stream?.[kind]().forEach((t) => { t.enabled = off }); setOff(!off) }

  return (
    <CallContext.Provider value={{ start, busy: !!call }}>
      {children}
      {notice && <div className="toast" role="status">{notice}<button className="link" onClick={() => setNotice(null)}>Dismiss</button></div>}
      {call && <CallScreen {...{ call, me, remote, local, muted, cameraOff, answer, hangUp }}
        onMute={() => toggle('getAudioTracks', muted, setMuted)} onCamera={() => toggle('getVideoTracks', cameraOff, setCameraOff)} />}
    </CallContext.Provider>
  )
}

function Stream({ stream, ...props }) {
  const ref = useRef(null)
  useEffect(() => { if (ref.current) ref.current.srcObject = stream }, [stream])
  return <video ref={ref} autoPlay playsInline {...props} />
}

function CallScreen({ call, me, remote, local, muted, cameraOff, answer, hangUp, onMute, onCamera }) {
  const outgoing = call.callerId === me.id
  const name = outgoing ? call.calleeName : call.callerName
  const sees = call.video && remote?.getVideoTracks().length > 0
  const camera = call.video && local?.getVideoTracks().length > 0
  const incoming = !outgoing && call.status === 'RINGING'
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  const secs = Math.max(0, Math.floor((now - new Date(call.answeredAt || now)) / 1000))
  const status = call.status === 'ACTIVE' ? (remote ? `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}` : 'Connecting…')
    : incoming ? `Incoming ${call.video ? 'video' : 'voice'} call` : 'Ringing…'
  return (
    <div className={`call ${call.status === 'RINGING' ? 'ringing' : ''}`} role="dialog" aria-modal="true" aria-label={`Call with ${name}`}>
      {remote && <Stream stream={remote} className={sees ? 'remote' : 'audio-only'} />}
      {camera && <Stream stream={local} className="local" muted />}
      <div className="call-who">{!sees && <Avatar name={name} id={outgoing ? call.calleeId : call.callerId} size={112} />}<h2>{name}</h2><p aria-live="polite">{status}</p></div>
      <div className="call-actions">
        {incoming && !local ? <button className="round accept" autoFocus onClick={answer} aria-label="Answer"><Phone /></button> : <>
          <button className="round" onClick={onMute} aria-pressed={muted} aria-label="Mute microphone">{muted ? <MicOff /> : <Mic />}</button>
          {camera && <button className="round" onClick={onCamera} aria-pressed={cameraOff} aria-label="Turn camera off">{cameraOff ? <VideoOff /> : <Video />}</button>}
        </>}
        <button className="round end" onClick={hangUp} aria-label={incoming ? 'Decline' : 'Hang up'}><PhoneOff /></button>
      </div>
    </div>
  )
}
