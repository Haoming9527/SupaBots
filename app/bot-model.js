import * as THREE from 'three'

const activeMoods = new Set(['coding', 'thinking', 'testing'])
const happyMoods = new Set(['happy', 'celebrating'])
const modelSize = 384
const frameInterval = 1000 / 30

function makeScene() {
  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(-1.54, 1.54, 1.54, -1.54, 0.1, 15)
  camera.position.set(0, 0, 6)
  scene.add(new THREE.HemisphereLight(0xe1fff7, 0x627b90, 2.35))

  function light(color, intensity, x, y, z) {
    const source = new THREE.DirectionalLight(color, intensity)
    source.position.set(x, y, z)
    scene.add(source)
  }

  light(0xfff7e1, 3, -3, 5, 5)
  light(0x92d8ff, 2.5, 4, 1, -4)
  const { bot, pose } = createBotModel()
  scene.add(bot)
  return { camera, pose, scene }
}

export function createBotModel() {
  const bot = new THREE.Group()

  const enamel = new THREE.MeshPhysicalMaterial({ roughness: 0.29, metalness: 0.16, clearcoat: 0.7 })
  const metal = new THREE.MeshStandardMaterial({ color: 0xb4c8c9, roughness: 0.35, metalness: 0.36 })
  const joint = new THREE.MeshStandardMaterial({ color: 0x263b46, roughness: 0.65 })
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x0d1b27, roughness: 0.26, metalness: 0.15, clearcoat: 1 })
  const glow = new THREE.MeshBasicMaterial()
  const glint = new THREE.MeshBasicMaterial({ color: 0xe4fff9 })
  const pink = new THREE.MeshBasicMaterial({ color: 0xffa1b7 })
  const sphere = new THREE.SphereGeometry(1, 18, 12)

  function mesh(geometry, material, x, y, z, parent = bot) {
    const part = new THREE.Mesh(geometry, material)
    part.position.set(x, y, z)
    parent.add(part)
    return part
  }

  function oval(material, x, y, z, width, height, depth, parent = bot) {
    const part = mesh(sphere, material, x, y, z, parent)
    part.scale.set(width, height, depth)
    return part
  }

  function bevel(shape, depth, edge) {
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth, bevelThickness: edge, bevelSize: edge, bevelSegments: 4, curveSegments: 12,
    })
    geometry.translate(0, 0, -depth / 2)
    return geometry
  }

  function roundedPanel(width, height, radius, depth, edge) {
    const shape = new THREE.Shape()
    const x = width / 2, y = height / 2
    shape.moveTo(-x + radius, -y)
    shape.lineTo(x - radius, -y)
    shape.quadraticCurveTo(x, -y, x, -y + radius)
    shape.lineTo(x, y - radius)
    shape.quadraticCurveTo(x, y, x - radius, y)
    shape.lineTo(-x + radius, y)
    shape.quadraticCurveTo(-x, y, -x, y - radius)
    shape.lineTo(-x, -y + radius)
    shape.quadraticCurveTo(-x, -y, -x + radius, -y)
    return bevel(shape, depth, edge)
  }

  function tube(material, points, radius, parent = bot) {
    const curve = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point)))
    return mesh(new THREE.TubeGeometry(curve, 12, radius, 8, false), material, 0, 0, 0, parent)
  }

  const bolt = new THREE.Shape()
  bolt.moveTo(0.30, 1.11)
  bolt.quadraticCurveTo(0.46, 1.25, 0.41, 1.01)
  bolt.lineTo(0.28, 0.62)
  bolt.lineTo(0.65, 0.62)
  bolt.quadraticCurveTo(0.94, 0.62, 0.89, 0.33)
  bolt.lineTo(0.80, -0.17)
  bolt.quadraticCurveTo(0.78, -0.30, 0.64, -0.42)
  bolt.lineTo(-0.12, -1.09)
  bolt.quadraticCurveTo(-0.34, -1.28, -0.27, -1.00)
  bolt.lineTo(-0.14, -0.61)
  bolt.lineTo(-0.62, -0.61)
  bolt.quadraticCurveTo(-0.91, -0.61, -0.86, -0.33)
  bolt.lineTo(-0.77, 0.18)
  bolt.quadraticCurveTo(-0.74, 0.34, -0.62, 0.43)
  bolt.closePath()
  mesh(bevel(bolt, 0.43, 0.082), enamel, 0, 0, 0)
  mesh(roundedPanel(1.38, 0.65, 0.25, 0.065, 0.048), joint, 0, 0.048, 0.28)
  mesh(roundedPanel(1.29, 0.57, 0.22, 0.056, 0.034), glass, 0, 0.05, 0.34)

  tube(joint, [[-0.43, 0.52, -0.12], [-0.57, 0.76, -0.12], [-0.66, 1.05, -0.12]], 0.056)
  oval(enamel, -0.67, 1.10, -0.12, 0.16, 0.16, 0.16)
  oval(glow, -0.70, 1.14, -0.01, 0.067, 0.067, 0.067)

  const legs = [-1, 1].map(side => {
    const leg = new THREE.Group()
    bot.add(leg)
    const x = side === -1 ? -0.39 : 0.32
    tube(joint, [[x, -0.48, -0.08], [x + side * 0.06, -0.78, -0.07], [x + side * 0.08, -0.95, 0.02]], 0.078, leg)
    const shoe = oval(metal, x + side * 0.09, -1.00, 0.10, 0.23, 0.125, 0.28, leg)
    shoe.rotation.y = side * 0.22
    oval(joint, x + side * 0.09, -1.077, 0.09, 0.23, 0.049, 0.26, leg)
    return leg
  })

  const hands = [-1, 1].map(side => {
    const arm = new THREE.Group()
    arm.position.set(side * 0.69, -0.13, 0.02)
    bot.add(arm)
    tube(joint, [[0, 0, 0], [side * 0.28, -0.11, 0], [side * 0.47, -0.02, 0.04]], 0.083, arm)
    oval(enamel, side * 0.46, 0, 0.04, 0.10, 0.11, 0.11, arm)
    const glove = oval(metal, side * 0.60, 0.01, 0.06, 0.16, 0.18, 0.14, arm)
    glove.rotation.z = side * -0.32
    oval(metal, side * 0.52, 0.11, 0.13, 0.072, 0.096, 0.069, arm)
    return arm
  })

  const eyes = new THREE.Group()
  eyes.position.set(0, 0.095, 0.409)
  bot.add(eyes)
  const eyeGeometry = roundedPanel(0.105, 0.19, 0.05, 0.018, 0.014)
  const expressions = [-1, 1].map(side => {
    const eye = new THREE.Group()
    eye.position.x = side * 0.30
    eyes.add(eye)
    const normal = new THREE.Group()
    eye.add(normal)
    mesh(eyeGeometry, glow, 0, 0, 0, normal)
    oval(glint, -0.023, 0.052, 0.022, 0.019, 0.024, 0.012, normal)
    const happy = tube(glow, [[-0.077, -0.026, 0], [0, 0.055, 0], [0.077, -0.026, 0]], 0.027, eye)
    const asleep = tube(glow, [[-0.064, -0.019, 0], [0, -0.042, 0], [0.064, -0.019, 0]], 0.021, eye)
    oval(pink, side * 0.468, -0.085, 0.406, 0.051, 0.018, 0.014)
    return { normal, happy, asleep }
  })
  const smile = tube(glint, [[-0.065, -0.056, 0.415], [0, -0.087, 0.415], [0.065, -0.056, 0.415]], 0.016)
  const focused = tube(glint, [[-0.052, -0.073, 0.415], [0, -0.073, 0.415], [0.052, -0.073, 0.415]], 0.016)

  function pose({ color, mood, seed }, time, animated, pointer) {
    const hash = Array.from(String(seed)).reduce((value, letter) => (value * 31 + letter.codePointAt(0)) >>> 0, 0)
    const angle = time / 1000 + (hash % 31) / 7
    const happy = happyMoods.has(mood)
    const active = activeMoods.has(mood)
    const walking = mood === 'walking' && animated
    const sleeping = mood === 'sleeping'
    const blink = animated && angle % 5.3 > 5.18 && !sleeping
    enamel.color.set(color)
    glow.color.copy(enamel.color).lerp(glint.color, 0.36)
    bot.rotation.set(0.09 - pointer.y * 0.28, -0.34 + (hash % 8) * 0.035 + pointer.x * 0.54, -0.02)
    bot.position.y = animated ? Math.sin(angle * 1.9) * 0.062 : 0
    if (animated) bot.rotation.y += Math.sin(angle * 1.2) * 0.16
    hands[0].rotation.z = 0.39
    hands[1].rotation.z = happy ? 0.91 : 0.22
    if (animated) hands[1].rotation.z += happy ? Math.sin(angle * 5.5) * 0.26 : Math.sin(angle * 2) * 0.07
    const stride = walking ? Math.sin(angle * 10) : 0
    legs[0].position.set(0, Math.max(0, stride) * 0.08, stride * 0.16)
    legs[1].position.set(0, Math.max(0, -stride) * 0.08, -stride * 0.16)
    if (walking) {
      hands[0].rotation.x = stride * 0.47
      hands[1].rotation.x = -stride * 0.47
      bot.position.y = Math.abs(stride) * 0.045
    } else {
      hands[0].rotation.x = hands[1].rotation.x = 0
    }
    eyes.scale.y = blink ? 0.13 : 1
    eyes.position.x = active && animated ? Math.sin(angle * 3.1) * 0.042 : 0
    for (const eye of expressions) {
      eye.normal.visible = !happy && !sleeping
      eye.happy.visible = happy
      eye.asleep.visible = sleeping
    }
    smile.visible = !active
    focused.visible = active
  }

  return { bot, pose }
}

