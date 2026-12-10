import { isAgentSkill } from '../../../lib/agent-skills.mjs'
import { roomDatabase } from '../../../lib/room-database.mjs'

export const runtime = 'nodejs'

const roomSlug = /^[a-z0-9-]{3,48}$/
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const maxBodyLength = 1000

function reply(body, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request) {
  const origin = request.headers.get('origin')
  if (origin && origin !== new URL(request.url).origin) return reply({ error: 'Use the room on its original site.' }, 403)
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return reply({ error: 'Expected JSON.' }, 415)
  }

  const database = roomDatabase(request)
  if (!database?.knownIdentity) return reply({ error: 'Join the room before changing agent skills.' }, 401)
  if (Number(request.headers.get('content-length')) > maxBodyLength) return reply({ error: 'Request too large.' }, 413)

  let payload
  try {
    const body = await request.text()
    if (body.length > maxBodyLength) return reply({ error: 'Request too large.' }, 413)
    payload = JSON.parse(body)
  } catch {
    return reply({ error: 'Invalid JSON request.' }, 400)
  }

  const { room, target, skill, enabled } = payload ?? {}
  if (typeof room !== 'string' || !roomSlug.test(room) || typeof target !== 'string' || !uuid.test(target)
    || !isAgentSkill(skill) || typeof enabled !== 'boolean') {
    return reply({ error: 'Choose a room agent and a supported skill.' }, 400)
  }

  try {
    const response = await database.agentSkills(room, target.toLowerCase(), skill, enabled)
    const data = await response.json().catch(() => null)
    if (data?.code === '42501') return reply({ error: 'Only the agent’s owner can change its skills in this room.' }, 403)
    if (response.status === 401) return reply({ error: 'Sign in again or rejoin the room.' }, 401)
    if (response.ok && Array.isArray(data?.skills) && data.skills.every(isAgentSkill)) {
      return reply({ skills: data.skills })
    }
  } catch {
    // Report connection and database failures without exposing private room details.
  }
  return reply({ error: 'Agent skills are unavailable. Try again in a moment.' }, 503)
}
