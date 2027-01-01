import * as THREE from 'three/webgpu';
import { attribute, min, normalView, smoothstep, vec4 } from 'three/tsl';
import { CENTRE_Y } from '@/core/film';
import type { framing, StudioMotion } from '@/core/studio';

// Cut an icosphere into individual triangular prisms. The polar caps
// bend away from the core, revealing a seam of fractured crystal.
function crystals() {
  const globe = new THREE.IcosahedronGeometry(.723, 2);
  const corners = globe.getAttribute('position');
  const pieces = Array.from({ length: corners.count / 3 }, (_, i) => {
    const outer = [0, 1, 2].map(j => new THREE.Vector3().fromBufferAttribute(corners, i * 3 + j));
    const centre = outer.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(3);
    const normal = centre.clone().normalize();
    const axis = new THREE.Vector3(Math.sin(4 * i), Math.cos(3 * i), Math.sin(i + 1)).normalize();
    const depth = .097 + .038 * Math.sin(i * 35);
    const inner = outer.map(p => p.clone().sub(centre).multiplyScalar(.69).addScaledVector(normal, -depth));
    outer.forEach(p => p.sub(centre).multiplyScalar(.928));
    const vertices = [outer[0]!, outer[1]!, outer[2]!, inner[0]!, inner[2]!, inner[1]!];
    for (let j = 0; j < 3; j++) {
      const k = (j + 1) % 3;
      vertices.push(outer[j]!, inner[j]!, inner[k]!, outer[j]!, inner[k]!, outer[k]!);
    }
    const bore = new THREE.Vector3(normal.x, normal.y, 0).normalize();
    const step = bore.multiplyScalar(Math.abs(normal.z) ** 2 * (.18 + .16 * Math.cos(i * 4) ** 2));
    return { centre, vertices, axis, step, speed: .32 + .85 * Math.sin(i * 162.63) ** 4 };
  });
  globe.dispose();
  return pieces;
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
  const turn = new THREE.Quaternion();
  const pose = new THREE.Euler();

  function update(motion: StudioMotion, frame: ReturnType<typeof framing>, x: number, y: number, size: number) {
    camera.left = -frame.spanX / 2;
    camera.right = frame.spanX / 2;
    camera.top = CENTRE_Y * frame.spanY;
    camera.bottom = camera.top - frame.spanY;
    camera.updateProjectionMatrix();
    shell.position.set(x, y, 0);
    shell.scale.setScalar(size * 0.93);
    const { flight, spin, fall } = motion.strike;
    const t = motion.seconds;
    const rift = 1.02 + .21 * Math.sin(t * 1.37);
    turn.setFromEuler(pose.set(.21 * Math.sin(t * .53), .26 * Math.cos(t * .71) + motion.wind * 1.5, t * .25 + motion.wind * .73, 'ZXY'));
    const scatter = flight ** 1.65;
    let index = 0;
    for (const piece of pieces) {
      centre.copy(piece.centre).addScaledVector(piece.step, rift);
      const burst = 1 + piece.speed * scatter * 1.55;
      centre.x *= burst;
      centre.z *= burst;
      centre.y *= 1 + piece.speed * scatter * .42;
      centre.applyQuaternion(turn);
      centre.y += flight * .09 - fall;
      rotation.setFromAxisAngle(piece.axis, .32 * piece.speed * rift + spin * flight * (piece.speed * 4 + 0.6)).multiply(turn);
      for (const vertex of piece.vertices) {
        point.copy(vertex).applyQuaternion(rotation).multiplyScalar(1 - scatter * .47).add(centre);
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
