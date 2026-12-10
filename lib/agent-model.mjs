import { createOpenAI } from '@ai-sdk/openai'
import { openAIConfigured } from './openai-response.mjs'

export function agentModel() {
  if (!openAIConfigured()) return null
  const name = process.env.OPENAI_MODEL || 'gpt-6.2-sol'
  const apiKey = process.env.OPENAI_API_KEY?.trim()
  return apiKey ? createOpenAI({ apiKey }).responses(name) : `openai/${name}`
}
