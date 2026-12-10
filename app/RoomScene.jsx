'use client'

import { useEffect, useRef, useState } from 'react'

export default function RoomScene({ agents, selectedId, onSelect, onWork, viewRef }) {
  const container = useRef(null)
  const scene = useRef(null)
  const current = useRef(null)
  const [ready, setReady] = useState(null)

  useEffect(() => {
    current.current = { agents, selectedId, onSelect, onWork }
    scene.current?.update({ agents, selectedId })
  }, [agents, selectedId, onSelect, onWork])

  useEffect(() => {
    let active = true
    import('./room-scene').then(({ mountRoomScene }) => {
      if (!active) return
      scene.current = mountRoomScene(container.current, {
        onSelect: id => current.current.onSelect(id),
        onWork: () => current.current.onWork(),
        onReady: ready => { if (active) setReady(ready) },
      })
      scene.current?.update(current.current)
      viewRef.current = () => scene.current?.resetView()
    }).catch(() => { if (active) setReady(false) })
    return () => {
      active = false
      scene.current?.dispose()
      scene.current = null
      viewRef.current = null
    }
  }, [viewRef])

  return <section aria-label="3D agent workspace" className="room-world">
    <div ref={container} className="room-canvas"/>
    {ready === null && <p className="room-render-status" role="status">Opening the 3D room…</p>}
    {ready === false && <p className="room-render-status" role="status">The 3D room needs WebGL. You can use the room controls below.</p>}
  </section>
}
