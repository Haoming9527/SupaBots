import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { buildModel } from '../lib/model-geometry.mjs'

export function showModel(container, model) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  const { group, size, dispose } = buildModel(model, THREE, RoundedBoxGeometry)
  const scene = new THREE.Scene()
  scene.add(group)
  scene.add(new THREE.HemisphereLight(0xe9fff8, 0x7890a9, 2.4))
  const key = new THREE.DirectionalLight(0xffeed7, 3.2)
  key.position.set(4, 8, 5)
  const rim = new THREE.DirectionalLight(0x8fd9ff, 2.1)
  rim.position.set(-4, 3, -5)
  scene.add(key, rim)

  const target = new THREE.Vector3(0, size.y / 2, 0)
  const radius = size.length() / 2
  const camera = new THREE.PerspectiveCamera(34, 1, Math.max(0.001, radius / 100), radius * 40)
  const grid = new THREE.GridHelper(radius * 4, 16, 0x46645a, 0x293c34)
  grid.position.y = -radius * 0.004
  scene.add(grid)

  const canvas = renderer.domElement
  canvas.setAttribute('aria-label', `Interactive preview of ${model.title}`)
  canvas.tabIndex = 0
  container.append(canvas)
  const controls = new OrbitControls(camera, canvas)
  controls.target.copy(target)
  controls.minDistance = radius * 0.6
  controls.maxDistance = radius * 15
  controls.listenToKeyEvents(canvas)
  const render = () => renderer.render(scene, camera)
  controls.addEventListener('change', render)
  const initialDirection = new THREE.Vector3(0.6, 0.35, 1).normalize()
  let framed = false
  const resize = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = container
    if (!width || !height) return
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    if (!framed) {
      const halfFov = THREE.MathUtils.degToRad(camera.fov / 2)
      const distance = radius / Math.sin(Math.atan(Math.tan(halfFov) * Math.min(camera.aspect, 1)))
      camera.position.copy(target).addScaledVector(initialDirection, distance * 1.13)
      controls.update()
      framed = true
    }
    render()
  })
  resize.observe(container)

  return () => {
    resize.disconnect()
    controls.dispose()
    grid.dispose()
    dispose()
    renderer.dispose()
    renderer.forceContextLoss()
    canvas.remove()
  }
}

export async function exportModel(model) {
  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js')
  const { group, dispose } = buildModel(model, THREE, RoundedBoxGeometry)
  try {
    const buffer = await new GLTFExporter().parseAsync(group, { binary: true })
    return new Blob([buffer], { type: 'model/gltf-binary' })
  } finally {
    dispose()
  }
}
