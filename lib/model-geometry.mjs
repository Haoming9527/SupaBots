// The browser and the Daytona worker use the same geometry. Keep dependencies explicit
// so the function can run verbatim in the isolated worker.
export function buildModel(model, THREE, RoundedBoxGeometry) {
  const geometryFor = {
    box: () => new RoundedBoxGeometry(1, 1, 1, 2, 0.09),
    sphere: () => new THREE.SphereGeometry(0.5, 28, 16),
    cylinder: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 32),
    cone: () => new THREE.ConeGeometry(0.5, 1, 32),
    torus: () => new THREE.TorusGeometry(0.35, 0.15, 12, 32).scale(1, 1, 1 / 0.3),
  }
  const materials = {
    matte: { metalness: 0, roughness: 0.8 },
    satin: { metalness: 0.08, roughness: 0.36 },
    metal: { metalness: 0.64, roughness: 0.31 },
  }
  const group = new THREE.Group()
  group.name = model.title
  const geometries = new Map()
  for (const part of model.parts) {
    if (!geometries.has(part.shape)) geometries.set(part.shape, geometryFor[part.shape]())
    const material = new THREE.MeshStandardMaterial({ color: part.color, ...materials[part.finish] })
    const mesh = new THREE.Mesh(geometries.get(part.shape), material)
    mesh.name = part.name
    mesh.position.fromArray(part.position)
    mesh.scale.fromArray(part.size)
    mesh.rotation.set(...part.rotation.map(THREE.MathUtils.degToRad))
    group.add(mesh)
  }

  const bounds = new THREE.Box3().setFromObject(group)
  const center = bounds.getCenter(new THREE.Vector3())
  group.position.set(-center.x, -bounds.min.y, -center.z)
  const size = bounds.getSize(new THREE.Vector3())
  function dispose() {
    for (const mesh of group.children) mesh.material.dispose()
    for (const geometry of geometries.values()) geometry.dispose()
  }
  return { group, size, dispose }
}
