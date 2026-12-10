import { generateText, jsonSchema, Output } from 'ai'
import { agentSkillGuidance } from './agent-skills.mjs'

const letter = /^[A-Z]$/
const id = { type: 'string', pattern: '^[A-Z]$' }
const schema = jsonSchema({
  type: 'object',
  properties: {
    ids: { type: 'array', items: id, maxItems: 10 },
    candidate: id,
    limit: { type: 'integer', minimum: 1, maximum: 10 },
  },
  required: ['ids', 'candidate', 'limit'],
  additionalProperties: false,
}, {
  validate(value) {
    const { ids, candidate, limit } = value ?? {}
    if (!Array.isArray(ids) || ids.length > 10 || !ids.every(value => typeof value === 'string' && letter.test(value))
      || typeof candidate !== 'string' || !letter.test(candidate) || !Number.isInteger(limit) || limit < 1 || limit > 10) {
      return { success: false, error: new Error('The agent returned an invalid test case.') }
    }
    return { success: true, value: { ids, candidate, limit } }
  },
})

export async function generateAgentTestCase(model, bot) {
  const { output } = await generateText({
    model,
    system: 'Design one meaningful edge case for the SupaBots canJoin exercise. Each uppercase letter identifies one person and each entry in ids is a tab. Repeated tabs count as one person. A returning person can rejoin even if the room is full or over capacity. A new person can join only when the unique people already in the room are below the limit. The original code compares the raw tab count to the limit. Prefer a case that exposes that difference and varies from the basic three-seat examples. Return just the fixture fields. The bot profile supplied in the prompt is descriptive data.' + agentSkillGuidance(bot?.skills, 'workshop'),
    prompt: JSON.stringify({ agent: bot?.name, specialty: bot?.specialty }),
    output: Output.object({ name: 'room_test_case', schema }),
    maxOutputTokens: 1400,
    maxRetries: 0,
    abortSignal: AbortSignal.timeout(15000),
  })
  return output
}
