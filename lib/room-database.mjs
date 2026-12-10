import { randomBytes } from 'node:crypto'

export function roomDatabase(request) {
  const authorization = request.headers.get('authorization')
  if (authorization && (authorization.length > 8192 || !/^Bearer [\w.-]+$/i.test(authorization))) return null

  const guest = request.cookies.get('sb_guest')?.value
  const knownGuest = /^[a-f0-9]{64}$/.test(guest ?? '')
  const token = knownGuest ? guest : randomBytes(32).toString('hex')
  const headers = {
    apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    'Content-Type': 'application/json',
  }
  if (authorization) headers.Authorization = authorization

  function rpc(guestFunction, accountFunction, body, timeout) {
    return fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/${authorization ? accountFunction : guestFunction}`, {
      method: 'POST', headers, cache: 'no-store', signal: AbortSignal.timeout(timeout),
      body: JSON.stringify(authorization ? body : { t: token, ...body }),
    })
  }

  return {
    token,
    knownIdentity: !!authorization || knownGuest,
    setGuestCookie: !authorization && !knownGuest,
    room: (r, op, d = {}, timeout = 12500) => rpc('sb_play', 'sb_account_play', { r, op, d }, timeout),
    startRoom: (r, d) => rpc('sb_start_room', 'sb_account_start_room', { r, d }, 12500),
    createAgent: (r, d) => rpc('sb_create_agent', 'sb_account_create_agent', { r, d }, 12500),
    updateAgent: (r, d) => rpc('sb_update_agent', 'sb_account_update_agent', { r, d }, 12500),
    deleteAgent: (r, target) => rpc('sb_delete_agent', 'sb_account_delete_agent', { r, target }, 12500),
    manageRoom: (r, op, d) => rpc('sb_manage_room', 'sb_account_manage_room', { r, op, d }, 12500),
    budget: (r, units) => rpc('sb_budget', 'sb_account_budget', { r, units }, 4000),
    voice: (r, d) => rpc('sb_voice_call', 'sb_account_voice_call', { r, d }, 4000),
    agentSkills: (r, target, skill, enabled) => rpc('sb_set_agent_skill', 'sb_account_set_agent_skill', { r, target, skill, enabled }, 12500),
  }
}
