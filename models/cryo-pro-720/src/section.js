import * as THREE from 'three'

function cutContours(mesh, plane, basis) {
  const points = mesh.geometry.attributes.position, nodes = new Map(), edges = new Map()
  const key = point => `${Math.round(point.x * 1000)},${Math.round(point.y * 1000)}`
  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  for (let start = 0; start < points.count; start += 3) {
    const distance = corners.map((point, offset) => plane.distanceToPoint(point.fromBufferAttribute(points, start + offset).applyMatrix4(mesh.matrixWorld)))
    const ends = []
    for (let index = 0; index < 3; index++) {
      const next = (index + 1) % 3
      if ((distance[index] < 0) === (distance[next] < 0)) continue
      const point = corners[index].clone().lerp(corners[next], distance[index] / (distance[index] - distance[next]))
      const projected = new THREE.Vector2(point.dot(basis[0]), point.dot(basis[1]))
      const name = key(projected)
      ends.push(name); nodes.set(name, projected)
    }
    if (ends.length !== 2 || ends[0] === ends[1]) continue
    for (const name of ends) {
      if (!edges.has(name)) edges.set(name, new Set())
      edges.get(name).add(ends[0] === name ? ends[1] : ends[0])
    }
  }
  const loops = []
  for (const [first, others] of edges) {
    if (!others.size) continue
    let current = first
    const chain = []
    do {
      chain.push(nodes.get(current))
      const next = edges.get(current).values().next().value
      if (!next) break
      edges.get(next).delete(current); edges.get(current).delete(next); current = next
    } while (current !== first)
    if (current === first && chain.length > 2 && Math.abs(THREE.ShapeUtils.area(chain)) > .08) loops.push(chain)
  }
  return loops
}

function contains(contour, point) {
  let inside = false
  for (let index = 0; index < contour.length; index++) {
    const start = contour[index], end = contour[(index + 1) % contour.length]
    if ((start.y > point.y) !== (end.y > point.y) && point.x < start.x + (end.x - start.x) * (point.y - start.y) / (end.y - start.y)) inside = !inside
  }
  return inside
}

