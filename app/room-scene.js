import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { createBotModel } from './bot-model'

const homes = [[0.35, 0.9], [-3.48, 0.6], [3.6, 0.45], [-2.9, 2.72], [2.96, 2.74], [-0.12, 2.74]]
const stations = {
  diagnose: [-2.45, -1.55],
  code: [0.3, -0.48],
  test: [3.6, -1.37],
  review: [0.55, 1.22],
}
const expressions = { diagnose: 'thinking', code: 'coding', test: 'testing', review: 'thinking', working: 'coding', done: 'celebrating', speaking: 'happy' }
const stationColors = { diagnose: 0x9ac4f3, code: 0x6cf5bc, test: 0xffc489, review: 0xc9b6ff, speaking: 0x7bdef4, done: 0x7ff8a8 }
const consoleMessages = {
  diagnose: ['Debug console', 'Inspecting room capacity'],
  code: ['Code editor', 'Editing canJoin.js'],
  test: ['Test bench', 'Running room checks'],
  review: ['Review console', 'Reading the test results'],
  working: ['Workspace', 'Starting the run'],
  done: ['Workspace', 'Run complete'],
  speaking: ['Voice', 'Voice session active'],
  idle: ['Workspace', 'Ready for input'],
}
const neutralPointer = { x: 0, y: 0 }

function disposeObjects(root) {
  const resources = new Set()
  root.traverse(object => {
    if (object.geometry) resources.add(object.geometry)
    if (object.material) {
      resources.add(object.material)
      if (object.material.map) resources.add(object.material.map)
    }
  })
  for (const resource of resources) resource.dispose()
}

