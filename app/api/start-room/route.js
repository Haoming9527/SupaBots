import { randomBytes } from 'node:crypto'
import { NextResponse } from 'next/server'
import { roomDatabase } from '../../../lib/room-database.mjs'

export const runtime = 'nodejs'

const headers = { 'Cache-Control': 'private, no-store' }

function failure(error, status) {
  return NextResponse.json({ error }, { status, headers })
}

export async function POST(request) {
  const origin = request.headers.get('origin')
  if (origin) {
    try {
      if (new URL(origin).host !== request.headers.get('host')) return failure('Invalid origin.', 403)
    } catch {
      return failure('Invalid origin.', 403)
    }
  }
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') || '')) {
    return failure('Use JSON.', 415)
  }
  const text = await request.text().catch(() => null)
  if (text === null || text.length > 1000) return failure('Invalid request.', 400)

  let payload
  try { payload = JSON.parse(text) } catch { return failure('Invalid JSON.', 400) }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return failure('Invalid request.', 400)
  if (payload.owner != null && typeof payload.owner !== 'string') return failure('Enter your name.', 400)
  const owner = (payload.owner || '').trim().slice(0, 32)

  const database = roomDatabase(request)
  if (!database) return failure('Sign in again to continue.', 401)
  const room = randomBytes(12).toString('hex')
  try {
    const response = await database.startRoom(room, { owner })
    if (response.status === 401 || response.status === 403) return failure('Sign in again to continue.', 401)
    const data = await response.json()
    if (!response.ok) {
      if (data?.code === 'P0001') return failure(data.message, 400)
      return failure('Could not start a room. Please retry.', 503)
    }
    if (data?.room !== room) return failure('Could not start a room. Please retry.', 503)

    const result = NextResponse.json({ room }, { status: 201, headers })
    if (database.setGuestCookie) {
      result.cookies.set('sb_guest', database.token, {
        path: '/', httpOnly: true, sameSite: 'lax', secure: process.env.VERCEL === '1', maxAge: 2592000,
      })
    }
    return result
  } catch {
    return failure('Could not start a room. Please retry.', 503)
  }
}
