// Diagnostic & Structure-Aware Hard-Surface Materials:
// 1. Zebra Stripes (Class-A G0/G1/G2 automotive reflection continuity inspection)
// 2. Neutral Clay (Milestone clay-mode acceptance studio material)
// 3. Industrial Red-Wax MatCap (exposes surface ripples and bevel continuity)
// 4. Curvature & Cavity AO Visualizer + Structure-Aware Weathered Metallic PBR
import * as THREE from 'three';

/**
 * Class-A Automotive Zebra Stripes Shader:
 * Projects high-contrast sinusoidal reflection stripes onto view-reflected normal vector.
 * - Broken stripe = G0 sharp edge / seam
 * - Kinked stripe = G1 tangent but curvature break
 * - Smooth flowing stripe = G2 Class-A curvature continuity
 */
export function createZebraMaterial({ stripes = 18.0, contrast = 0.92, axis = [0, 1, 0] } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uStripes: { value: stripes },
      uContrast: { value: contrast },
      uAxis: { value: new THREE.Vector3(...axis).normalize() },
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <batching_pars_vertex>
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        #include <batching_vertex>
        vec4 localPos = vec4(position, 1.0);
        vec3 localNormal = normal;
        #ifdef USE_BATCHING
          localPos = batchingMatrix * localPos;
          mat3 bm = mat3(batchingMatrix);
          localNormal /= vec3(dot(bm[0], bm[0]), dot(bm[1], bm[1]), dot(bm[2], bm[2]));
          localNormal = bm * localNormal;
        #endif
        #ifdef USE_INSTANCING
          localPos = instanceMatrix * localPos;
          mat3 im = mat3(instanceMatrix);
          localNormal /= vec3(dot(im[0], im[0]), dot(im[1], im[1]), dot(im[2], im[2]));
          localNormal = im * localNormal;
        #endif
        mat3 mm = mat3(modelMatrix);
        localNormal /= vec3(dot(mm[0], mm[0]), dot(mm[1], mm[1]), dot(mm[2], mm[2]));
        vec4 wp = modelMatrix * localPos;
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mm * localNormal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uStripes;
      uniform float uContrast;
      uniform vec3 uAxis;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 R = reflect(-V, N);
        float coord = dot(R, uAxis);
        float band = smoothstep(-0.08, 0.08, sin(coord * uStripes * 3.14159265));
        float col = mix(1.0 - uContrast, 0.98, band);
        // Subtle Fresnel rim to keep silhouette readable
        float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.12;
        gl_FragColor = vec4(vec3(col) + fres, 1.0);
      }
    `,
  });
}

/**
 * Neutral Studio Clay material for Milestone clay-mode acceptance (matte warm grey, zero post tricks).
 */
export function createClayMaterial({ color = 0xb8b5ae, roughness = 0.62 } = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness: 0.04,
  });
}

/**
 * Procedural Automotive Red-Clay / Studio Specular MatCap Shader (no external texture needed).
 */
export function createMatCapMaterial({ baseColor = [0.55, 0.16, 0.12], specColor = [1.0, 0.92, 0.88] } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uBase: { value: new THREE.Color(...baseColor) },
      uSpec: { value: new THREE.Color(...specColor) },
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <batching_pars_vertex>
      varying vec3 vViewNormal;
      void main() {
        #include <batching_vertex>
        #include <beginnormal_vertex>
        #include <defaultnormal_vertex>
        #include <begin_vertex>
        #include <project_vertex>
        vViewNormal = normalize(transformedNormal);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uBase;
      uniform vec3 uSpec;
      varying vec3 vViewNormal;
      void main() {
        vec3 N = normalize(vViewNormal);
        vec3 L1 = normalize(vec3(0.45, 0.72, 0.52));
        vec3 L2 = normalize(vec3(-0.65, -0.25, 0.65));
        float diff = max(dot(N, L1), 0.0) * 0.85 + max(dot(N, L2), 0.0) * 0.25 + 0.14;
        vec3 H1 = normalize(L1 + vec3(0.0, 0.0, 1.0));
        float spec = pow(max(dot(N, H1), 0.0), 48.0) * 0.85;
        float rim = pow(1.0 - max(N.z, 0.0), 2.5) * 0.22;
        vec3 col = uBase * diff + uSpec * (spec + rim);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * Debug visualizer for baked `aCurvature` (red=convex wear ridge, blue=concave crevice) & `aCavityAO` (brightness).
 */
export function createCurvatureDebugMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
      #include <common>
      #include <batching_pars_vertex>
      attribute float aCurvature;
      attribute float aCavityAO;
      varying float vCurv;
      varying float vAO;
      void main() {
        #include <batching_vertex>
        #include <begin_vertex>
        #include <project_vertex>
        vCurv = aCurvature;
        vAO = aCavityAO;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vCurv;
      varying float vAO;
      void main() {
        vec3 convexCol = vec3(1.0, 0.35, 0.15);
        vec3 concaveCol = vec3(0.15, 0.45, 0.95);
        vec3 base = vec3(0.55);
        vec3 c = vCurv >= 0.0 ? mix(base, convexCol, clamp(vCurv, 0.0, 1.0))
                              : mix(base, concaveCol, clamp(-vCurv, 0.0, 1.0));
        gl_FragColor = vec4(c * mix(0.25, 1.0, clamp(vAO, 0.0, 1.0)), 1.0);
      }
    `,
  });
}