let sharedRenderer

function startRenderer() {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true })
  if (!context) return null
  const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true })
  renderer.setClearColor(0, 0)
  renderer.setSize(modelSize, modelSize, false)
  const { camera, pose, scene } = makeScene()
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const entries = new Set()
  let frame = 0
  let previousTime = -Infinity

  function schedule() {
    if (!frame && !context.isContextLost()) frame = requestAnimationFrame(draw)
  }

  function draw(time) {
    frame = 0
    if (context.isContextLost()) return
    let animate = false
    const animationTick = time - previousTime >= frameInterval - 1
    if (animationTick) previousTime = time
    for (const entry of entries) {
      const { appearance, output, element, pointer, size, visible } = entry
      if (!visible || !size) continue
      const animated = size >= 75 && !motion.matches
      animate ||= animated
      if (!entry.dirty && !(animated && animationTick)) continue
      const pixels = Math.min(modelSize, Math.ceil(size * Math.min(devicePixelRatio, 2)))
      if (output.canvas.width !== pixels) output.canvas.width = output.canvas.height = pixels
      pose(appearance.current, time, animated, animated ? pointer : { x: 0, y: 0 })
      renderer.render(scene, camera)
      output.clearRect(0, 0, pixels, pixels)
      output.drawImage(canvas, 0, 0, pixels, pixels)
      element.dataset.model = 'ready'
      entry.dirty = false
    }
    if (animate) schedule()
  }

  function invalidateAll() {
    for (const entry of entries) entry.dirty = true
    schedule()
  }

  motion.addEventListener('change', invalidateAll)
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault()
    for (const { element } of entries) delete element.dataset.model
  })
  canvas.addEventListener('webglcontextrestored', invalidateAll)
  return { entries, schedule }
}

