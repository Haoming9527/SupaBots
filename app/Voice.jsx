'use client'

import { useEffect, useRef, useState } from 'react'
import { LoaderCircle, Mic, MicOff, PhoneOff } from 'lucide-react'
import { accountHeaders } from '../lib/supabase-browser'

let microphoneCall = null

function releaseMicrophone(call) {
  call.stream?.getTracks().forEach(track => track.stop())
  call.stream = null
  if (microphoneCall === call && !call.waitingForPermission) microphoneCall = null
}

function dispose(call) {
  clearTimeout(call.timeout)
  call.abort.abort()
  releaseMicrophone(call)
  call.peer?.close()
  if (call.audio) {
    call.audio.pause()
    call.audio.srcObject = null
  }
}

function gather(peer, signal) {
  if (peer.iceGatheringState === 'complete' || signal.aborted) return Promise.resolve()
  return new Promise(resolve => {
    const done = () => {
      clearTimeout(timer)
      peer.removeEventListener('icegatheringstatechange', changed)
      signal.removeEventListener('abort', done)
      resolve()
    }
    const changed = () => { if (peer.iceGatheringState === 'complete') done() }
    const timer = setTimeout(done, 2500)
    peer.addEventListener('icegatheringstatechange', changed)
    signal.addEventListener('abort', done, { once: true })
  })
}

export default function Voice({ bot, enabled, accountId, onError }) {
  const current = useRef(null)
  const [phase, setPhase] = useState('idle')
  const botId = bot?.id

  useEffect(() => {
    const stop = () => current.current?.finish()
    window.addEventListener('pagehide', stop)
    return () => {
      window.removeEventListener('pagehide', stop)
      stop()
    }
  }, [botId, enabled, accountId])

  if (!botId) return null
  async function toggle() {
    if (!enabled) return
    if (current.current) {
      current.current.finish()
      return
    }
    if (!window.RTCPeerConnection || !navigator.mediaDevices?.getUserMedia) {
      onError?.('Voice needs a supported browser with microphone access.')
      return
    }
    if (microphoneCall) {
      onError?.('Finish the current call or close the microphone prompt first.')
      return
    }

    const call = { abort: new AbortController(), waitingForPermission: true }
    microphoneCall = current.current = call
    setPhase('connecting')
    const finish = reason => {
      if (current.current !== call) return
      current.current = null
      dispose(call)
      setPhase('idle')
      if (reason) onError?.(reason)
    }
    call.finish = finish
    call.timeout = setTimeout(() => finish('Voice took too long to connect.'), 30000)
    try {
      try {
        call.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      } finally {
        call.waitingForPermission = false
      }
      if (current.current !== call) return

      const peer = call.peer = new RTCPeerConnection()
      const audio = call.audio = new Audio()
      audio.autoplay = true
      audio.setAttribute('playsinline', '')
      peer.ontrack = event => {
        if (current.current !== call) return
        audio.srcObject = event.streams[0] || new MediaStream([event.track])
        audio.play().catch(() => finish('Allow audio playback and try again.'))
      }
      peer.onconnectionstatechange = () => {
        if (current.current !== call) return
        if (peer.connectionState === 'connected') {
          clearTimeout(call.timeout)
          call.timeout = setTimeout(() => finish(), 60000)
          setPhase('live')
        } else if (['failed', 'disconnected', 'closed'].includes(peer.connectionState)) {
          finish('Voice disconnected. Start a new call to reconnect.')
        }
      }
      peer.addTrack(call.stream.getAudioTracks()[0], call.stream)
      const events = peer.createDataChannel('oai-events')
      events.onclose = () => finish()
      events.onmessage = event => {
        try {
          const { type } = JSON.parse(event.data)
          if (type === 'session.ended') finish()
          if (type === 'error') finish('Voice session ended. Try chat instead.')
        } catch {}
      }
      await peer.setLocalDescription(await peer.createOffer())
      await gather(peer, call.abort.signal)
      if (current.current !== call) return
      const room = new URLSearchParams(location.search).get('room') || 'builder-day'
      const query = new URLSearchParams({ room, target: botId })
      const headers = await accountHeaders(accountId)
      if (current.current !== call) return
      const response = await fetch(`/api/voice?${query}`, {
        method: 'POST', headers: { 'Content-Type': 'application/sdp', ...headers },
        body: peer.localDescription.sdp, signal: call.abort.signal,
      })
      if (!response.ok) {
        const problem = await response.json().catch(() => null)
        finish(problem?.error || 'Voice is unavailable right now.')
        return
      }
      const answer = await response.text()
      if (current.current === call) await peer.setRemoteDescription({ type: 'answer', sdp: answer })
    } catch (error) {
      finish(error.name === 'NotAllowedError' ? 'Allow microphone access to talk.' : 'Voice could not connect. Try text chat.')
    } finally {
      if (current.current !== call) releaseMicrophone(call)
    }
  }

  const status = enabled ? phase : 'unavailable'
  const labels = {
    idle: `Talk to ${bot.name}`,
    connecting: 'Cancel call',
    live: 'Hang up',
    unavailable: 'Voice unavailable',
  }
  const Icon = { idle: Mic, connecting: LoaderCircle, live: PhoneOff, unavailable: MicOff }[status]
  return <button type="button" className="subtle voice-control" data-state={status} onClick={toggle}
    aria-disabled={!enabled || undefined}
    aria-label={status === 'connecting' ? `Cancel call to ${bot.name}` : status === 'live' ? `Hang up on ${bot.name}` : undefined}
    title={enabled ? undefined : 'Voice requires an OpenAI key configured on the server.'}>
    <Icon size={16} aria-hidden="true" className={status === 'connecting' ? 'spin' : undefined}/>
    <span aria-live="polite">{labels[status]}</span>
  </button>
}
