'use client'

import { useEffect, useRef, useState } from 'react'
import { Box, Download, LoaderCircle } from 'lucide-react'
import { accountHeaders } from '../lib/supabase-browser'

export default function ModelStudio({ room, accountId, bot, creation, onCreate }) {
  const model = creation?.model
  const [prompt, setPrompt] = useState('')
  const [busy, setBusy] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState('')
  const [previewError, setPreviewError] = useState('')
  const preview = useRef(null)
  const generation = useRef(null)

  useEffect(() => () => generation.current?.abort(), [])
  useEffect(() => {
    if (!model) return
    setPreviewError('')
    let active = true
    let dispose
    import('./model-preview').then(({ showModel }) => {
      if (active) dispose = showModel(preview.current, model)
    }).catch(() => {
      if (active) setPreviewError('The preview needs WebGL. You can still download the model.')
    })
    return () => {
      active = false
      dispose?.()
    }
  }, [model])

  async function generate(event) {
    event.preventDefault()
    if (generation.current) return
    const controller = new AbortController()
    generation.current = controller
    setBusy(true)
    setError('')
    try {
      const headers = await accountHeaders(accountId)
      const response = await fetch('/api/room', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ room, op: 'model', d: { prompt, target: bot.id } }),
        signal: controller.signal,
      })
      const result = await response.json()
      if (!response.ok) throw Error(result.error || 'Could not generate the model.')
      if (!controller.signal.aborted) onCreate(result)
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure.message || 'Could not generate the model.')
    } finally {
      generation.current = null
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  async function download() {
    setExporting(true)
    setError('')
    try {
      let file
      if (creation.asset) {
        const bytes = Uint8Array.from(atob(creation.asset), char => char.charCodeAt(0))
        file = new Blob([bytes], { type: 'model/gltf-binary' })
      } else {
        const { exportModel } = await import('./model-preview')
        file = await exportModel(model)
      }
      const url = URL.createObjectURL(file)
      const link = document.createElement('a')
      const name = model.title.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
      link.download = `${name || 'supabot-model'}.glb`
      link.href = url
      document.body.append(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 2000)
    } catch {
      setError('Could not export the GLB. Try again.')
    } finally {
      setExporting(false)
    }
  }

  return <div className="model-studio">
    <form className="model-form" onSubmit={generate}>
      <label>Describe what {bot.name} should build
        <textarea value={prompt} onChange={event => setPrompt(event.target.value)} required minLength={5} maxLength={600}
          placeholder="A teal rover with four chunky wheels, orange accents, and an antenna" rows={3}/>
      </label>
      <button className="primary" disabled={busy || prompt.trim().length < 5}>
        {busy ? <LoaderCircle className="spin" size={16}/> : <Box size={16}/>}
        {busy ? 'Building model…' : 'Generate model'}
      </button>
    </form>
    {busy && <p role="status">{bot.name} is shaping the parts.</p>}
    {error && <p role="alert">{error}</p>}
    {model && <section className="model-result" aria-label="Generated 3D model">
      <div className="model-preview" ref={preview}/>
      {previewError && <p role="status">{previewError}</p>}
      {creation.workspace === 'daytona-unavailable' && <p role="status">Daytona is unavailable. Browser export is ready.</p>}
      <div className="model-footer">
        <div><h3>{model.title}</h3>{creation.workspace === 'daytona' && <small>Built in Daytona. </small>}
          {!previewError && <small>Drag to rotate. Scroll or pinch to zoom.</small>}</div>
        <button className="subtle" onClick={download} disabled={exporting}><Download size={16}/>Download GLB</button>
      </div>
    </section>}
  </div>
}
