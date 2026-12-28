import * as THREE from 'three/webgpu';
import { abs, attribute, dot, exp, uv, vec3, vec4 } from 'three/tsl';
import { FADE_SECONDS, SPARKS } from '@/core/starlight';
import type { StudioMotion } from '@/core/studio';

// All the sparks in a stroke share one additive draw. Keep the quads in
// the same world coordinates as the camera and pointer.
export function createStarlight() {
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(new Float32Array(SPARKS * 18), 3);
  const tints = new THREE.BufferAttribute(new Float32Array(SPARKS * 18), 3);
  const coords = new THREE.BufferAttribute(new Float32Array(SPARKS * 12), 2);
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] as const;
  for (let i = 0; i < coords.count; i++) {
    const [x, y] = corners[i % corners.length]!;
    coords.setXY(i, x, y);
  }
  geometry.setAttribute('position', positions.setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('tint', tints.setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('uv', coords);

  const material = new THREE.NodeMaterial();
  const p = uv();
  const r = dot(p, p);
  const flare = exp(abs(p.x.mul(p.y)).mul(-195)).mul(exp(r.mul(-4)));
  const light = exp(r.mul(-80)).add(exp(r.mul(-7)).mul(0.23)).add(flare.mul(0.5));
  material.fragmentNode = vec4(vec3(attribute('tint', 'vec3')).mul(light), 1);
  material.transparent = true;
  material.blending = THREE.AdditiveBlending;
  material.depthTest = material.depthWrite = false;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);

  function update(motion: StudioMotion) {
    let count = 0;
    for (const spark of motion.stars.sparks) {
      const age = motion.seconds - spark.born;
      if (age < 0 || age >= FADE_SECONDS) continue;
      const life = 1 - age / FADE_SECONDS;
      const x = spark.x + age * (spark.vx + 0.06 * Math.sin(2.4 * age + spark.x));
      const y = spark.y + age * (spark.vy + age * 0.038);
      const radius = spark.size * (0.6 + life * 0.6);
      for (const [u, v] of corners) {
        positions.setXYZ(count, x + u * radius, y + v * radius, 0);
        tints.setXYZ(count, (0.4 + life * 0.6) * life, life * life, life);
        count++;
      }
    }
    geometry.setDrawRange(0, count);
    positions.needsUpdate = tints.needsUpdate = count > 0;
  }
  return {
    update,
    render(renderer: THREE.WebGPURenderer, camera: THREE.Camera) {
      if (!geometry.drawRange.count) return;
      const clear = renderer.autoClear;
      renderer.autoClear = false;
      renderer.render(scene, camera);
      renderer.autoClear = clear;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