/**
 * Structure-Aware Hard-Surface PBR Material:
 * Patches MeshPhysicalMaterial to read pre-baked `aCurvature` & `aCavityAO` vertex attributes:
 * - Convex machined edges expose bright bare metal (higher metalness, lower roughness)
 * - Occluded crevices accumulate dark oil/grime (lower albedo, higher roughness)
 */
export function createStructureWeatheredMaterial({
  color = 0x2a323c,
  edgeColor = 0xcfd6de,
  grimeColor = 0x100e0c,
  roughness = 0.38,
  metalness = 0.65,
  clearcoat = 0.0,
  clearcoatRoughness = 0.08,
  edgeThreshold = 0.22,
  edgeStrength = 0.85,
  grimeStrength = 0.75,
} = {}) {
  const mat = new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness,
    clearcoat,
    clearcoatRoughness,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uEdgeColor = { value: new THREE.Color(edgeColor) };
    shader.uniforms.uGrimeColor = { value: new THREE.Color(grimeColor) };
    shader.uniforms.uEdgeThreshold = { value: edgeThreshold };
    shader.uniforms.uEdgeStrength = { value: edgeStrength };
    shader.uniforms.uGrimeStrength = { value: grimeStrength };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aCurvature;
        attribute float aCavityAO;
        varying float vCurvature;
        varying float vCavityAO;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vCurvature = aCurvature;
        vCavityAO = aCavityAO;`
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
        varying float vCurvature;
        varying float vCavityAO;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float edgeWear = smoothstep(uEdgeThreshold, 0.95, vCurvature) * uEdgeStrength;
        float cavityDirt = (1.0 - clamp(vCavityAO, 0.0, 1.0)) * uGrimeStrength;
        diffuseColor.rgb = mix(diffuseColor.rgb, uEdgeColor, edgeWear);
        diffuseColor.rgb = mix(diffuseColor.rgb, uGrimeColor, cavityDirt * 0.7);`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float ewR = smoothstep(uEdgeThreshold, 0.95, vCurvature) * uEdgeStrength;
        float cdR = (1.0 - clamp(vCavityAO, 0.0, 1.0)) * uGrimeStrength;
        roughnessFactor = clamp(roughnessFactor - ewR * 0.25 + cdR * 0.35, 0.05, 0.98);`
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        float ewM = smoothstep(uEdgeThreshold, 0.95, vCurvature) * uEdgeStrength;
        float cdM = (1.0 - clamp(vCavityAO, 0.0, 1.0)) * uGrimeStrength;
        metalnessFactor = clamp(metalnessFactor + ewM * 0.35 - cdM * 0.5, 0.0, 1.0);`
      );
  };
  mat.customProgramCacheKey = () => 'hs-structure-weathered-v1';
  return mat;
}
