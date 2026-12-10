import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createModel, validateModel } from '../lib/model-harness.mjs'
import { buildInDaytona } from '../lib/daytona-model.mjs'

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

test('Daytona builds and returns a binary GLB with the worker and cleans up the sandbox', async t => {
  const { Daytona } = await import('@daytona/sdk')
  const { mkdtemp, readFile, writeFile, unlink, rmdir } = await import('node:fs/promises')
  const { join } = await import('node:path')
  const { execFileSync } = await import('node:child_process')
  const cwd = await mkdtemp(join(process.cwd(), 'node_modules', '.supabots-daytona-'))
  const files = ['build-model.mjs', 'scene.json', 'model.glb']
  const original = Object.getOwnPropertyDescriptor(Daytona.prototype, 'v0')
  const previousKey = process.env.DAYTONA_API_KEY
  let closed = false

  process.env.DAYTONA_API_KEY = 'test-only'
  Object.defineProperty(Daytona.prototype, 'v0', { configurable: true, get() {
    return { create: async () => ({
      fs: {
        uploadFile: (contents, path) => writeFile(join(cwd, path), contents),
        downloadFile: path => readFile(join(cwd, path)),
      },
      process: { executeCommand: async (command, _cwd, env) => {
        assert.match(command, /^npm install .*three@\d+\.\d+\.\d+ && node build-model\.mjs$/)
        assert.deepEqual(env, {})
        execFileSync(process.execPath, ['build-model.mjs'], { cwd, env })
        return { exitCode: 0 }
      } },
      delete: async () => { closed = true },
    }) }
  } })
  t.after(async () => {
    Object.defineProperty(Daytona.prototype, 'v0', original)
    if (previousKey === undefined) delete process.env.DAYTONA_API_KEY
    else process.env.DAYTONA_API_KEY = previousKey
    await Promise.all(files.map(path => unlink(join(cwd, path)).catch(error => {
      if (error.code !== 'ENOENT') throw error
    })))
    await rmdir(cwd)
  })

  const binary = Buffer.from(await buildInDaytona(rover), 'base64')
  assert.equal(binary.toString('ascii', 0, 4), 'glTF')
  const manifest = JSON.parse(binary.toString('utf8', 20, 20 + binary.readUInt32LE(12)))
  assert.equal(manifest.meshes.length, 1)
  assert.ok(manifest.nodes.some(node => node.name === 'Teal rover'))
  assert.equal(closed, true)
})
