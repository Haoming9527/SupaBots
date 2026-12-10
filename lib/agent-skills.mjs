// Design guidance adapted from Impeccable 4.13.1 by Paul Bakaus (Apache-2.0).
// https://github.com/pbakaus/impeccable/blob/e9580eac6f83f6b290ad8b5e90d853cbbfce2c23/.agents/skills/impeccable/reference/craft-floor.md
const guidance = {
  impeccable: {
    chat: 'For design requests, honor the user’s visual brief. Identify the primary task and give one specific improvement to hierarchy, spacing, readability, or interaction feedback. Suggest checking contrast, focus and layout at relevant sizes. Base critiques on evidence provided by the user.',
    model: 'For visual design, honor the brief and make the object’s purpose immediately legible. Establish one focal feature, use consistent proportions and a restrained palette, and make the silhouette readable from multiple views. Add supporting details only when they clarify the design.',
    workshop: 'When explaining behavior, lead with the effect on the room participant and use their terminology. Keep the hierarchy clear, highlight an observable edge case, and honor the requested output format.',
  },
}

export function isAgentSkill(skill) {
  return typeof skill === 'string' && Object.hasOwn(guidance, skill)
}

export function agentSkillGuidance(skills, context) {
  if (!Array.isArray(skills)) return ''
  const enabled = Object.keys(guidance).filter(skill => skills.includes(skill))
  if (!enabled.length) return ''
  return `\n${enabled.map(skill => guidance[skill][context]).join('\n')}`
}