export function mountBot(element, appearance) {
  if (sharedRenderer === undefined) {
    try {
      sharedRenderer = startRenderer()
    } catch {
      sharedRenderer = null
    }
  }
  if (!sharedRenderer) return null
  const output = element.querySelector('canvas').getContext('2d')
  if (!output) return null
  const { entries, schedule } = sharedRenderer
  const entry = { element, appearance, output, dirty: true, visible: false, size: 0, pointer: { x: 0, y: 0 } }
  entries.add(entry)

  function invalidate() {
    entry.dirty = true
    if (entry.visible) schedule()
  }

  const resize = new ResizeObserver(([{ contentRect }]) => {
    entry.size = contentRect.width
    invalidate()
  })
  const intersection = new IntersectionObserver(([{ isIntersecting }]) => {
    entry.visible = isIntersecting
    invalidate()
  })
  resize.observe(element)
  intersection.observe(element)

  function move(event) {
    if (event.pointerType !== 'mouse' || entry.size < 75) return
    const rect = element.getBoundingClientRect()
    entry.pointer.x = (event.clientX - rect.left) / rect.width - 0.5
    entry.pointer.y = (event.clientY - rect.top) / rect.height - 0.5
    invalidate()
  }

  function leave() {
    entry.pointer.x = entry.pointer.y = 0
    invalidate()
  }

  element.addEventListener('pointermove', move)
  element.addEventListener('pointerleave', leave)
  return {
    invalidate,
    dispose() {
      entries.delete(entry)
      resize.disconnect()
      intersection.disconnect()
      element.removeEventListener('pointermove', move)
      element.removeEventListener('pointerleave', leave)
      delete element.dataset.model
    },
  }
}
