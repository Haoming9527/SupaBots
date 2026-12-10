'use client'

import { useEffect, useId, useRef } from 'react'

export default function Bot({ color = '#3ECF8E', size = 96, mood = 'idle', seed = '', className = '' }) {
  const display = useRef(null)
  const model = useRef(null)
  const appearance = useRef({ color, mood, seed })

  useEffect(() => {
    appearance.current = { color, mood, seed }
    model.current?.invalidate()
  }, [color, mood, seed])

  useEffect(() => {
    const element = display.current
    let cancelled = false
    import('./bot-model').then(({ mountBot }) => {
      if (!cancelled) model.current = mountBot(element, appearance)
    }).catch(() => {})
    return () => {
      cancelled = true
      model.current?.dispose()
      model.current = null
    }
  }, [])

  return (
    <span ref={display} className={`supabot ${className}`} style={{ width: size }} aria-hidden="true">
      <BotFallback color={color} mood={mood} seed={seed}/>
      <canvas/>
    </span>
  )
}

function BotFallback({ color, mood, seed }) {
  const id = 'bolt' + useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const paint = name => 'url(#' + id + name + ')'
  const variant = Array.from(String(seed)).reduce((n, ch) => (n * 31 + ch.codePointAt(0)) >>> 0, 0)
  const active = mood === 'coding' || mood === 'thinking' || mood === 'testing'
  const happy = mood === 'happy' || mood === 'celebrating'
  const asleep = mood === 'sleeping'
  const shell = 'M106 17Q119 9 116 24L109 46H128Q149 46 146 65L141 95Q140 103 131 110L83 154Q71 163 74 148L80 125H54Q34 125 37 106L42 77Q43 68 51 60Z'
  const ink = '#0b191d'
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180" width="100%" height="100%"
      focusable="false" style={{ color }}>
      <style>{`
        @keyframes sb-float { 0%,100% {transform:translateY(1px)} 50% {transform:translateY(-4px)} }
        @keyframes sb-blink { 0%,42%,46%,100% {transform:scaleY(1)} 44% {transform:scaleY(.08)} }
        @keyframes sb-wave { 0%,100% {transform:rotate(-6deg)} 50% {transform:rotate(14deg)} }
        @keyframes sb-scan { 0%,100% {transform:translateX(-3px)} 50% {transform:translateX(4px)} }
        @media (prefers-reduced-motion:no-preference) {
          .supabot .sb-float {animation:sb-float 3.4s ease-in-out infinite}
          .supabot .sb-blink {transform-origin:90px 85px;animation:sb-blink 4.9s ease-in-out infinite}
          .supabot .sb-wave {transform-origin:149px 94px;animation:sb-wave .64s ease-in-out infinite}
          .supabot .sb-scan {animation:sb-scan 1.1s steps(3) infinite}
        }
      `}</style>
      <defs>
        <linearGradient id={id+'metal'} x2=".3" y2="1">
          <stop stopColor="#ffffff"/><stop offset=".5" stopColor="#e3eeea"/><stop offset="1" stopColor="#8aaba8"/>
        </linearGradient>
        <linearGradient id={id+'shine'} x1=".22" y1="0" x2=".65" y2="1">
          <stop stopColor="white" stopOpacity=".65"/><stop offset=".35" stopColor="white" stopOpacity="0"/>
          <stop offset=".67" stopColor={ink} stopOpacity="0"/><stop offset="1" stopColor={ink} stopOpacity=".42"/>
        </linearGradient>
        <linearGradient id={id+'visor'} x2=".2" y2="1">
          <stop stopColor="#314453"/><stop offset=".46" stopColor="#101e2a"/><stop offset="1" stopColor="#060f19"/>
        </linearGradient>
        <g id={id+'mitt'} stroke={ink} strokeWidth="3.5" fill={paint('metal')}>
          <path d="M-9 -3H9V10Q0 14 -9 10Z" fill="currentColor"/>
          <path d="M-12 -7Q-15 -21 0 -22Q14 -23 13 -8Q14 3 2 4Q-13 5 -12 -7Z"/>
          <path d="M-11 -10Q-18 -13 -17 -6Q-16 1 -8 2" strokeWidth="3"/>
          <path d="M-5 -19V-15M3 -20V-16" stroke="#7c999a" strokeWidth="2.5"/>
        </g>
        <g id={id+'boot'} stroke={ink} strokeWidth="4">
          <path d="M-6 0V15H6V0" fill="#425b60"/>
          <path d="M-11 10Q-9 5 -1 6Q16 7 16 20Q16 25 10 25H-10Q-17 25 -11 10Z" fill={paint('metal')}/>
          <path d="M-11 21H15" strokeWidth="3"/>
        </g>
      </defs>
      <g className="sb-float" style={{animationDelay: -(variant % 29) / 10 + 's'}} strokeLinecap="round" strokeLinejoin="round">
        <g stroke={ink} strokeWidth="5">
          <path d="M67 58 54 28"/>
          <circle cx="52" cy="24" r="10" fill="currentColor" strokeWidth="4"/>
          <circle cx="49" cy="21" r="3.5" fill="white" stroke="none" opacity=".85"/>
          <path d="M47 92Q25 94 22 114M139 91Q156 113 161 83" fill="none" strokeWidth="14"/>
          <path d="M47 92Q25 94 22 114M139 91Q156 113 161 83" fill="none" stroke="#517074" strokeWidth="6"/>
        </g>
        <use href={'#'+id+'boot'} transform="translate(56 131) rotate(10) scale(-1 1)"/>
        <use href={'#'+id+'boot'} transform="translate(112 126) rotate(-12)"/>
        <use href={'#'+id+'mitt'} transform="translate(21 109) rotate(187)"/>
        <g className={happy ? 'sb-wave' : ''}><use href={'#'+id+'mitt'} transform="translate(160 81) rotate(16)"/></g>
        <path d={shell} transform="translate(0 5)" fill="currentColor" stroke={ink} strokeWidth="5"/>
        <path d={shell} transform="translate(0 5)" fill={ink} opacity=".35"/>
        <path d={shell} fill="currentColor" stroke={ink} strokeWidth="4"/>
        <path d={shell} fill={paint('shine')}/>
        <path d="M62 59 106 25M114 52H129Q136 52 138 57" fill="none" stroke="white" strokeOpacity=".6" strokeWidth="4"/>
        <path d="m88 125 -4 15 25-23" fill="white" opacity=".17"/>
        <g transform="rotate(-3 90 86)">
          <rect x="45" y="64" width="90" height="48" rx="21" fill="white" opacity=".46"/>
          <rect x="45" y="61" width="90" height="48" rx="21" fill={paint('visor')} stroke={ink} strokeWidth="3.5"/>
          <path d="M53 78Q57 67 69 67H95" stroke="#fff" fill="none" strokeOpacity=".23" strokeWidth="3"/>
          <g className={active ? 'sb-scan' : ''}>
            <g className="sb-blink" style={{animationDelay: -(variant % 44) / 10 + 's'}}>
              {[72,108].map((x,i) => <g key={x} transform={'translate('+x+' 85)'}>
                {happy || asleep || (active && variant%2 === 0) ?
                  <path d={happy ? 'M-7 2Q0 -12 7 2' : asleep ? 'M-6 3Q0 7 6 3' : i ? 'M-4 -6 3 0 -4 6' : 'M4 -6 -3 0 4 6'}
                    fill="none" stroke="currentColor" strokeWidth="5"/> :
                  <>
                    <rect x="-8" y="-11" width="16" height="22" rx="8" fill="currentColor" opacity=".17"/>
                    <rect x="-5" y="-9" width="10" height="18" rx={variant%3 === 2 ? 3 : 5} fill="currentColor"/>
                    <circle cx="-1" cy="-5" r="2.7" fill="#fff" opacity=".95"/>
                  </>}
              </g>)}
            </g>
          </g>
          <path d={active ? 'M87 95H93' : 'M85 93Q90 99 95 93'} stroke="#cbfaf1" strokeWidth="2.6" fill="none"/>
          <path d="M57 94H62M118 94H123" stroke="#ffafb8" strokeWidth="3.5" opacity={happy ? 1 : .68}/>
        </g>
      </g>
    </svg>
  )
}
