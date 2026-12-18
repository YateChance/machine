// Industry-Standard Procedural Hard-Surface PBR Material Library (Pure Three.js r187, Zero External Assets)
// Strictly adheres to physical reflectance, metalness/roughness ranges, and MeshPhysicalMaterial features:
// 1. Flagship Automotive Clearcoat Paint (clearcoat 1.0 + procedural orange-peel normal + metallic flakes + iridescence)
// 2. Axial & Radial Anisotropic Brushed Metal (anisotropy + polar direction DataTexture + aCurvature/aCavityAO wear)
// 3. 2x2 Twill Carbon Fiber Composite (procedural weave albedo/normal/roughness + glossy resin clearcoat)
// 4. Heat-Tempered Titanium Exhaust Gradient (straw-gold -> violet -> cobalt blue -> raw titanium)
// 5. Vulcanized Motorsport / Tactical Elastomer Rubber (micro-grain normal + satin roughness)
// 6. Optical Polycarbonate Headlight Lens (transmission + IOR 1.5 + subtle micro-ribbed fresnel)
// 7. Parabolic Mirror Chrome Reflector Bowl (ultra-low roughness high-reflectivity metal)
// 8. Collimated Parallax-Free Holographic Red-Dot Reticle Shader (infinite-focus optical sight projection)
import * as THREE from 'three';
import { sceneUnits } from '../hs/normals.js';

