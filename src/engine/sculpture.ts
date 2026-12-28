import * as THREE from 'three/webgpu';
import { normalView, positionView, vec4 } from 'three/tsl';
import { CENTRE_Y } from '@/core/film';
import { sweep, type Form } from '@/core/sculpture';
import type { framing, StudioMotion } from '@/core/studio';

export function ribbonGeometry(form: Form) {
  const rings = form === 'solar' ? 480 : form === 'bloom' ? 360 : 256;
  const sides = form === 'fold' ? 64 : 36;
  const { indices, rest, flexed } = sweep(form, rings, sides);
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.setAttribute('position', new THREE.BufferAttribute(flexed, 3));
  geometry.computeVertexNormals();
  geometry.morphAttributes.position = [geometry.getAttribute('position')];
  geometry.morphAttributes.normal = [geometry.getAttribute('normal')];
  geometry.deleteAttribute('normal');
  geometry.setAttribute('position', new THREE.BufferAttribute(rest, 3));
  geometry.computeVertexNormals();
  return geometry;
}

type Frame = ReturnType<typeof framing>;

export function createSculpture() {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera();
  camera.position.z = 6;
  const material = new THREE.NodeMaterial();
  // Store signed distance from the lettering plane with a positive bias.
  // Alpha zero remains available for empty pixels and the analytic pass.
  material.fragmentNode = vec4(normalView, positionView.z.add(8));
  const shapes = new Map<Form, THREE.BufferGeometry>();
  const root = new THREE.Group();
  scene.add(root);
  let current: Form | undefined;
  const meshes: THREE.Mesh[] = [];

  function selectForm(form: Form, count: number) {
    if (form === current) return;
    current = form;
    root.clear();
    meshes.length = 0;
    let geometry = shapes.get(form);
    if (!geometry) {
      geometry = ribbonGeometry(form);
      shapes.set(form, geometry);
    }
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(geometry, material);
      meshes.push(mesh);
      root.add(mesh);
    }
  }

  function update(motion: StudioMotion, frame: Frame, x: number, y: number, size: number, squash: number) {
    const { study, seconds: t, shot } = motion;
    root.visible = study.word !== 'Storm' && study.word !== 'Abyss' && study.word !== 'Aurora' && size > 0.001;
    if (!root.visible) return;
    camera.left = -frame.spanX / 2;
    camera.right = frame.spanX / 2;
    camera.top = CENTRE_Y * frame.spanY;
    camera.bottom = camera.top - frame.spanY;
    camera.updateProjectionMatrix();

    const lean = shot ? shot.pan * 3 : motion.lookX * 0.18 + motion.shiftX * 1.45;
    const pitch = shot ? shot.tilt * 0.28 : motion.lookY * 0.16 - motion.shiftY * 1.9;
    const pulse = shot?.pulse ?? motion.opening;
    const flex = 0.5 + Math.sin(t * 0.68 - 1.15) * 0.5;
    const tilt = shot?.tilt ?? motion.tilt;
    const scale = size * Math.min(1, frame.spanX / 2.45);
    root.position.set(x, y, 0);
    root.scale.set(scale * (1 + squash), scale * (1 - squash), scale);
    root.rotation.set(pitch, lean, 0);
    switch (study.word) {
      case 'Whole':
        selectForm('fold', 1);
        root.rotation.set(0.38 + pitch + Math.sin(t * 0.32) * 0.32, lean + 0.31 * Math.cos(t * 0.42), t * 0.13 - 1.22);
        meshes[0]!.morphTargetInfluences![0] = flex * 0.66 + pulse * 0.34;
        break;
      case 'Light':
        selectForm('solar', 1);
        root.rotation.set(0.46 + pitch, 0.32 + lean + motion.sunOffset * 0.52, t * 0.11);
        meshes[0]!.morphTargetInfluences![0] = flex;
        break;
      case 'Touch':
        selectForm('wave', 3);
        root.rotation.set(0.92 + pitch, lean + 0.12, -0.5);
        meshes.forEach((mesh, i) => {
          mesh.rotation.set(0.13 * Math.sin(t + i), 0.13 * i, t * 0.37 + i * 0.75);
          mesh.scale.setScalar(0.76 + 0.27 * i + pulse * 0.12);
          mesh.morphTargetInfluences![0] = flex;
        });
        break;
      case 'Orbit':
        selectForm('orbit', 3);
        root.rotation.z = tilt;
        meshes.forEach((mesh, i) => {
          mesh.rotation.set(0.63 + i * 0.43, 0.42 * Math.cos(t * 0.56 + i * 1.7), 0.75 * i + t * 0.14);
          mesh.scale.setScalar(0.82 + 0.18 * i);
          mesh.morphTargetInfluences![0] = flex;
        });
        break;
      case 'Bloom':
        selectForm('bloom', 2);
        meshes.forEach((mesh, i) => {
          mesh.rotation.z = t * (i ? -0.11 : 0.12) + i * 0.4;
          mesh.scale.setScalar(i ? 0.64 : 1.08);
          mesh.position.z = i * 0.19;
          mesh.morphTargetInfluences![0] = shot?.bloom ?? pulse;
        });
        break;
    }
  }

  return {
    update,
    render(renderer: THREE.WebGPURenderer) {
      if (!root.visible) return;
      const clear = renderer.autoClear;
      renderer.autoClear = false;
      renderer.render(scene, camera);
      renderer.autoClear = clear;
    },
    dispose() {
      shapes.forEach(geometry => geometry.dispose());
      material.dispose();
    },
  };
}
