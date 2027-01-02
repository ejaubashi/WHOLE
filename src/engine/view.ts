import * as THREE from 'three/webgpu';
import { normalize, uniform, uv, vec2 } from 'three/tsl';
import type { CameraBasis } from '@/core/camera';

export const DOMAIN_HALF = 1;

export function createView(cutout = false) {
  const camPos = uniform(new THREE.Vector3(0, 0, 4));
  const camFwd = uniform(new THREE.Vector3(0, 0, -1));
  const camRight = uniform(new THREE.Vector3(1, 0, 0));
  const camUp = uniform(new THREE.Vector3(0, 1, 0));
  const time = uniform(0);
  const matte = uniform(0);
  const dissolve = uniform(0);
  const aspect = uniform(1);
  const pointerOrigin = uniform(new THREE.Vector3(0, 0, 4));
  const pointerDir = uniform(new THREE.Vector3(0, 0, -1));
  const pointerStrength = uniform(0);

  const ndc = () => {
    const st = uv();
    return vec2(st.x.mul(2).sub(1), st.y.mul(-2).add(1));
  };

  const rayDir = () => {
    const p = ndc();
    return normalize(camFwd.add(camRight.mul(p.x)).add(camUp.mul(p.y)));
  };

  const setCamera = (basis: CameraBasis, viewAspect: number): void => {
    camPos.value.set(...basis.position);
    camFwd.value.set(...basis.forward);
    camRight.value.set(...basis.right);
    camUp.value.set(...basis.up);
    aspect.value = viewAspect;
  };

  return { cutout, matte, dissolve, camPos, camFwd, camRight, camUp, time, aspect, pointerOrigin, pointerDir, pointerStrength, ndc, rayDir, setCamera };
}

export type View = ReturnType<typeof createView>;
