import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createModel, validateModel } from '../lib/model-harness.mjs'

const rover = {
  title: 'Teal rover',
  parts: [{ name: 'Body', shape: 'box', finish: 'satin', color: '#3ecf8e', position: [0, 1, 0], size: [2, 1, 1.5], rotation: [0, 0, 0] }],
}

test('the model validator rejects unrenderable or oversized parts and drops unused fields', () => {
  assert.deepEqual(validateModel({ ...rover, instructions: 'extra field' }), rover)
  for (const change of [{ shape: 'mesh-url' }, { color: 'red' }, { size: [2, 0, 1] }, { position: [0, Infinity, 0] }]) {
    assert.throws(() => validateModel({ ...rover, parts: [{ ...rover.parts[0], ...change }] }), /Part 1/)
  }
  assert.throws(() => validateModel({ ...rover, parts: Array(31).fill(rover.parts[0]) }), /30 parts/)
})

test('the 3D tool gets validation feedback and uses the valid retry', async t => {
  const originalKey = process.env.OPENAI_API_KEY
  process.env.OPENAI_API_KEY = 'test-only'
  t.after(() => {
    if (originalKey === undefined) delete process.env.OPENAI_API_KEY
    else process.env.OPENAI_API_KEY = originalKey
  })

  const requests = []
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    requests.push(JSON.parse(options.body))
    const model = requests.length === 1 ? { ...rover, parts: [] } : rover
    return { ok: true, json: async () => ({
      output: [{ type: 'function_call', name: 'submit_model', arguments: JSON.stringify(model) }],
    }) }
  })

  assert.deepEqual(await createModel({ prompt: 'Build a teal rover', bot: { name: 'Node' } }), rover)
  assert.equal(requests.length, 2)
  assert.deepEqual(requests[0].tools.map(tool => tool.name), ['submit_model'])
  assert.match(JSON.parse(requests[1].input).feedback, /1 to 30 parts/)
})
