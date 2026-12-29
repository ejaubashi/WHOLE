import * as THREE from 'three/webgpu';
import { normalView, positionView, vec4 } from 'three/tsl';
import { CENTRE_Y } from '@/core/film';
import { sweep, type Form } from '@/core/sculpture';
import type { framing, StudioMotion } from '@/core/studio';

export function ribbonGeometry(form: Form) {
  const { indices, rest, flexed, held } = sweep(form);
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.morphAttributes.position = [];
  geometry.morphAttributes.normal = [];
  for (const pose of held ? [flexed, held] : [flexed]) {
    const position = new THREE.BufferAttribute(pose, 3);
    geometry.setAttribute('position', position);
    geometry.computeVertexNormals();
    geometry.morphAttributes.position.push(position);
    geometry.morphAttributes.normal.push(geometry.getAttribute('normal'));
    geometry.deleteAttribute('normal');
  }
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

    // Let the idle parallax settle as the rings align, even if the pointer
    // is off centre. An intentional drag still turns the aligned rings.
    const parallax = study.word === 'Whole' ? 1 - motion.opening : 1;
    const lean = shot ? shot.pan * 3 : motion.lookX * 0.18 * parallax + motion.shiftX * 1.45;
    const pitch = shot ? shot.tilt * 0.28 : motion.lookY * 0.16 * parallax - motion.shiftY * 1.9;
    const pulse = shot?.pulse ?? motion.opening;
    const flex = 0.5 + Math.sin(t * 0.68 - 1.15) * 0.5;
    const tilt = shot?.tilt ?? motion.tilt;
    const scale = size * Math.min(1, frame.spanX / 2.45);
    root.position.set(x, y, 0);
    root.scale.set(scale * (1 + squash), scale * (1 - squash), scale);
    root.rotation.set(pitch, lean, 0);
    switch (study.word) {
      case 'Whole': {
        selectForm('fold', 1);
        const idle = 1 - pulse;
        root.rotation.set(
          pitch + (.17 + Math.sin(t * .32) * .18) * idle,
          lean + .26 * Math.cos(t * .42) * idle,
          .82 * Math.sin(t * .25 - .97) * idle,
        );
        const morph = meshes[0]!.morphTargetInfluences!;
        morph[0] = flex * .66 * idle;
        morph[1] = pulse;
        break;
      }
      case 'Light':
        selectForm('solar', 1);
        root.rotation.set(0.362 + pitch, 0.23 + lean + motion.sunOffset * 0.52, t * 0.11);
        meshes[0]!.morphTargetInfluences![0] = flex;
        break;
      case 'Touch':
        selectForm('wave', 3);
        root.rotation.set(1.14 + pitch, lean + .035, .12);
        meshes.forEach((mesh, i) => {
          const age = (shot ? shot.local % 2 - 1 : t - motion.waves[0]!.start) - i * .12;
          const ring = age >= 0 ? Math.sin(age * 8) * Math.exp(-age * 2.6) : 0;
          mesh.rotation.set(.03 * Math.sin(t + i), .035 * i, t * .234 + i * .23);
          mesh.position.z = .301 + (1 - i) * .096 + ring * .185;
          mesh.scale.setScalar(.62 + .346 * i + pulse * .043 + ring * .088);
          mesh.morphTargetInfluences![0] = .5 + .5 * Math.sin(t * 1.24 - i * .87);
        });
        break;
      case 'Orbit':
        selectForm('orbit', 3);
        root.rotation.z = tilt - .17;
        meshes.forEach((mesh, i) => {
          mesh.rotation.set(.68 + i * .19, .74 * Math.cos(t * .41 + i * 2.1), 2.4 * i + t * (.21 + i * .042));
          mesh.scale.setScalar(0.88 + .175 * i);
          mesh.morphTargetInfluences![0] = flex;
        });
        break;
      case 'Bloom':
        selectForm('bloom', 2);
        root.rotation.set(.19 + pitch, lean - .24, 0);
        meshes.forEach((mesh, i) => {
          mesh.rotation.z = t * (i ? -0.11 : 0.12) + i * 0.4;
          mesh.scale.setScalar(i ? .646 : 1.043);
          mesh.position.z = i * 0.21;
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