// Deterministic fast PRNG (Mulberry32) so procedural DataTextures are 100% reproducible across Node & Browser
function mulberry32(seed = 0x51f15e) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2D(ix, iy, seed = 1337) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function tileableValueNoise(u, v, period, seed = 1337) {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const x0 = ((ix % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y0 = ((iy % period) + period) % period;
  const y1 = (y0 + 1) % period;

  const n00 = hash2D(x0, y0, seed);
  const n10 = hash2D(x1, y0, seed);
  const n01 = hash2D(x0, y1, seed);
  const n11 = hash2D(x1, y1, seed);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function makeDataTex(data, size, { srgb = false, repeat = [1, 1] } = {}) {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function encodeNormalRGBA(buf, idx, nx, ny, nz = 1.0) {
  const len = Math.hypot(nx, ny, nz) || 1;
  buf[idx] = Math.max(0, Math.min(255, Math.round(((nx / len) * 0.5 + 0.5) * 255)));
  buf[idx + 1] = Math.max(0, Math.min(255, Math.round(((ny / len) * 0.5 + 0.5) * 255)));
  buf[idx + 2] = Math.max(0, Math.min(255, Math.round(((nz / len) * 0.5 + 0.5) * 255)));
  buf[idx + 3] = 255;
}

const textureCache = new Map();
function cached(key, builder) {
  if (!textureCache.has(key)) textureCache.set(key, builder());
  return textureCache.get(key);
}

/**
 * Patch any MeshPhysicalMaterial with pre-baked `aCurvature` & `aCavityAO` structure-aware wear.
 * Safe on geometries without those attributes when packed via `packBatchedMesh` or when `enableWear` is set:
 * Note: in WebGL2, unprovided vertex attributes default to vec4(0, 0, 0, 1), so if aCuravityAO isn't present
 * it would read 0 unless baked. Only enable wear patch when `structureWear: true` (default true on baked parts,
 * or auto-guarded via `uWearAmount`).
 */
export function patchStructureWear(
  mat,
  {
    edgeColor = 0xd6dee8,
    grimeColor = 0x0f0e0c,
    edgeThreshold = 0.22,
    edgeStrength = 0.78,
    grimeStrength = 0.68,
    cacheTag = 'v1',
  } = {}
) {
  mat.userData.wearUniforms = {
    uEdgeColor: { value: new THREE.Color(edgeColor) },
    uGrimeColor: { value: new THREE.Color(grimeColor) },
    uEdgeThreshold: { value: edgeThreshold },
    uEdgeStrength: { value: edgeStrength },
    uGrimeStrength: { value: grimeStrength },
  };

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, mat.userData.wearUniforms);

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aCurvature;
        attribute float aCavityAO;
        varying float vHsCurvature;
        varying float vHsCavityAO;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vHsCurvature = aCurvature;
        vHsCavityAO = aCavityAO;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uEdgeColor;
        uniform vec3 uGrimeColor;
        uniform float uEdgeThreshold;
        uniform float uEdgeStrength;
        uniform float uGrimeStrength;
        varying float vHsCurvature;
        varying float vHsCavityAO;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float hsSafeAO = (vHsCavityAO <= 0.0001 && abs(vHsCurvature) <= 0.0001) ? 1.0 : clamp(vHsCavityAO, 0.0, 1.0);
        float hsEdgeWear = pow(smoothstep(uEdgeThreshold, 0.94, vHsCurvature), 1.45) * uEdgeStrength;
        float hsCavityDirt = (1.0 - hsSafeAO) * uGrimeStrength;
        diffuseColor.rgb = mix(diffuseColor.rgb, uEdgeColor, hsEdgeWear);
        diffuseColor.rgb = mix(diffuseColor.rgb, uGrimeColor, hsCavityDirt * 0.72);`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float hsSafeAOR = (vHsCavityAO <= 0.0001 && abs(vHsCurvature) <= 0.0001) ? 1.0 : clamp(vHsCavityAO, 0.0, 1.0);
        float hsEwR = pow(smoothstep(uEdgeThreshold, 0.94, vHsCurvature), 1.45) * uEdgeStrength;
        float hsCdR = (1.0 - hsSafeAOR) * uGrimeStrength;
        roughnessFactor = clamp(roughnessFactor - hsEwR * 0.18 + hsCdR * 0.34, 0.05, 0.98);`
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        float hsSafeAOM = (vHsCavityAO <= 0.0001 && abs(vHsCurvature) <= 0.0001) ? 1.0 : clamp(vHsCavityAO, 0.0, 1.0);
        float hsEwM = pow(smoothstep(uEdgeThreshold, 0.94, vHsCurvature), 1.45) * uEdgeStrength;
        float hsCdM = (1.0 - hsSafeAOM) * uGrimeStrength;
        metalnessFactor = clamp(metalnessFactor + hsEwM * 0.25 - hsCdM * 0.45, 0.0, 1.0);`
      );
  };

  mat.customProgramCacheKey = () => `hs-pbr-wear-${cacheTag}`;
  return mat;
}

// ============================================================================
// 1. Flagship Automotive Clearcoat Car Paint
//    (clearcoat 1.0 + subtle orange-peel clearcoatNormalMap + Voronoi metallic flakes + iridescence)
// ============================================================================
function getCarPaintTextures() {
  return cached('carpaint-maps-v1', () => {
    const size = 256;
    const orangePeel = new Uint8Array(size * size * 4);
    const flakeNormal = new Uint8Array(size * size * 4);
    const flakeRough = new Uint8Array(size * size * 4);

    // Smooth low-frequency 2-octave value noise for automotive clearcoat micro orange-peel
    const heightField = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const h =
          tileableValueNoise(u, v, 14, 101) * 0.65 +
          tileableValueNoise(u, v, 28, 202) * 0.35;
        heightField[y * size + x] = h;
      }
    }

    const rng = mulberry32(0xc420a17);
    for (let y = 0; y < size; y++) {
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;
      for (let x = 0; x < size; x++) {
        const xm = (x - 1 + size) % size;
        const xp = (x + 1) % size;
        const idx = (y * size + x) * 4;

        const dx = (heightField[y * size + xp] - heightField[y * size + xm]) * 0.85;
        const dy = (heightField[yp * size + x] - heightField[ym * size + x]) * 0.85;
        encodeNormalRGBA(orangePeel, idx, -dx, -dy, 1.0);

        // Micro-metallic aluminum/mica sparkle flakes (2x2 texel grain cells to avoid single-pixel aliasing)
        const cellX = x >> 1;
        const cellY = y >> 1;
        const f1 = hash2D(cellX, cellY, 901);
        const f2 = hash2D(cellX, cellY, 902);
        const f3 = hash2D(cellX, cellY, 903);
        const tilt = f3 > 0.35 ? 0.22 : 0.06;
        const fx = (f1 * 2 - 1) * tilt;
        const fy = (f2 * 2 - 1) * tilt;
        encodeNormalRGBA(flakeNormal, idx, fx, fy, 1.0);

        // Roughness in G channel (Three.js roughnessMap reads .g)
        const rVal = Math.round((0.78 + (rng() - 0.5) * 0.22) * 255);
        flakeRough[idx] = rVal;
        flakeRough[idx + 1] = rVal;
        flakeRough[idx + 2] = rVal;
        flakeRough[idx + 3] = 255;
      }
    }

    return {
      clearcoatNormalMap: makeDataTex(orangePeel, size, { repeat: [7, 7] }),
      flakeNormalMap: makeDataTex(flakeNormal, size, { repeat: [26, 26] }),
      flakeRoughnessMap: makeDataTex(flakeRough, size, { repeat: [26, 26] }),
    };
  });
}

export function createFlagshipCarPaintMaterial({
  color = 0x102848, // Deep cyber sapphire metallic
  roughness = 0.28,
  metalness = 0.82,
  clearcoat = 1.0,
  clearcoatRoughness = 0.04,
  orangePeelScale = 0.045,
  flakeScale = 0.14,
  iridescence = 0.48,
  iridescenceIOR = 1.38,
  iridescenceThicknessMinimum = 180,
  iridescenceThicknessMaximum = 420,
} = {}) {
  const maps = getCarPaintTextures();
  return new THREE.MeshPhysicalMaterial({
    name: 'FlagshipClearcoatCarPaint',
    color,
    roughness,
    metalness,
    normalMap: maps.flakeNormalMap,
    normalScale: new THREE.Vector2(flakeScale, flakeScale),
    roughnessMap: maps.flakeRoughnessMap,
    clearcoat,
    clearcoatRoughness,
    clearcoatNormalMap: maps.clearcoatNormalMap,
    clearcoatNormalScale: new THREE.Vector2(orangePeelScale, orangePeelScale),
    iridescence,
    iridescenceIOR,
    iridescenceThicknessMinimum,
    iridescenceThicknessMaximum,
    envMapIntensity: 1.25,
  });
}

// ============================================================================
// 2. Axial & Radial Anisotropic Brushed Metal
//    (Three.js r187 MeshPhysicalMaterial anisotropy + polar anisotropyMap + normal/roughness brush grooves)
// ============================================================================
function getAnisotropicMetalTextures(mode = 'axial') {
  return cached(`aniso-metal-${mode}-v1`, () => {
    const size = 256;
    const dirData = new Uint8Array(size * size * 4);
    const normData = new Uint8Array(size * size * 4);
    const roughData = new Uint8Array(size * size * 4);

    // Pre-generate 1D brush track profile so streaks stay continuous around loops
    const tracks = 256;
    const trackProfile = new Float32Array(tracks);
    for (let i = 0; i < tracks; i++) {
      const n1 = hash2D(i, 17, 404);
      const n2 = hash2D((i + 1) % tracks, 17, 404);
      trackProfile[i] = (n1 * 0.65 + n2 * 0.35) * 2 - 1;
    }

    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const idx = (y * size + x) * 4;

        if (mode === 'radial') {
          // Disc UV centered at (0.5, 0.5): tangent direction is (-dy, dx), grooved radially
          const dx = u - 0.5;
          const dy = v - 0.5;
          const r = Math.hypot(dx, dy);
          let tx = 1.0;
          let ty = 0.0;
          if (r > 1e-4) {
            tx = -dy / r;
            ty = dx / r;
          }
          // Three.js anisotropyMap: RG = tangent direction [0..1], B = strength
          dirData[idx] = Math.round((tx * 0.5 + 0.5) * 255);
          dirData[idx + 1] = Math.round((ty * 0.5 + 0.5) * 255);
          dirData[idx + 2] = 255;
          dirData[idx + 3] = 255;

          const ringIdx = Math.min(tracks - 1, Math.floor(((r * 2.0) % 1.0) * tracks));
          const ringNext = (ringIdx + 1) % tracks;
          const dGroove = (trackProfile[ringNext] - trackProfile[ringIdx]) * 0.32;
          const rx = r > 1e-4 ? dx / r : 1.0;
          const ry = r > 1e-4 ? dy / r : 0.0;
          encodeNormalRGBA(normData, idx, -rx * dGroove, -ry * dGroove, 1.0);

          const rv = Math.round((0.82 + trackProfile[ringIdx] * 0.16) * 255);
          roughData[idx] = rv;
          roughData[idx + 1] = rv;
          roughData[idx + 2] = rv;
          roughData[idx + 3] = 255;
        } else {
          // Axial brushed metal: brush direction along U (+X tangent), fine grooves vary along V
          dirData[idx] = 255; // +1.0 X
          dirData[idx + 1] = 128; // 0.0 Y
          dirData[idx + 2] = 255; // full anisotropy strength
          dirData[idx + 3] = 255;

          const rowNext = (y + 1) % size;
          const alongJitter = tileableValueNoise(u, v, 8, 707) * 0.25 + 0.85;
          const dGroove = (trackProfile[rowNext] - trackProfile[y]) * 0.28 * alongJitter;
          encodeNormalRGBA(normData, idx, 0.0, -dGroove, 1.0);

          const rv = Math.round((0.8 + trackProfile[y] * 0.16) * 255);
          roughData[idx] = rv;
          roughData[idx + 1] = rv;
          roughData[idx + 2] = rv;
          roughData[idx + 3] = 255;
        }
      }
    }

    const rep = mode === 'radial' ? [1, 1] : [4, 4];
    return {
      anisotropyMap: makeDataTex(dirData, size, { repeat: [1, 1] }),
      normalMap: makeDataTex(normData, size, { repeat: rep }),
      roughnessMap: makeDataTex(roughData, size, { repeat: rep }),
    };
  });
}

export function createAnisotropicBrushedMetalMaterial({
  mode = 'axial', // 'axial' | 'radial'
  color = 0x464e59,
  roughness = 0.30,
  metalness = 0.92,
  anisotropy = 0.78,
  anisotropyRotation = 0.0,
  normalScale = 0.18,
  structureWear = true,
  edgeColor = 0xdce4ee,
  grimeColor = 0x100f0d,
  edgeThreshold = 0.22,
  edgeStrength = 0.82,
  grimeStrength = 0.72,
} = {}) {
  const maps = getAnisotropicMetalTextures(mode);
  const mat = new THREE.MeshPhysicalMaterial({
    name: mode === 'radial' ? 'RadialBrushedMetal' : 'AxialBrushedMetal',
    color,
    roughness,
    metalness,
    anisotropy,
    anisotropyRotation,
    anisotropyMap: maps.anisotropyMap,
    normalMap: maps.normalMap,
    normalScale: new THREE.Vector2(normalScale, normalScale),
    roughnessMap: maps.roughnessMap,
    envMapIntensity: 1.15,
  });

  if (structureWear) {
    patchStructureWear(mat, {
      edgeColor,
      grimeColor,
      edgeThreshold,
      edgeStrength,
      grimeStrength,
      cacheTag: `aniso-${mode}`,
    });
  }
  return mat;
}

// ============================================================================
// 3. 2x2 Twill Woven Carbon Fiber Composite (with resin clearcoat)
// ============================================================================
function getCarbonFiberTextures() {
  return cached('carbon-twill-2x2-v1', () => {
    const size = 128;
    const albedo = new Uint8Array(size * size * 4);
    const normal = new Uint8Array(size * size * 4);
    const rough = new Uint8Array(size * size * 4);
    const height = new Float32Array(size * size);

    // 8x8 twill cells across the 128x128 tile (16 px per tow)
    const towPx = 16;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const cellX = Math.floor(x / towPx);
        const cellY = Math.floor(y / towPx);
        const fx = (x % towPx) / towPx; // 0..1 across X tow
        const fy = (y % towPx) / towPx; // 0..1 across Y tow

        // 2x2 twill pattern: (cellX + cellY) mod 4 < 2 => warp (vertical tow) on top, else weft (horizontal tow) on top
        const warpOnTop = (cellX + cellY) % 4 < 2;
        const crown = warpOnTop ? Math.sin(fx * Math.PI) : Math.sin(fy * Math.PI);
        const crossDip = warpOnTop ? 0.88 + 0.12 * Math.sin(fy * Math.PI) : 0.88 + 0.12 * Math.sin(fx * Math.PI);
        const microStrand = warpOnTop
          ? Math.sin(fx * Math.PI * 10) * 0.04
          : Math.sin(fy * Math.PI * 10) * 0.04;

        const h = crown * crossDip + microStrand;
        height[y * size + x] = h;

        // Subtle directional reflectance contrast between warp and weft carbon tows
        const baseLum = warpOnTop ? 26 + crown * 28 : 18 + crown * 20;
        const idx = (y * size + x) * 4;
        albedo[idx] = Math.round(baseLum);
        albedo[idx + 1] = Math.round(baseLum * 1.03);
        albedo[idx + 2] = Math.round(baseLum * 1.08);
        albedo[idx + 3] = 255;

        const rv = Math.round((warpOnTop ? 0.42 - crown * 0.12 : 0.50 - crown * 0.12) * 255);
        rough[idx] = rv;
        rough[idx + 1] = rv;
        rough[idx + 2] = rv;
        rough[idx + 3] = 255;
      }
    }

    for (let y = 0; y < size; y++) {
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;
      for (let x = 0; x < size; x++) {
        const xm = (x - 1 + size) % size;
        const xp = (x + 1) % size;
        const idx = (y * size + x) * 4;
        const dx = (height[y * size + xp] - height[y * size + xm]) * 0.75;
        const dy = (height[yp * size + x] - height[ym * size + x]) * 0.75;
        encodeNormalRGBA(normal, idx, -dx, -dy, 1.0);
      }
    }

    return {
      map: makeDataTex(albedo, size, { srgb: true, repeat: [10, 10] }),
      normalMap: makeDataTex(normal, size, { repeat: [10, 10] }),
      roughnessMap: makeDataTex(rough, size, { repeat: [10, 10] }),
    };
  });
}

export function createCarbonFiberMaterial({
  tint = 0xffffff,
  roughness = 0.36,
  metalness = 0.18,
  clearcoat = 0.88,
  clearcoatRoughness = 0.07,
  anisotropy = 0.35,
  repeat = 10,
} = {}) {
  const base = getCarbonFiberTextures();
  const map = base.map.clone();
  const normalMap = base.normalMap.clone();
  const roughnessMap = base.roughnessMap.clone();
  for (const t of [map, normalMap, roughnessMap]) {
    t.repeat.set(repeat, repeat);
    t.needsUpdate = true;
  }

  return new THREE.MeshPhysicalMaterial({
    name: 'TwillCarbonFiber',
    color: tint,
    map,
    normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness,
    roughnessMap,
    metalness,
    anisotropy,
    clearcoat,
    clearcoatRoughness,
    envMapIntensity: 1.15,
  });
}

// ============================================================================
// 4. Heat-Tempered Titanium Exhaust / Muzzle Brake Oxidation Gradient
// ============================================================================
function getTemperedTitaniumTexture() {
  return cached('tempered-titanium-grad-v1', () => {
    const size = 128;
    const data = new Uint8Array(size * size * 4);
    // Physical titanium oxide interference color stops along V (0 = cold base -> 1 = hot tip):
    // Raw Ti silver -> pale straw -> bronze gold -> magenta/violet -> cobalt blue -> gunmetal tip
    const stops = [
      { t: 0.0, rgb: [182, 188, 196] },
      { t: 0.35, rgb: [188, 184, 174] },
      { t: 0.56, rgb: [212, 172, 98] },
      { t: 0.72, rgb: [164, 88, 158] },
      { t: 0.86, rgb: [64, 118, 208] },
      { t: 1.0, rgb: [88, 102, 128] },
    ];

    const sampleStop = (t) => {
      const c = Math.max(0, Math.min(1, t));
      for (let i = 0; i < stops.length - 1; i++) {
        const a = stops[i];
        const b = stops[i + 1];
        if (c >= a.t && c <= b.t) {
          const f = (c - a.t) / Math.max(1e-5, b.t - a.t);
          const s = f * f * (3 - 2 * f);
          return [
            a.rgb[0] + (b.rgb[0] - a.rgb[0]) * s,
            a.rgb[1] + (b.rgb[1] - a.rgb[1]) * s,
            a.rgb[2] + (b.rgb[2] - a.rgb[2]) * s,
          ];
        }
      }
      return stops[stops.length - 1].rgb;
    };

    for (let y = 0; y < size; y++) {
      const v = y / (size - 1);
      for (let x = 0; x < size; x++) {
        const u = x / size;
        // Subtle circumferential weld/thermal ripple
        const jitter = (tileableValueNoise(u, v, 6, 515) - 0.5) * 0.07;
        const [r, g, b] = sampleStop(v + jitter);
        const idx = (y * size + x) * 4;
        data[idx] = Math.round(r);
        data[idx + 1] = Math.round(g);
        data[idx + 2] = Math.round(b);
        data[idx + 3] = 255;
      }
    }

    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  });
}

export function createTemperedTitaniumMaterial({
  roughness = 0.24,
  metalness = 0.95,
  anisotropy = 0.65,
  iridescence = 0.72,
  iridescenceIOR = 1.65,
  iridescenceThicknessMinimum = 240,
  iridescenceThicknessMaximum = 540,
} = {}) {
  const gradMap = getTemperedTitaniumTexture();
  const brushMaps = getAnisotropicMetalTextures('axial');
  return new THREE.MeshPhysicalMaterial({
    name: 'TemperedTitanium',
    color: 0xffffff,
    map: gradMap,
    normalMap: brushMaps.normalMap,
    normalScale: new THREE.Vector2(0.14, 0.14),
    roughness,
    metalness,
    anisotropy,
    iridescence,
    iridescenceIOR,
    iridescenceThicknessMinimum,
    iridescenceThicknessMaximum,
    envMapIntensity: 1.2,
  });
}

// ============================================================================
// 5. Vulcanized Motorsport / Tactical Elastomer Rubber
// ============================================================================
function getRubberTextures() {
  return cached('elastomer-rubber-v1', () => {
    const size = 128;
    const norm = new Uint8Array(size * size * 4);
    const rough = new Uint8Array(size * size * 4);
    const h = new Float32Array(size * size);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        h[y * size + x] =
          tileableValueNoise(x / size, y / size, 24, 811) * 0.6 +
          tileableValueNoise(x / size, y / size, 48, 812) * 0.4;
      }
    }

    for (let y = 0; y < size; y++) {
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;
      for (let x = 0; x < size; x++) {
        const xm = (x - 1 + size) % size;
        const xp = (x + 1) % size;
        const idx = (y * size + x) * 4;
        const dx = (h[y * size + xp] - h[y * size + xm]) * 0.55;
        const dy = (h[yp * size + x] - h[ym * size + x]) * 0.55;
        encodeNormalRGBA(norm, idx, -dx, -dy, 1.0);

        const rv = Math.round((0.82 + (h[y * size + x] - 0.5) * 0.18) * 255);
        rough[idx] = rv;
        rough[idx + 1] = rv;
        rough[idx + 2] = rv;
        rough[idx + 3] = 255;
      }
    }

    return {
      normalMap: makeDataTex(norm, size, { repeat: [12, 12] }),
      roughnessMap: makeDataTex(rough, size, { repeat: [12, 12] }),
    };
  });
}

export function createElastomerRubberMaterial({
  color = 0x191b1f,
  roughness = 0.78,
  normalScale = 0.24,
} = {}) {
  const maps = getRubberTextures();
  return new THREE.MeshPhysicalMaterial({
    name: 'ElastomerRubber',
    color,
    roughness,
    metalness: 0.0,
    ior: 1.52,
    reflectivity: 0.35,
    normalMap: maps.normalMap,
    normalScale: new THREE.Vector2(normalScale, normalScale),
    roughnessMap: maps.roughnessMap,
  });
}

// ============================================================================
// 6. Optical Polycarbonate Headlight / Optic Lens Cover (transmission + IOR 1.5)
// ============================================================================
function getOpticalLensNormalMap() {
  return cached('optical-lens-rib-v1', () => {
    const size = 128;
    const norm = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      const v = y / size;
      // Very subtle optical Fresnel micro-fluting near edges
      const edgeMask = Math.pow(Math.abs(v * 2 - 1), 2.5);
      const dy = Math.cos(v * Math.PI * 28) * 0.06 * edgeMask;
      for (let x = 0; x < size; x++) {
        const idx = (y * size + x) * 4;
        encodeNormalRGBA(norm, idx, 0.0, dy, 1.0);
      }
    }
    return makeDataTex(norm, size, { repeat: [1, 1] });
  });
}

export function createOpticalLensMaterial({
  color = 0xf4f9ff,
  transmission = 0.93,
  ior = 1.5,
  thickness,
  roughness = 0.035,
  attenuationColor = 0xdbeeff,
  attenuationDistance,
  unitScale, unitToMm,
  iridescence = 0.22, // anti-reflective optical coating tint
  fastGlass = false, // single-pass transparent physical glass for merged BatchedMesh budget
} = {}) {
  return new THREE.MeshPhysicalMaterial({
    name: fastGlass ? 'OpticalPolycarbonateLens_Fast' : 'OpticalPolycarbonateLens',
    color,
    roughness,
    metalness: 0.0,
    transmission: fastGlass ? 0.0 : transmission,
    opacity: fastGlass ? 0.22 : 1.0,
    ior,
    thickness: thickness ?? 0.008 * sceneUnits({ unitScale, unitToMm }).unitScale,
    transparent: true,
    depthWrite: false,
    attenuationColor: new THREE.Color(attenuationColor),
    attenuationDistance: attenuationDistance ?? 0.35 * sceneUnits({ unitScale, unitToMm }).unitScale,
    normalMap: getOpticalLensNormalMap(),
    normalScale: new THREE.Vector2(0.08, 0.08),
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    iridescence,
    iridescenceIOR: 1.35,
    envMapIntensity: 1.15,
  });
}

// ============================================================================
// 7. Parabolic Mirror Chrome Reflector Bowl
// ============================================================================
export function createChromeReflectorMaterial({
  color = 0xf2f6fc,
  roughness = 0.045,
  metalness = 1.0,
} = {}) {
  return new THREE.MeshPhysicalMaterial({
    name: 'ChromeReflectorBowl',
    color,
    roughness,
    metalness,
    clearcoat: 0.4,
    clearcoatRoughness: 0.03,
    envMapIntensity: 1.45,
  });
}

// ============================================================================
// 8. Collimated Parallax-Free Holographic Red-Dot Reticle Shader
//    Projects the reticle at optical infinity along the sight's bore axis (+Z or -Z in local space),
//    so off-axis head/camera movement shifts the reticle across the glass window accurately
//    and softly clips at the physical aperture boundary!
// ============================================================================
export function createParallaxRedDotMaterial({
  color = 0xff2218,
  intensity = 4.8,
  reticleScale = 16.0, // higher = tighter angular MOA reticle
  apertureRadius = 0.46, // local UV window radius clip
  boreForwardSign = 1.0, // +1 if looking from +Z toward -Z through local XY plane, adjustable
} = {}) {
  return new THREE.ShaderMaterial({
    name: 'ParallaxRedDotReticle',
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uIntensity: { value: intensity },
      uReticleScale: { value: reticleScale },
      uApertureRadius: { value: apertureRadius },
      uBoreSign: { value: boreForwardSign },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vLocalViewDir;
      void main() {
        vUv = uv;
        // Transform world camera position into the sight's local object space for true collimated parallax
        vec3 localCam = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
        vLocalViewDir = position - localCam;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform float uReticleScale;
      uniform float uApertureRadius;
      uniform float uBoreSign;
      varying vec2 vUv;
      varying vec3 vLocalViewDir;

      void main() {
        // Clip cleanly inside physical reflector window aperture
        vec2 winPos = vUv - vec2(0.5);
        float winDist = length(winPos);
        float apertureMask = 1.0 - smoothstep(uApertureRadius - 0.04, uApertureRadius, winDist);
        if (apertureMask <= 0.001) discard;

        vec3 V = normalize(vLocalViewDir);
        // Only project reticle when looking through the sight from the shooter's side (within ~45 deg cone)
        float axial = abs(V.z);
        float coneMask = smoothstep(0.72, 0.90, axial);
        if (coneMask <= 0.001) discard;

        // Collimated angular coordinates: ray angle relative to bore axis (local Z)
        vec2 ang = (V.xy / max(axial, 0.001)) * uReticleScale * uBoreSign;
        float r = length(ang);

        // 1) Crisp 2-MOA center red dot
        float centerDot = 1.0 - smoothstep(0.055, 0.095, r);

        // 2) 65-MOA EOTech-style outer circle ring with 4 cardinal tick marks
        float ring = 1.0 - smoothstep(0.022, 0.052, abs(r - 0.58));
        // Break ring slightly at diagonals for crisp tactical holographic styling
        float diagGap = smoothstep(0.10, 0.16, abs(abs(ang.x) - abs(ang.y)));
        ring *= mix(0.25, 1.0, diagGap);

        // 3) Four cardinal stadia ticks at 12, 3, 6, 9 o'clock
        float tickH = (1.0 - smoothstep(0.016, 0.036, abs(ang.y))) *
                      smoothstep(0.54, 0.58, abs(ang.x)) *
                      (1.0 - smoothstep(0.78, 0.82, abs(ang.x)));
        float tickV = (1.0 - smoothstep(0.016, 0.036, abs(ang.x))) *
                      smoothstep(0.54, 0.58, abs(ang.y)) *
                      (1.0 - smoothstep(0.78, 0.82, abs(ang.y)));

        // Subtle soft optical bloom halo around the center dot
        float halo = exp(-r * 6.5) * 0.22;

        float alpha = clamp(centerDot + ring * 0.88 + (tickH + tickV) * 0.92 + halo, 0.0, 1.0);
        alpha *= apertureMask * coneMask;
        if (alpha <= 0.004) discard;

        gl_FragColor = vec4(uColor * uIntensity * alpha, alpha);
      }
    `,
  });
}

/**
 * Convenience factory creating a cohesive material palette for LookDev studio & three booths.
 */
export function createVanguardMaterialLibrary(units = {}) {
  return {
    carPaint: createFlagshipCarPaintMaterial(),
    gunmetalAxial: createAnisotropicBrushedMetalMaterial({
      mode: 'axial',
      color: 0x333b46,
      roughness: 0.32,
      metalness: 0.9,
      anisotropy: 0.8,
      structureWear: true,
    }),
    aluminumAxial: createAnisotropicBrushedMetalMaterial({
      mode: 'axial',
      color: 0xb8c2ce,
      roughness: 0.26,
      metalness: 0.94,
      anisotropy: 0.75,
      structureWear: true,
    }),
    brakeDiscRadial: createAnisotropicBrushedMetalMaterial({
      mode: 'radial',
      color: 0x9aa3ad,
      roughness: 0.28,
      metalness: 0.95,
      anisotropy: 0.88,
      structureWear: false,
    }),
    carbonFiber: createCarbonFiberMaterial(),
    temperedTitanium: createTemperedTitaniumMaterial(),
    rubber: createElastomerRubberMaterial(),
    opticalLens: createOpticalLensMaterial(units),
    chromeReflector: createChromeReflectorMaterial(),
    redDotReticle: createParallaxRedDotMaterial(),
  };
}
