'use client'

import {useEffect, useRef, useState} from 'react'
import {Mic, PhoneOff} from 'lucide-react'
import {accountHeaders} from '../lib/supabase-browser'

function dispose(call) {
  if (!call) return
  clearTimeout(call.timeout)
  call.abort.abort()
  call.stream?.getTracks().forEach(track=>track.stop())
  call.peer?.close()
  if (call.audio) {
    call.audio.pause()
    call.audio.srcObject = null
  }
}

function gather(peer) {
  if (peer.iceGatheringState === 'complete') return Promise.resolve()
  return new Promise(resolve=>{
    const done=()=>{
      clearTimeout(timer)
      peer.removeEventListener('icegatheringstatechange', changed)
      resolve()
    }
    const changed=()=>{ if (peer.iceGatheringState==='complete') done() }
    const timer=setTimeout(done,2500)
    peer.addEventListener('icegatheringstatechange',changed)
  })
}

export default function Voice({bot,enabled,accountId,onError}) {
  const current=useRef(null)
  const [active,setActive]=useState(false)
  useEffect(()=>{
    const stop=()=>{
      const call=current.current
      current.current=null
      dispose(call)
      setActive(false)
    }
    window.addEventListener('pagehide',stop)
    return ()=>{ window.removeEventListener('pagehide',stop); stop() }
  },[bot?.id,enabled])

  if (!enabled || !bot) return null
  async function toggle() {
    if (current.current) {
      current.current.finish()
      return
    }
    if (!window.RTCPeerConnection || !navigator.mediaDevices?.getUserMedia) {
      onError?.('Voice needs a supported browser with microphone access.')
      return
    }
    const call={abort:new AbortController()}
    current.current=call
    setActive(true)
    const finish=(reason)=>{
      if (current.current!==call) return
      current.current=null
      dispose(call)
      setActive(false)
      if (reason) onError?.(reason)
    }
    call.finish=finish
    call.timeout=setTimeout(()=>finish('Voice took too long to connect.'),30000)
    try {
      const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}})
      if (current.current!==call) { stream.getTracks().forEach(t=>t.stop()); return }
      call.stream=stream
      const peer=call.peer=new RTCPeerConnection()
      const audio=call.audio=new Audio()
      audio.autoplay=true
      audio.setAttribute('playsinline','')
      peer.ontrack=event=>{
        if (current.current!==call) return
        audio.srcObject=event.streams[0] || new MediaStream([event.track])
        audio.play().catch(()=>finish('Allow audio playback and try again.'))
      }
      peer.onconnectionstatechange=()=>{
        if (['failed','disconnected','closed'].includes(peer.connectionState)) finish()
      }
      peer.addTrack(stream.getAudioTracks()[0],stream)
      const events=peer.createDataChannel('oai-events')
      events.onclose=()=>finish()
      events.onmessage=event=>{
        try {
          const {type}=JSON.parse(event.data)
          if (type==='session.ended') finish()
          if (type==='error') finish('Voice session ended. Try chat instead.')
        } catch {}
      }
      await peer.setLocalDescription(await peer.createOffer())
      await gather(peer)
      if (current.current!==call) return
      const room=new URLSearchParams(location.search).get('room') || 'builder-day'
      const headers=await accountHeaders(accountId)
      const response=await fetch('/api/voice?room='+encodeURIComponent(room),{
        method:'POST',headers:{'Content-Type':'application/sdp',...headers},
        body:peer.localDescription.sdp,signal:call.abort.signal
      })
      if (!response.ok) {
        const problem=await response.json().catch(()=>null)
        finish(problem?.error || 'Voice is unavailable right now.')
        return
      }
      await peer.setRemoteDescription({type:'answer',sdp:await response.text()})
      if (current.current!==call) return
      clearTimeout(call.timeout)
      call.timeout=setTimeout(()=>finish(),60000)
    } catch(error) {
      finish(error.name==='NotAllowedError'?'Allow microphone access to talk.':'Voice could not connect. Try text chat.')
    }
  }
  return <button type="button" className="subtle" onClick={toggle} aria-pressed={active}
    title={active?'Stop microphone':'Talk to '+bot.name+' via OpenAI for up to one minute'}>
    {active?<PhoneOff size={15}/>:<Mic size={15}/>} {active?'Hang up':'Talk'}
  </button>
}
