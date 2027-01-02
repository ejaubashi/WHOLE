import * as THREE from 'three/webgpu';
import { normalView, positionView, vec4 } from 'three/tsl';
import { DROPS, LENSES, WAVE_LIFE, dropAt, lensAt, rippleAt } from '@/core/kinetic';
import { CENTRE_Y, smooth } from '@/core/film';
import { sweep, type Form } from '@/core/sculpture';
import type { framing, StudioMotion } from '@/core/studio';

export function ribbonGeometry(form: Form) {
  const { indices, rest, flexed, held, open } = sweep(form);
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.morphAttributes.position = [];
  geometry.morphAttributes.normal = [];
  for (const pose of [flexed, held, open]) {
    if (!pose) continue;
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

export function createSculpture(waves: { value: THREE.Vector3 }[]) {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera();
  camera.position.z = 6;
  const material = new THREE.NodeMaterial();
  // Store signed distance from the lettering plane with a positive bias.
  // Alpha zero remains available for empty pixels and the analytic pass.
  material.fragmentNode = vec4(normalView, positionView.z.add(8));
  const shapes = new Map<Form, THREE.Mesh[]>();
  const root = new THREE.Group();
  scene.add(root);
  const pane = new THREE.SphereGeometry(1, 52, 18);
  const drop = new THREE.SphereGeometry(1, 14, 10);
  const sun = new THREE.InstancedMesh(pane, material, LENSES);
  const field = new THREE.InstancedMesh(drop, material, DROPS);
  for (const mesh of [sun, field]) {
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
  }
  const matrix = new THREE.Matrix4();
  const point = new THREE.Vector3();

  function light(t: number, drag: number) {
    for (let i = 0; i < LENSES; i++) {
      const { a, x, y, z, width } = lensAt(i, t, drag);
      const c = width * Math.cos(a), s = width * Math.sin(a);
      sun.setMatrixAt(i, matrix.set(
        c, 0, -.239 * s, x,
        0, .009, .227 * width, y,
        s, 0, .239 * c, z,
        0, 0, 0, 1,
      ));
    }
    sun.instanceMatrix.needsUpdate = true;
  }

  function ripple(t: number) {
    root.updateMatrix();
    for (let i = 0; i < DROPS; i++) {
      const { x, y, z, height, width, side } = dropAt(i, t);
      point.set(x, y, z).applyMatrix4(root.matrix);
      let pulse = 0;
      for (const { value: wave } of waves) {
        if (wave.z >= 0 && wave.z < WAVE_LIFE) {
          pulse += rippleAt(Math.hypot(point.x - wave.x, point.y - wave.y), wave.z);
        }
      }
      // Stretch towards the opposing wave while conserving drop volume.
      const stretch = Math.exp(pulse * .55);
      const r = width / Math.sqrt(stretch);
      field.setMatrixAt(i, matrix.makeScale(r, height * stretch, r).setPosition(x, y - .26 * side * pulse, z));
    }
    field.instanceMatrix.needsUpdate = true;
  }

  type Shape = Form | 'wave' | 'solar';
  let current: Shape | undefined;
  let meshes: THREE.Mesh[] = [];

  function selectForm(form: Shape, count = 1) {
    if (form === current) return;
    current = form;
    root.clear();
    if (form === 'wave' || form === 'solar') {
      root.add(form === 'wave' ? field : sun);
      return;
    }
    // A lift alternates two forms on every frame. Keep the morph weights
    // and mesh objects with each geometry instead of rebuilding them.
    let set = shapes.get(form);
    if (!set) {
      const geometry = ribbonGeometry(form);
      set = Array.from({ length: count }, () => new THREE.Mesh(geometry, material));
      shapes.set(form, set);
    }
    meshes = set;
    root.add(...meshes);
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
    root.rotation.set(pitch, lean, 0, 'XYZ');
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
        const released = smooth(0, .49, pulse);
        morph[0] = flex * .66 * (1 - released);
        morph[1] = smooth(.49, 1, pulse);
        morph[2] = released - morph[1];
        break;
      }
      case 'Light':
        selectForm('solar');
        root.rotation.set(.16 + pitch + .12 * Math.sin(t * .68), lean,
          -.23 + motion.sunOffset * .91 + .23 * Math.sin(t * .39), 'ZXY');
        light(t, shot ? .76 * shot.tilt : motion.sunOffset);
        break;
      case 'Touch':
        selectForm('wave');
        root.rotation.set(.182 + pitch, lean, .192 + .087 * Math.sin(t * .54));
        ripple(t);
        break;
      case 'Orbit':
        selectForm('orbit');
        root.rotation.set(pitch + .29 * Math.sin(t * .71 + 1.8), lean - .23 * Math.cos(t * .51), tilt - .23);
        meshes[0]!.scale.setScalar(1.083);
        meshes[0]!.morphTargetInfluences![0] = flex;
        break;
      case 'Bloom': {
        selectForm('bloom', 2);
        const open = shot?.bloom ?? pulse;
        root.rotation.set(-.98 + pitch + open * .511, lean - .248, .22);
        meshes.forEach((mesh, i) => {
          mesh.rotation.z = t * (i ? -.146 : .171) + i * .4 + open * (i ? -.65 : .47);
          mesh.scale.setScalar(i ? .622 : 1.078 - open * .067);
          mesh.position.z = i * .176 - .064;
          mesh.morphTargetInfluences![0] = i ? smooth(.23, 1, open) : smooth(0, .87, open);
        });
        break;
      }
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
      field.dispose();
      sun.dispose();
      pane.dispose();
      drop.dispose();
      shapes.forEach(set => set[0]!.geometry.dispose());
      material.dispose();
    },
  };
}
