// Game entrypoint. Pass the project's THREE namespace to reuse its renderer.
export async function loadPbr(THREE, {
  root = new URL('./', import.meta.url), repeat = [1, 1], anisotropy = 4,
} = {}) {
  const loader = new THREE.TextureLoader()
  const [color, normal, orm] = await Promise.all(['basecolor', 'normal', 'orm'].map(async name => {
    const texture = await loader.loadAsync(new URL(name + '.png', root).href)
    texture.name = name
    texture.colorSpace = name === 'basecolor' ? THREE.SRGBColorSpace : THREE.NoColorSpace
    texture.flipY = true // PNG top row is v=1
    texture.channel = 0 // All maps, including AO, deliberately use the same UV set.
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping
    texture.repeat.set(...repeat)
    texture.anisotropy = anisotropy
    return texture
  }))
  const material = new THREE.MeshStandardMaterial({
    map: color, normalMap: normal, normalMapType: THREE.TangentSpaceNormalMap,
    normalScale: new THREE.Vector2(1, 1),
    aoMap: orm, aoMapIntensity: 1, roughnessMap: orm, roughness: 1,
    metalnessMap: orm, metalness: 1,
  })
  return {
    material,
    dispose() {
      for (const texture of [color, normal, orm]) texture.dispose()
      material.dispose()
    },
  }
}
