import * as THREE from 'three/webgpu';
import { attribute, min, normalView, smoothstep, vec4 } from 'three/tsl';
import { CENTRE_Y } from '@/core/film';
import type { framing, StudioMotion } from '@/core/studio';

// Cut both halves along a zigzag fault. Each triangular prism has a
// separate pivot, allowing the two ridges to shear past one another.
function crystals() {
  const rows = 13, columns = 4;
  return Array.from({ length: 2 * columns * rows }, (_, i) => {
    const side = i % 2 ? 1 : -1;
    const row = Math.floor(i / (2 * columns));
    const col = Math.floor(i / 2) % columns;
    const phase = col / columns;
    const u = row / (rows - 1);
    const v = 2 * u - 1;
    const fault = .39 * v - .233 * Math.tanh(14 * v);
    const outer = .58 * (1 - v * v) ** .68 + .037;
    const jag = .07 * Math.cos(i * 16.65);
    const a = (col + .44 * v) * 2 * Math.PI / columns;
    const reach = outer * (.66 + .318 * Math.sin(row * .6 + phase));
    const x = fault + side * (.226 + .519 * reach + jag);
    const y = .752 * v - .083 * side;
    const z = .239 * Math.sin(a) * (1 - .72 * v * v);
    const centre = new THREE.Vector3(x, y, z);
    const axis = new THREE.Vector3(Math.sin(4 * i), Math.cos(3 * i), Math.sin(i + 1)).normalize();
    const length = (.122 + reach * .625) * (.8 + .22 * Math.cos(a));
    const dx = .079 * Math.cos(a);
    const h = .046 + .023 * Math.cos(i * 67);
    const upper = [
      new THREE.Vector3(-length, h, dx),
      new THREE.Vector3(.254 * length, h, .122),
      new THREE.Vector3(length, h * .21, -.082),
    ];
    const lower = upper.map(p => new THREE.Vector3(.924 * p.x, -h, p.z - .021));
    const vertices = [upper[0]!, upper[1]!, upper[2]!, lower[0]!, lower[2]!, lower[1]!];
    for (let j = 0; j < 3; j++) {
      const k = (j + 1) % 3;
      vertices.push(upper[j]!, lower[j]!, lower[k]!, upper[j]!, lower[k]!, upper[k]!);
    }
    const step = new THREE.Vector3(side * (.057 + .043 * Math.cos(3 * a)), .061 * side, 0);
    return { centre, vertices, axis, step, speed: .32 + .85 * Math.sin(i * 162.63) ** 4 };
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
    const rift = .9 + .55 * Math.sin(t * 1.37);
    turn.setFromEuler(pose.set(.27 + .151 * Math.sin(t * .53), .57 * Math.cos(t * .71) + motion.wind * 1.5,
      -.29 + Math.cos(t * .38) * .17 + motion.wind * .57, 'ZXY'));
    const scatter = flight ** 1.65;
    let index = 0;
    for (const piece of pieces) {
      centre.copy(piece.centre).addScaledVector(piece.step, rift);
      const burst = 1 + piece.speed * scatter * 1.46;
      centre.x *= burst;
      centre.z *= burst;
      centre.y *= 1 + piece.speed * scatter * .42;
      centre.applyQuaternion(turn);
      centre.y += flight * .09 - fall;
      rotation.setFromAxisAngle(piece.axis, piece.speed * (.248 + .311 * rift) + spin * flight * (piece.speed * 4 + 0.6)).multiply(turn);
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
