import * as THREE from 'three/webgpu';
import { normalView, positionView, vec4 } from 'three/tsl';
import { PIN_STEP, WAVE_LIFE, pinPulse, pinSites, pinTip } from '@/core/pins';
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

export function createSculpture(waves: { value: THREE.Vector3 }[]) {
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
  const sites = pinSites();
  const radius = PIN_STEP * .45;
  const shaft = .45;
  const pin = new THREE.CapsuleGeometry(radius, shaft, 4, 12).rotateX(Math.PI / 2);
  const field = new THREE.InstancedMesh(pin, material, sites.length);
  field.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  field.frustumCulled = false;
  const matrix = new THREE.Matrix4();
  const point = new THREE.Vector3();

  function ripple(t: number) {
    // Project the unperturbed tips into the tap plane. Their displacement
    // must not change the arrival time of a second wave.
    root.updateMatrix();
    for (let i = 0; i < sites.length; i++) {
      const { x, y } = sites[i]!;
      let top = pinTip(x, y, t);
      point.set(x, y, top).applyMatrix4(root.matrix);
      for (const { value: wave } of waves) {
        if (wave.z >= 0 && wave.z < WAVE_LIFE) {
          top += pinPulse(Math.hypot(point.x - wave.x, point.y - wave.y), wave.z);
        }
      }
      const base = -.47 + .081 * Math.sin(x * 4 + y * 3 + t);
      const length = Math.max(.095, top - base);
      field.setMatrixAt(i, matrix.makeScale(1, 1, length / (shaft + 2 * radius)).setPosition(x, y, base + length / 2));
    }
    field.instanceMatrix.needsUpdate = true;
  }

  let current: Form | 'wave' | undefined;
  const meshes: THREE.Mesh[] = [];

  function selectForm(form: Form | 'wave', count: number) {
    if (form === current) return;
    current = form;
    root.clear();
    meshes.length = 0;
    if (form === 'wave') {
      root.add(field);
      return;
    }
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
        morph[0] = flex * .66 * idle;
        morph[1] = pulse;
        break;
      }
      case 'Light':
        selectForm('solar', 1);
        root.rotation.set(-1.473 + pitch + .089 * Math.sin(t * .68), lean,
          .38 + motion.sunOffset * .91 + .14 * Math.sin(t * .39), 'ZXY');
        meshes[0]!.morphTargetInfluences![0] = flex * .62 + .38 * Math.abs(motion.sunOffset);
        break;
      case 'Touch':
        selectForm('wave', 1);
        root.rotation.set(-1.188 + pitch * .54, lean + .035, .39 + .13 * Math.sin(t * .54));
        ripple(t);
        break;
      case 'Orbit':
        selectForm('orbit', 2);
        root.rotation.z = tilt - .17;
        meshes.forEach((mesh, i) => {
          mesh.rotation.set((i ? -.88 : .7) + .149 * Math.sin(t * .59),
            .42 * Math.cos(t * .41 + i * 2.1), i * 2.89 + t * (i ? -.33 : .29));
          mesh.scale.setScalar(i ? .91 : 1.135);
          mesh.morphTargetInfluences![0] = flex;
        });
        break;
      case 'Bloom':
        selectForm('bloom', 2);
        root.rotation.set(.38 + pitch - pulse * .21, lean - .39 + pulse * .23, 0);
        meshes.forEach((mesh, i) => {
          mesh.rotation.z = t * (i ? -0.11 : 0.12) + i * 0.4;
          mesh.scale.setScalar(i ? .594 : 1.046);
          mesh.position.z = (i - .56) * .251;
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
      field.dispose();
      pin.dispose();
      shapes.forEach(geometry => geometry.dispose());
      material.dispose();
    },
  };
}
