import { createClient } from '@supabase/supabase-js'

let client

export function browserSupabase() {
  client ??= createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  )
  return client
}

export async function accountHeaders(accountId) {
  if (!accountId) return {}
  const { data: { session }, error } = await browserSupabase().auth.getSession()
  if (error || session?.user.id !== accountId) throw new Error('Sign in again to continue.')
  return { Authorization: `Bearer ${session.access_token}` }
}
