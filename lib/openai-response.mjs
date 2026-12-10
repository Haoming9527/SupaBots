function useGateway() {
  return !process.env.OPENAI_API_KEY && process.env.VERCEL === '1' && process.env.SUPABOTS_GATEWAY !== 'off'
}

export function openAIConfigured() {
  return Boolean(process.env.OPENAI_API_KEY || useGateway())
}

export async function requestOpenAI(body, timeout) {
  const gateway = useGateway()
  const key = gateway ? await (await import('@vercel/oidc')).getVercelOidcToken() : process.env.OPENAI_API_KEY
  if (!key) return null
  const model = process.env.OPENAI_MODEL || 'gpt-6.2-sol'
  const reasoning = /^gpt-6(?:\.|-)/.test(model)

  const response = await fetch(gateway ? 'https://ai-gateway.vercel.sh/v1/responses' : 'https://api.openai.com/v1/responses', {
    method: 'POST',
    signal: AbortSignal.timeout(timeout),
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      store: false,
      ...body,
      model: gateway ? `openai/${model}` : model,
      ...(reasoning ? { reasoning: { effort: 'low' }, max_output_tokens: Math.max(body.max_output_tokens, 1400) } : {}),
    }),
  })
  if (!response.ok) {
    console.warn('Model provider returned status', response.status)
    return null
  }
  return response.json()
}