function panelTexture(palette, content) {
  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = 320
  const context = canvas.getContext('2d')
  if (!context) return null
  const screen = context.createLinearGradient(0, 0, 640, 320)
  screen.addColorStop(0, '#132a3c')
  screen.addColorStop(1, '#09151f')
  context.fillStyle = screen
  context.fillRect(0, 0, 640, 320)
  context.fillStyle = '#243c4f'
  context.fillRect(0, 0, 640, 51)
  context.font = '600 24px Consolas, monospace'
  context.fillStyle = palette
  context.fillText(content[0], 24, 35)
  context.font = '400 21px Consolas, monospace'
  for (let i = 1; i < content.length; i++) {
    context.fillStyle = i === 2 ? palette : '#aec3d2'
    context.fillText(content[i], 24, 53 + i * 32)
  }
  context.strokeStyle = '#4b6573'
  context.beginPath()
  context.moveTo(24, 282)
  context.lineTo(616, 282)
  context.stroke()
  context.fillStyle = palette
  context.fillRect(24, 297, 36, 4)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function createWorkshop(scene) {
  const structure = new THREE.Group()
  scene.add(structure)
  const boxGeometry = new THREE.BoxGeometry()
  const materials = {
    foundation: new THREE.MeshStandardMaterial({ color: 0x24384d, roughness: 0.88 }),
    wall: new THREE.MeshStandardMaterial({ color: 0x344c61, roughness: 0.8 }),
    trim: new THREE.MeshStandardMaterial({ color: 0x526d82, roughness: 0.55, metalness: 0.22 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x7392a6, roughness: 0.62, metalness: 0.16 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x122435, roughness: 0.75 }),
    floor: new THREE.MeshStandardMaterial({ color: 0x475e6d, roughness: 0.87 }),
    floorAlternate: new THREE.MeshStandardMaterial({ color: 0x3e5667, roughness: 0.88 }),
    surface: new THREE.MeshStandardMaterial({ color: 0x1d3849, roughness: 0.58 }),
    sky: new THREE.MeshBasicMaterial({ color: 0x31536b }),
    horizon: new THREE.MeshBasicMaterial({ color: 0x446f86 }),
    mint: new THREE.MeshBasicMaterial({ color: 0x75efc0, toneMapped: false }),
    amber: new THREE.MeshBasicMaterial({ color: 0xf6bc79, toneMapped: false }),
  }

  function box(material, width, height, depth, x, y, z) {
    const mesh = new THREE.Mesh(boxGeometry, materials[material])
    mesh.position.set(x, y, z)
    mesh.scale.set(width, height, depth)
    mesh.castShadow = height > 0.14
    mesh.receiveShadow = true
    structure.add(mesh)
    return mesh
  }

  function display(x, y, z, width, height, lines, palette) {
    box('trim', width + 0.18, height + 0.18, 0.12, x, y, z - 0.06)
    const texture = panelTexture(palette, lines)
    const material = new THREE.MeshBasicMaterial({ map: texture, color: texture ? 0xffffff : 0x18394b, toneMapped: false })
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material)
    screen.position.set(x, y, z + 0.02)
    structure.add(screen)
    return screen
  }

  box('foundation', 11.7, 0.48, 8.45, 0, -0.34, -0.13)
  box('trim', 11.78, 0.13, 8.52, 0, -0.15, -0.13)
  box('dark', 11.57, 0.06, 8.34, 0, -0.057, -0.13)
  for (let row = 0; row < 4; row++) {
    for (let column = 0; column < 5; column++) {
      const material = (row + column) % 2 ? 'floorAlternate' : 'floor'
      box(material, 2.27, 0.06, 2.01, (column - 2) * 2.31, -0.02, (row - 1.5) * 2.06 - 0.13)
    }
  }
  box('mint', 11.03, 0.075, 0.022, 0, -0.16, 4.14)
  box('mint', 0.022, 0.075, 7.65, 5.9, -0.16, -0.02)
  for (const x of [-5.34, 5.35]) {
    for (let i = 0; i < 5; i++) box('amber', 0.12, 0.009, 0.045, x, 0.017, 3.18 + i * 0.16)
  }

  box('wall', 11.6, 3.72, 0.26, 0, 1.85, -4.16)
  box('wall', 0.24, 3.52, 4.5, -5.7, 1.74, -1.96)
  box('dark', 11.46, 0.49, 0.16, 0, 0.31, -3.98)
  box('dark', 0.17, 0.49, 4.42, -5.52, 0.31, -1.97)
  box('trim', 11.77, 0.22, 0.65, 0, 3.75, -3.96)
  box('trim', 0.42, 0.22, 4.61, -5.58, 3.55, -1.95)
  box('mint', 9.9, 0.033, 0.014, 0, 3.64, -3.62)
  for (const x of [-5.62, -0.34, 5.6]) box('trim', 0.17, 3.58, 0.43, x, 1.79, -4.02)
  box('steel', 0.19, 3.62, 0.18, -5.62, 1.8, 0.3)

  box('dark', 4.95, 2.14, 0.14, 2.63, 2.35, -3.96)
  box('sky', 4.69, 1.88, 0.024, 2.63, 2.35, -3.87)
  box('horizon', 4.69, 0.61, 0.03, 2.63, 1.72, -3.85)
  const skyline = [[-2.17, 0.22], [-1.8, 0.38], [-1.32, 0.27], [-0.78, 0.6], [-0.22, 0.43], [0.2, 0.30], [0.61, 0.45], [1.02, 0.3], [1.55, 0.52], [1.96, 0.26]]
  for (const [x, height] of skyline) {
    box('surface', 0.28, height, 0.025, 2.63 + x, 1.42 + height / 2, -3.81)
  }
  for (const x of [1.83, 3.4, 5.03]) box('trim', 0.065, 1.94, 0.1, x, 2.35, -3.80)
  box('trim', 4.94, 0.08, 0.24, 2.62, 1.39, -3.82)

  const console = display(-2.83, 2.38, -3.78, 3.88, 1.96, [
    'canJoin.js',
    'function canJoin(ids, candidate, limit) {',
    '  return ids.length < limit',
    '}',
  ], '#81f0bf')
  box('trim', 4.1, 0.12, 0.64, -2.83, 1.32, -3.72)
  box('mint', 1.65, 0.04, 0.024, -2.83, 1.31, -3.39)
  for (let i = 0; i < 8; i++) box('dark', 0.07, 0.12, 0.22, -5.53, 2.78, -2.97 + i * 0.32)

  function bench(x, z, width, frontMaterial) {
    box('trim', width, 0.1, 0.89, x, 0.94, z)
    box('surface', width - 0.11, 0.18, 0.81, x, 0.83, z)
    for (const side of [-1, 1]) box('dark', 0.26, 0.79, 0.68, x + side * (width / 2 - 0.23), 0.4, z)
    box(frontMaterial, width - 0.28, 0.023, 0.019, x, 0.826, z + 0.421)
  }

  bench(0.43, -1.92, 2.65, 'mint')
  box('steel', 0.14, 0.36, 0.17, 0.43, 1.13, -2.08)
  const deskScreen = display(0.43, 1.54, -2.02, 1.34, 0.67, ['Workspace', 'Ready for input'], '#81f0bf')
  box('dark', 0.64, 0.05, 0.23, 0.43, 1.017, -1.67)
  box('amber', 0.08, 0.023, 0.08, 1.42, 1.02, -1.73)

  bench(3.84, -2.84, 2.62, 'amber')
  for (const [index, x] of [3.14, 3.86, 4.58].entries()) {
    box('dark', 0.52, 0.52, 0.66, x, 1.24, -2.91)
    box(index === 1 ? 'mint' : 'amber', 0.3, 0.037, 0.018, x, 1.35, -2.57)
    box('steel', 0.18, 0.045, 0.012, x, 1.16, -2.57)
  }

  box('dark', 1.18, 0.98, 1.24, -4.76, 0.51, -2.28)
  box('steel', 1.26, 0.11, 1.31, -4.76, 1.05, -2.28)
  for (let i = 0; i < 3; i++) box('trim', 0.72, 0.07, 0.025, -4.76, 0.34 + i * 0.23, -1.65)
  box('amber', 0.14, 0.04, 0.026, -4.36, 0.88, -1.64)

  box('trim', 0.18, 0.1, 2.48, 5.58, 0.76, -2.29)
  for (const z of [-3.45, -2.29, -1.13]) box('steel', 0.14, 0.79, 0.14, 5.58, 0.4, z)
  box('amber', 0.023, 0.045, 2.3, 5.68, 0.76, -2.29)

  let consoleMood = 'idle'
  function setConsoleMood(mood) {
    if (mood === consoleMood) return
    const color = `#${(stationColors[mood] || 0x81f0bf).toString(16)}`
    const texture = panelTexture(color, consoleMessages[mood] || consoleMessages.idle)
    deskScreen.material.map?.dispose()
    deskScreen.material.map = texture
    deskScreen.material.needsUpdate = true
    consoleMood = mood
  }

  return { structure, setConsoleMood, workTargets: [console, deskScreen] }
}