export function createAppearance(studio, model) {
  const copies = new Map(), plane = new THREE.Plane(), windowPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -948)
  const frontFrame = new THREE.Plane(new THREE.Vector3(0, 0, 1), -306)
  const rearFrame = new THREE.Plane(new THREE.Vector3(0, 0, -1), -301)
  const revealPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  const section = new THREE.Group(); section.name = '截面填充'; section.userData.isHelper = true; studio.scene.add(section)
  const hatch = new THREE.ShaderMaterial({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'void main(){float u=mod(gl_FragCoord.x+gl_FragCoord.y,8.);gl_FragColor=vec4(mix(vec3(.14,.32,.34),vec3(.47,.96,.89),smoothstep(.65,1.5,u)),1.);}' })
  function cap(mesh) {
    const normal = plane.normal, across = new THREE.Vector3().crossVectors(normal, Math.abs(normal.y) > .9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0))
    const up = new THREE.Vector3().crossVectors(normal, across), origin = plane.coplanarPoint(new THREE.Vector3())
    const loops = cutContours(mesh, plane, [across, up]).sort((left, right) => Math.abs(THREE.ShapeUtils.area(right)) - Math.abs(THREE.ShapeUtils.area(left)))
    const shapes = []
    for (const loop of loops) {
      const host = shapes.find(row => contains(row.outline, loop[0]))
      if (host) host.shape.holes.push(new THREE.Path(loop))
      else shapes.push({ shape: new THREE.Shape(loop), outline: loop })
    }
    if (!shapes.length) return
    const face = new THREE.Mesh(new THREE.ShapeGeometry(shapes.map(row => row.shape)), hatch)
    face.matrixAutoUpdate = false; face.matrix.makeBasis(across, up, normal); face.matrix.setPosition(origin)
    face.userData.isHelper = true; section.add(face)
  }
  function variant(source, kind, cut) {
    if (!kind && !cut) return source
    const key = `${source.uuid}.${kind}.${cut}`
    if (copies.has(key)) return copies.get(key)
    const material = source.clone()
    if (kind === 'wire') { material.wireframe = true; material.color.set(0x80d2e1); material.metalness = .15 }
    if (kind === 'glass') {
      material.color.set(0x90e1e9); material.transparent = true; material.opacity = .115; material.depthWrite = false
      material.roughness = .18; material.metalness = .08; material.side = THREE.DoubleSide
    }
    if (kind === 'highlight' || kind === 'track') {
      material.color.set(0x65f2de); material.emissive.set(0x10c4af); material.emissiveIntensity = kind === 'highlight' ? .62 : .32
      material.metalness = .33
    }
    if (cut) {
      material.clippingPlanes = cut === 'hero' ? [windowPlane, frontFrame, rearFrame] : [cut === 'reveal' ? revealPlane : plane]
      material.clipIntersection = cut === 'hero'; material.clipShadows = true; material.side = THREE.DoubleSide
    }
    copies.set(key, material)
    return material
  }
  function refresh(state, kin, rebuild = true) {
    const sectioning = state.section.enabled
    if (rebuild || !sectioning) {
      section.children.forEach(face => face.geometry.dispose()); section.clear()
    }
    const axis = state.section.axis.toLowerCase()
    plane.normal.set(0, 0, 0); plane.normal[axis] = state.section.flip ? -1 : 1
    plane.constant = -plane.normal[axis] * (state.section.offset_mm + .013)
    revealPlane.constant = 1 - state.reveal * 1790
    for (const part of model.parts) {
      const id = part.instanceId, group = part.subassemblyId
      const envelope = (group === 'cabinet_shell' && part.skin) || /^(?:L|R)\.(face|foam|liner|well|handle|cap|seal)|^drawer\.(face|core|liner|handle|cap|well|seal)|\.tower$|^ecu.cover$/.test(id)
      if (state.strip && (envelope || group === 'french_doors' || id.startsWith('hmi.') || id.startsWith('case.lock'))) part.object.visible = false
      if (state.hidden.has(id) || state.hidden.has(group) || (state.solo && id !== state.solo && group !== state.solo) || state.removed.has(id)) part.object.visible = false
      let cut = ''
      const core = ['pump', 'radiator', 'manifold', 'drive', 'pipes'].includes(part.zone) && !part.skin
      if (sectioning && !core && !(state.section.excludeFasteners && part.fastener)) cut = 'section'
      else if (state.reveal > 0 && (envelope || group === 'french_doors' || id.startsWith('hmi.') || id.startsWith('case.lock') || id === 'comp.cap' || id === 'comp.bezel')) cut = 'reveal'
      else if (state.window && !state.explode && !state.standalone && part.zone === 'wallL') cut = 'hero'
      let kind = state.style === 'wireframe' ? 'wire' : ''
      if (state.style === 'glass') {
        if (part.skin || part.zone.startsWith('wall') || group === 'french_doors' || /^(drawer\.|cold\.)/.test(id)) kind = 'glass'
        const branch = id.includes('fresh.') ? kin.thermal.fresh : id.includes('frozen.') ? kin.thermal.frozen : kin.active
        if ((part.circuit && branch) || (kin.active && ['crank', 'wrist', 'rod'].includes(part.motion))) kind = 'track'
        if (kin.thermal.state === '化霜' && id.endsWith('.heater') && group === 'evaporators_piping') kind = 'track'
      }
      if (state.selected === id || state.blocked.has(id)) kind = 'highlight'
      for (const mesh of part.frame.children) {
        mesh.material = variant(model.palette[mesh.userData.surface], kind, cut)
        if (part.object.visible && sectioning && rebuild && cut === 'section' && !mesh.isInstancedMesh && plane.intersectsBox(new THREE.Box3().setFromObject(mesh))) cap(mesh)
      }
    }
  }
  return { refresh, section }
}
