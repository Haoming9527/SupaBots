'use client'

import { useEffect, useRef, useState } from 'react'
import { Download, LoaderCircle, Play } from 'lucide-react'
import { accountHeaders } from '../lib/supabase-browser'
import './agent-workspace.css'

const activityLabels = { running: 'Running', done: 'Done', failed: 'Failed' }

async function readWorkspaceStream(body, onActivity) {
  if (!body) throw new Error('The workspace returned no result. Try again.')
  const reader = body.pipeThrough(new TextDecoderStream()).getReader()
  let pending = ''
  let result = null

  function accept(line) {
    if (!line.trim()) return
    const record = JSON.parse(line)
    if (record.type === 'error') throw new Error(record.error || 'The workspace task could not finish. Try again.')
    if (record.type === 'result') result = record
    if (record.type === 'event' && typeof record.label === 'string' && Object.hasOwn(activityLabels, record.status)) {
      onActivity(record)
    }
  }

  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      const lines = (pending + value).split('\n')
      pending = lines.pop()
      for (const line of lines) accept(line)
    }
    accept(pending)
  } catch (failure) {
    await reader.cancel().catch(() => {})
    throw failure
  } finally {
    reader.releaseLock()
  }

  if (!result) throw new Error('The workspace connection ended before the task finished. Try again.')
  return result
}

function downloadFile({ path, content }) {
  const filename = path.split(/[/\\]/).at(-1).replace(/[<>:"|?*\u0000-\u001f]/g, '_').trim()
  const link = document.createElement('a')
  const url = URL.createObjectURL(new Blob([content], { type: 'application/octet-stream' }))
  link.href = url
  link.download = filename && filename !== '.' && filename !== '..' ? filename : 'workspace-file.txt'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export default function AgentWorkspace({ room, bot, accountId }) {
  const [prompt, setPrompt] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const [activity, setActivity] = useState([])
  const request = useRef(null)

  useEffect(() => () => request.current?.abort(), [])

  async function submit(event) {
    event.preventDefault()
    const task = prompt.trim()
    if (!task || request.current) return

    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setError('')
    setResult(null)
    setActivity([])
    try {
      const headers = await accountHeaders(accountId)
      const response = await fetch('/api/room', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/x-ndjson, application/json', ...headers },
        body: JSON.stringify({ room, op: 'workspace', d: { target: bot.id, prompt: task } }),
        signal: controller.signal,
      })
      if (!response.ok) {
        const failure = await response.json().catch(() => null)
        throw new Error(failure?.error || 'The workspace task could not finish. Try again.')
      }
      const streamed = response.headers.get('content-type')?.includes('application/x-ndjson')
      const outcome = streamed ? await readWorkspaceStream(response.body, event => {
        if (!controller.signal.aborted) setActivity(previous => [...previous, event])
      }) : await response.json().catch(() => null)
      if (typeof outcome?.summary !== 'string' || !Array.isArray(outcome.files)) {
        throw new Error('The workspace returned an incomplete result. Try again.')
      }
      if (!controller.signal.aborted) {
        setResult({
          summary: outcome.summary,
          files: outcome.files.filter(file => typeof file?.path === 'string' && typeof file.content === 'string'),
        })
      }
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure.message || 'The workspace task could not finish. Try again.')
    } finally {
      request.current = null
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  return <div className="agent-workspace">
    <form className="edit" onSubmit={submit}>
      <label>What should {bot.name} work on?
        <textarea autoFocus required rows={4} maxLength={2000} value={prompt}
          onChange={event => setPrompt(event.target.value)} placeholder="Describe the change you want." />
      </label>
      <button className="primary" disabled={busy || !prompt.trim()}>
        {busy ? <LoaderCircle className="spin" size={16}/> : <Play size={15}/>}
        {busy ? 'Working in workspace…' : 'Run task'}
      </button>
    </form>
    {error && <p role="alert">{error}</p>}
    <div className="agent-workspace-activity" role="log" aria-label="Workspace activity">
      {activity.length > 0 && <>
        <h3>Agent activity</h3>
        <ol>{activity.map(({ label, status }, index) => <li key={index}>
          <span>{label}</span><small data-status={status}>{activityLabels[status]}</small>
        </li>)}</ol>
      </>}
    </div>
    <div aria-live="polite">
      {result && <section className="agent-workspace-result" aria-label="Workspace result">
        <h3>Run summary</h3>
        <p>{result.summary}</p>
        {result.files.length ? <ul aria-label="Changed files">
          {result.files.map(file => <li key={file.path}>
            <code>{file.path}</code>
            <button className="subtle" type="button" onClick={() => downloadFile(file)} aria-label={`Download ${file.path}`}>
              <Download size={15}/> Download
            </button>
          </li>)}
        </ul> : <small>No files changed.</small>}
      </section>}
    </div>
  </div>
}