function makeAgent(scene, id) {
  const root = new THREE.Group()
  const { bot, pose } = createBotModel()
  bot.traverse(part => { if (part.isMesh) part.castShadow = true })
  const body = new THREE.Group()
  const stand = new THREE.Group()
  stand.add(bot)
  stand.position.y = 1.12
  body.add(stand)
  root.add(body)
  const ringMaterial = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.65, depthWrite: false, toneMapped: false })
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.76, 0.793, 52), ringMaterial)
  ring.rotation.x = -Math.PI / 2
  ring.position.y = 0.027
  root.add(ring)
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.57, 30), new THREE.MeshBasicMaterial({ color: 0x0c1925, transparent: true, opacity: 0.27, depthWrite: false }))
  shadow.rotation.x = -Math.PI / 2
  shadow.scale.y = 0.58
  shadow.position.y = 0.021
  root.add(shadow)
  const hit = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.38, 1.22), new THREE.MeshBasicMaterial({ visible: false }))
  hit.position.y = 1.18
  hit.userData.agentId = id
  body.add(hit)
  scene.add(root)
  return { root, body, pose, hit, ring, home: new THREE.Vector2(), appearance: null, heading: 0.36, slot: 0 }
}

export function mountRoomScene(container, { onSelect, onWork, onReady } = {}) {
  let renderer
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  } catch {
    onReady?.(false)
    return null
  }
  const canvas = renderer.domElement
  canvas.className = 'room-webgl'
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;cursor:grab'
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '3D room. Drag or use the arrow keys to orbit. Use plus and minus to zoom.')
  container.append(canvas)
  renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 1.7))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.27
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x0a1320)
  scene.add(new THREE.HemisphereLight(0xe5f6ff, 0x516675, 2.05))
  const key = new THREE.DirectionalLight(0xfff2dc, 2.65)
  key.position.set(1.6, 10, 6)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.camera.left = key.shadow.camera.bottom = -8
  key.shadow.camera.right = key.shadow.camera.top = 8
  key.shadow.camera.far = 22
  key.shadow.normalBias = 0.026
  key.shadow.bias = -0.00015
  scene.add(key)
  const fill = new THREE.DirectionalLight(0xa3dfff, 1.45)
  fill.position.set(-4, 5, -6)
  scene.add(fill)

  const camera = new THREE.PerspectiveCamera(38, 1, 0.18, 112)
  camera.position.set(12, 9, 17)
  const controls = new OrbitControls(camera, canvas)
  const target = new THREE.Vector3(0, 1.25, -0.1)
  controls.target.copy(target)
  controls.enablePan = false
  controls.rotateSpeed = 0.65
  controls.minAzimuthAngle = -0.26
  controls.maxAzimuthAngle = 1.06
  controls.minPolarAngle = 0.54
  controls.maxPolarAngle = 1.25
  controls.minDistance = 7

  const { structure, setConsoleMood, workTargets } = createWorkshop(scene)
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const agents = new Map()
  const pick = new THREE.Raycaster()
  const location = new THREE.Vector2()
  const initialDirection = new THREE.Vector3(0.51, 0.43, 0.84).normalize()
  let frame = 0
  let previous = 0
  let readiness = null
  let down = null
  let lost = false
  let disposed = false
  let dirty = true

  function report(ready) {
    if (readiness !== ready) onReady?.(ready)
    readiness = ready
  }

  function schedule() {
    if (!frame && !lost && !disposed && !document.hidden) frame = requestAnimationFrame(draw)
  }

  function invalidate() {
    dirty = true
    schedule()
  }

  function moveAgents(time, delta) {
    for (const agent of agents.values()) {
      const appearance = agent.appearance
      const phase = stations[appearance.mood]
      const clock = time / 1000 + agent.slot * 1.6
      const movingIdle = appearance.mood === 'idle' && agents.size < 4
      const idleOffset = movingIdle && !motion.matches ? Math.sin(clock * 0.54) : 0
      const x = phase ? phase[0] + agent.home.x * 0.19 : agent.home.x + idleOffset * 0.52
      const z = phase ? phase[1] + agent.home.y * 0.17 : agent.home.y + idleOffset * 0.42
      const dx = x - agent.root.position.x
      const dz = z - agent.root.position.z
      const distance = Math.hypot(dx, dz)
      const walking = !motion.matches && distance > 0.035
      if (motion.matches || distance <= 0.035) {
        agent.root.position.set(x, 0, z)
      } else {
        const pace = Math.min(1, delta * (phase ? 2.7 : 1.3) / distance)
        agent.root.position.x += dx * pace
        agent.root.position.z += dz * pace
      }
      const direction = walking && distance > 0.13 ? Math.atan2(dx, dz) : phase ? 0.75 : 0.35
      const turn = Math.atan2(Math.sin(direction - agent.heading), Math.cos(direction - agent.heading))
      agent.heading += turn * (motion.matches ? 1 : Math.min(1, delta * 6))
      agent.body.rotation.y = agent.heading
      agent.pose({ ...appearance, mood: walking ? 'walking' : expressions[appearance.mood] || 'idle', seed: appearance.id }, time, !motion.matches, neutralPointer)
    }
  }

  function draw(time) {
    frame = 0
    if (!container.clientWidth || !container.clientHeight || lost || disposed) return
    if (!dirty && time - previous < 32) {
      schedule()
      return
    }
    const delta = Math.min(0.07, previous ? (time - previous) / 1000 : 0.035)
    previous = time
    dirty = false
    moveAgents(time, delta)
    renderer.render(scene, camera)
    report(true)
    if (!motion.matches && agents.size) schedule()
  }

  function resetView() {
    const width = container.clientWidth
    const height = container.clientHeight
    if (!width || !height) return
    const aspect = width / height
    const backward = initialDirection
    const right = new THREE.Vector3(0, 1, 0).cross(backward).normalize()
    const up = new THREE.Vector3().crossVectors(backward, right)
    const halfFov = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    let fit = 0
    for (const x of [-5.92, 5.92]) for (const y of [-0.6, 3.88]) for (const z of [-4.4, 4.19]) {
      // The front of the room is open above the floor.
      if (y > 0 && z > 0) continue
      const corner = new THREE.Vector3(x, y, z).sub(target)
      const distance = corner.dot(backward) + Math.max(Math.abs(corner.dot(right)) / (halfFov * aspect), Math.abs(corner.dot(up)) / halfFov)
      fit = Math.max(fit, distance)
    }
    const distance = fit * (aspect < 0.85 ? 1.12 : 1.08)
    controls.target.copy(target)
    controls.maxDistance = Math.max(39, distance * 1.5)
    camera.position.copy(target).addScaledVector(backward, distance)
    controls.update()
    invalidate()
  }

  let previousAspect = 0
  const size = new ResizeObserver(() => {
    const width = container.clientWidth
    const height = container.clientHeight
    if (!width || !height) return
    renderer.setSize(width, height, false)
    const aspect = width / height
    camera.aspect = aspect
    camera.updateProjectionMatrix()
    if (!previousAspect || Math.abs(aspect - previousAspect) > 0.15) {
      previousAspect = aspect
      resetView()
    } else invalidate()
  })
  size.observe(container)

  function pointerDown(event) {
    if (down || event.button !== 0 || !event.isPrimary) { down = null; return }
    down = { x: event.clientX, y: event.clientY, id: event.pointerId }
  }

  function objectAt(event) {
    const bounds = canvas.getBoundingClientRect()
    location.set(2 * (event.clientX - bounds.left) / bounds.width - 1, 1 - 2 * (event.clientY - bounds.top) / bounds.height)
    pick.setFromCamera(location, camera)
    const targets = [...agents.values()].map(agent => agent.hit).concat(workTargets)
    return pick.intersectObjects(targets, false)[0]?.object
  }

  function pointerMove(event) {
    if (lost || event.pointerType !== 'mouse') return
    canvas.style.cursor = down ? 'grabbing' : objectAt(event) ? 'pointer' : 'grab'
  }

  function pointerUp(event) {
    const start = down
    down = null
    pointerMove(event)
    if (lost || !start || start.id !== event.pointerId || Math.hypot(start.x - event.clientX, start.y - event.clientY) > 7) return
    const object = objectAt(event)
    if (!object) return
    const id = object.userData.agentId
    if (id !== undefined) onSelect?.(id)
    else onWork?.()
  }

  function keyOrbit(event) {
    const offset = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target))
    switch (event.key) {
      case 'ArrowLeft': offset.theta -= 0.12; break
      case 'ArrowRight': offset.theta += 0.12; break
      case 'ArrowUp': offset.phi -= 0.09; break
      case 'ArrowDown': offset.phi += 0.09; break
      case '+': case '=': offset.radius *= 0.9; break
      case '-': offset.radius /= 0.9; break
      default: return
    }
    event.preventDefault()
    camera.position.setFromSpherical(offset).add(controls.target)
    controls.update()
  }

  function contextLost(event) {
    event.preventDefault()
    lost = true
    report(false)
  }

  function contextRestored() {
    lost = false
    invalidate()
  }

  function clearPointer() { down = null }
  controls.addEventListener('change', invalidate)
  motion.addEventListener('change', invalidate)
  document.addEventListener('visibilitychange', invalidate)
  canvas.addEventListener('pointerdown', pointerDown)
  canvas.addEventListener('pointermove', pointerMove)
  canvas.addEventListener('pointerup', pointerUp)
  canvas.addEventListener('pointercancel', clearPointer)
  canvas.addEventListener('keydown', keyOrbit)
  canvas.addEventListener('webglcontextlost', contextLost)
  canvas.addEventListener('webglcontextrestored', contextRestored)

  return {
    update({ agents: members, selectedId }) {
      const unique = [...new Map(members.map(member => [member.id, member])).values()]
      const visible = unique.slice(0, homes.length)
      if (!visible.some(member => member.id === selectedId)) {
        const selected = unique.find(member => member.id === selectedId)
        if (selected) visible[homes.length - 1] = selected
      }
      const visibleIds = new Set(visible.map(member => member.id))
      for (const [id, agent] of agents) if (!visibleIds.has(id)) {
        scene.remove(agent.root)
        disposeObjects(agent.root)
        agents.delete(id)
      }
      for (const [index, member] of visible.entries()) {
        let agent = agents.get(member.id)
        if (!agent) {
          agent = makeAgent(scene, member.id)
          agents.set(member.id, agent)
          agent.root.position.set(homes[index][0], 0, homes[index][1])
        }
        agent.slot = index
        agent.home.set(...homes[index])
        agent.appearance = { ...member, color: member.color || '#65f1ba', mood: member.mood || 'idle' }
        const selected = member.id === selectedId
        const working = Boolean(stations[agent.appearance.mood])
        agent.root.scale.setScalar(visible.length > 3 ? 0.83 : 1.06)
        agent.ring.material.color.set(stationColors[agent.appearance.mood] || agent.appearance.color)
        agent.ring.material.opacity = selected ? 1 : working ? 0.71 : 0.36
      }
      const selectedMood = agents.get(selectedId)?.appearance.mood
      const activeMood = visible.find(member => member.mood && member.mood !== 'idle')?.mood
      setConsoleMood(selectedMood && selectedMood !== 'idle' ? selectedMood : activeMood || 'idle')
      invalidate()
    },
    resetView,
    dispose() {
      disposed = true
      cancelAnimationFrame(frame)
      size.disconnect()
      controls.dispose()
      motion.removeEventListener('change', invalidate)
      document.removeEventListener('visibilitychange', invalidate)
      canvas.removeEventListener('pointerdown', pointerDown)
      canvas.removeEventListener('pointermove', pointerMove)
      canvas.removeEventListener('pointerup', pointerUp)
      canvas.removeEventListener('pointercancel', clearPointer)
      canvas.removeEventListener('keydown', keyOrbit)
      canvas.removeEventListener('webglcontextlost', contextLost)
      canvas.removeEventListener('webglcontextrestored', contextRestored)
      disposeObjects(structure)
      for (const agent of agents.values()) disposeObjects(agent.root)
      key.shadow.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    },
  }
}
