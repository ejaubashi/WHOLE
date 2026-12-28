import * as THREE from 'three/webgpu';
import { attribute, min, normalView, smoothstep, vec4 } from 'three/tsl';
import { CENTRE_Y } from '@/core/film';
import type { framing, StudioMotion } from '@/core/studio';

// Cut one closed shell into tetrahedra with inward-pointing tips.
// Each piece has a fixed pivot and angular velocity. Write the faces back
// to one mesh so all fragments share a single depth pass.
function cutShell() {
  const shell = new THREE.IcosahedronGeometry(0.52, 2);
  const position = shell.getAttribute('position');
  function corner(index: number) {
    const v = new THREE.Vector3().fromBufferAttribute(position, index);
    const { x, y, z } = v;
    const jitter = new THREE.Vector3(Math.sin(82 * y + x), Math.sin(72 * z - y), Math.cos(92 * x + z));
    // Project the shared corners onto a softened, elongated crystal.
    v.addScaledVector(jitter, 0.022);
    const norm = (v.x ** 6 + v.y ** 6 + v.z ** 6) ** (1 / 6);
    v.multiplyScalar(0.44 / norm);
    v.y *= 1.29;
    return v;
  }

  const pieces = Array.from({ length: position.count / 3 }, (_, i) => {
    const a = corner(3 * i);
    const b = corner(3 * i + 1);
    const c = corner(3 * i + 2);
    const centre = a.clone().add(b).add(c).divideScalar(3);
    const tip = centre.clone().setLength(centre.length() - 0.055 - (Math.sin(i * 16.23) + 1) * 0.045);
    const vertices = [a, b, c, a, tip, b, b, tip, c, c, tip, a].map(v => v.clone().sub(centre));
    const axis = new THREE.Vector3(Math.sin(4 * i), Math.cos(3 * i), Math.sin(i + 1)).normalize();
    return { centre, vertices, axis, speed: 0.28 + 0.9 * Math.sin(i * 162.63) ** 4 };
  });
  shell.dispose();
  return pieces;
}

export function createShards() {
  const pieces = cutShell();
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(new Float32Array(pieces.length * 12 * 3), 3);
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
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(motion.seconds * 0.13, motion.seconds * 0.24, 0.24));
    let index = 0;
    for (const piece of pieces) {
      centre.copy(piece.centre).applyQuaternion(turn).multiplyScalar(1 + piece.speed * flight * 2);
      centre.y += flight * 0.2 - fall;
      rotation.setFromAxisAngle(piece.axis, spin * (piece.speed * 4 + 0.6)).multiply(turn);
      for (const vertex of piece.vertices) {
        point.copy(vertex).applyQuaternion(rotation).multiplyScalar(0.992 - flight * 0.61).add(centre);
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
