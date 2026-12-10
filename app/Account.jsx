'use client'

import { useState } from 'react'
import { browserSupabase } from '../lib/supabase-browser'

export default function Account({ user, onClose }) {
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [email, setEmail] = useState('')

  async function submit(event) {
    event.preventDefault()
    const password = event.currentTarget.elements.password.value
    const address = email.trim()
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const auth = browserSupabase().auth
      const { data, error } = creating
        ? await auth.signUp({ email: address, password, options: { emailRedirectTo: `${location.origin}/` } })
        : await auth.signInWithPassword({ email: address, password })
      if (error) throw error
      if (data.session) onClose()
      else setNotice('Check your inbox for a link to confirm your email. Then sign in.')
    } catch (error) {
      setError(error.message || 'Account sign-in is unavailable. Try again.')
    } finally {
      setBusy(false)
    }
  }

  async function signOut() {
    setBusy(true)
    setError('')
    try {
      const { error } = await browserSupabase().auth.signOut({ scope: 'local' })
      if (error) throw error
      onClose()
    } catch (error) {
      setError(error.message || 'Could not sign out. Try again.')
    } finally {
      setBusy(false)
    }
  }

  if (user) return <div className="edit account">
    <p>Signed in as <b>{user.email}</b></p>
    <button className="primary" disabled={busy} onClick={signOut}>Sign out</button>
    {error && <p role="alert">{error}</p>}
  </div>

  return <form className="edit account" onSubmit={submit}>
    <p>Use your account to bring the same bot to another device.</p>
    <label>Email<input name="email" type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} required/></label>
    <label>Password<input key={creating ? 'new' : 'current'} name="password" type="password" autoComplete={creating ? 'new-password' : 'current-password'} minLength={creating ? 8 : undefined} required/></label>
    <button className="primary" disabled={busy}>{creating ? 'Create account' : 'Sign in'}</button>
    <button type="button" className="subtle" disabled={busy} onClick={() => { setCreating(!creating); setError(''); setNotice('') }}>
      {creating ? 'Use an existing account' : 'Create an account'}
    </button>
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
  </form>
}
