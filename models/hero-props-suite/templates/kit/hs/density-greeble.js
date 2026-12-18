import { Vector3 } from 'three';
import { sceneUnits } from './normals.js';

export function densityGreeble(geometry, densityFn, options = {}) {
  const { unitScale } = sceneUnits(options);
  const { spacing = 0.1 * unitScale, denseThreshold = 0.6, maxCandidates = 10000, seed = 1 } = options;
  if (!(spacing > 0 && Number.isFinite(spacing) && denseThreshold > 0 && denseThreshold <= 1 &&
    Number.isSafeInteger(maxCandidates) && maxCandidates > 0)) throw new RangeError('Invalid density sampling parameters');
  const { position } = geometry.attributes;
  const vertex = offset => new Vector3().fromBufferAttribute(position, geometry.index?.getX(offset) ?? offset);
  const sites = [];
  let state = seed >>> 0;
  const random = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
  const count = geometry.index?.count ?? position.count;
  for (let offset = 0; offset < count; offset += 3) {
    const origin = vertex(offset);
    const edge = vertex(offset + 1).sub(origin), other = vertex(offset + 2).sub(origin);
    const normal = new Vector3().crossVectors(edge, other);
    const area = normal.length() / 2;
    if (!area) continue;
    normal.normalize();
    const tangent = edge.clone().normalize(), bitangent = new Vector3().crossVectors(normal, tangent);
    const samples = Math.ceil(area / (spacing * spacing));
    for (let sample = 0; sample < samples; sample++) {
      const radius = Math.sqrt((sample + 0.5) / samples), along = radius * random();
      const point = origin.clone().addScaledVector(edge, along).addScaledVector(other, radius - along);
      const density = densityFn(point.x, point.y, point.z);
      if (!(density >= 0 && density <= 1)) throw new RangeError('Expected density in [0,1]');
      if (density < denseThreshold || random() >= density) continue;
      sites.push({ position: point, normal: normal.clone(), tangent: tangent.clone(), bitangent: bitangent.clone(), density, faceIndex: offset / 3 });
      if (sites.length === maxCandidates) return sites;
    }
  }
  return sites;
}
