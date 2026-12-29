import * as THREE from 'three/webgpu';
import { attribute, min, normalView, smoothstep, vec4 } from 'three/tsl';
import { CENTRE_Y } from '@/core/film';
import type { framing, StudioMotion } from '@/core/studio';

// Grow two interlocking spirals of faceted quartz. All eight faces of a
// crystal share a pivot, so a lightning strike can spin each one freely.
function crystals() {
  const count = 132;
  return Array.from({ length: count }, (_, i) => {
    const f = (i >> 1) / (count / 2 - 1);
    const y = 2 * f - 1;
    const a = 11.8 * f + i % 2 * Math.PI;
    const radial = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const tangent = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
    const axis = new THREE.Vector3(Math.sin(4 * i), Math.cos(3 * i), Math.sin(i + 1)).normalize();
    const length = (.125 + .101 * Math.sin(17.2 * i) ** 2) * (1 - .24 * y * y);
    const height = new THREE.Vector3(0, 1, 0);
    const radius = .19 + .296 * Math.sin(Math.PI * f) + .014 * Math.cos(i * 16);
    const centre = radial.clone().multiplyScalar(radius).addScaledVector(height, .694 * y);
    const tip = radial.clone().multiplyScalar(.058).addScaledVector(tangent, length).addScaledVector(height, length * .64);
    const root = radial.clone().multiplyScalar(-.09).addScaledVector(tangent, -.9 * length).addScaledVector(height, -length * .5);
    const x = radial.clone().multiplyScalar(.052);
    const z = height.clone().multiplyScalar(.083).addScaledVector(tangent, -.037);
    const belt = [x, z, x.clone().negate(), z.clone().negate()];
    const vertices = belt.flatMap((p, j) => {
      const q = belt[(j + 1) % 4]!;
      return [tip, p, q, root, q, p];
    });
    return { centre, vertices, axis, speed: .32 + .85 * Math.sin(i * 162.63) ** 4 };
  });
}

export function createShards() {
  const pieces = crystals();
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(new Float32Array(pieces.length * 24 * 3), 3);
  positions.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', positions);
  const edges = new Float32Array(positions.count * 3);
  for (let i = 0; i < positions.count; i++) edges[3 * i + i % 3] = 1;
  geometry.setAttribute('barycentric', new THREE.BufferAttribute(edges, 3));
  const bary = attribute('barycentric', 'vec3');
  const material = new THREE.NodeMaterial();
  // Store a smaller optical thickness at each bevel for the composite pass.
  const bevel = smoothstep(0, 0.068, min(bary.x, min(bary.y, bary.z)));
  material.fragmentNode = vec4(normalView, bevel.mul(0.018).add(0.004));
  const shell = new THREE.Mesh(geometry, material);
  shell.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(shell);
  const camera = new THREE.OrthographicCamera();
  camera.position.z = 6;
  const centre = new THREE.Vector3();
  const point = new THREE.Vector3();
  const rotation = new THREE.Quaternion();

  function update(motion: StudioMotion, frame: ReturnType<typeof framing>, x: number, y: number, size: number) {
    camera.left = -frame.spanX / 2;
    camera.right = frame.spanX / 2;
    camera.top = CENTRE_Y * frame.spanY;
    camera.bottom = camera.top - frame.spanY;
    camera.updateProjectionMatrix();
    shell.position.set(x, y, 0);
    shell.scale.setScalar(size * 0.93);
    const { flight, spin, fall } = motion.strike;
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(motion.seconds * .25) * .28, motion.seconds * .53, -.52 + motion.wind * .29));
    const scatter = flight ** 1.65;
    let index = 0;
    for (const piece of pieces) {
      centre.copy(piece.centre);
      const burst = 1 + piece.speed * scatter * 2;
      centre.x *= burst;
      centre.z *= burst;
      centre.y *= 1 + piece.speed * scatter * .42;
      centre.applyQuaternion(turn);
      centre.y += flight * .09 - fall;
      rotation.setFromAxisAngle(piece.axis, spin * flight * (piece.speed * 4 + 0.6)).multiply(turn);
      for (const vertex of piece.vertices) {
        point.copy(vertex).applyQuaternion(rotation).multiplyScalar(1 - scatter * .54).add(centre);
        positions.setXYZ(index++, point.x, point.y, point.z);
      }
    }
    positions.needsUpdate = true;
    geometry.computeVertexNormals();
  }

  return {
    update,
    render(renderer: THREE.WebGPURenderer) {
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
