import { openWorkspace } from './daytona.mjs'
import { buildModel } from './model-geometry.mjs'

const worker = `const buildModel = (${buildModel.toString()});\n` + String.raw`
import { readFile, writeFile } from 'node:fs/promises'
import * as THREE from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// GLTFExporter uses this browser API to read the Blob that holds the binary scene.
globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then(result => {
      this.result = result
      this.onloadend?.()
    }).catch(() => { process.exitCode = 1 })
  }
}

const model = JSON.parse(await readFile('scene.json', 'utf8'))
const { group, dispose } = buildModel(model, THREE, RoundedBoxGeometry)
try {
  const binary = await new GLTFExporter().parseAsync(group, { binary: true })
  await writeFile('model.glb', Buffer.from(binary))
} finally {
  dispose()
}
`

const buildCommand = 'npm install --no-save --package-lock=false --no-audit --no-fund --ignore-scripts three@0.187.0 && node build-model.mjs'

export async function buildInDaytona(model) {
  const sandbox = await openWorkspace(worker, 'build-model.mjs')
  try {
    await sandbox.fs.uploadFile(Buffer.from(JSON.stringify(model)), 'scene.json', 6)
    const rendered = await sandbox.process.executeCommand(buildCommand, undefined, {}, 32)
    if (rendered.exitCode !== 0) throw Error('The Daytona model worker failed')

    const file = await sandbox.fs.downloadFile('model.glb', 10)
    if (file.length < 20 || file.length > 1500000 || file.toString('ascii', 0, 4) !== 'glTF'
      || file.readUInt32LE(4) !== 2 || file.readUInt32LE(8) !== file.length) {
      throw Error('The Daytona model worker returned an invalid GLB')
    }
    return file.toString('base64')
  } finally {
    await sandbox.delete(4, false).catch(() => {})
  }
}
