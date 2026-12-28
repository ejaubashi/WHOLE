import type * as THREE from 'three/webgpu';
import { exp, length, sin, vec2, vec3 } from 'three/tsl';
import type { View } from './view';

type F = THREE.Node<'float'>;
type V2 = THREE.Node<'vec2'>;
const glow = (x: F) => exp(x.mul(x).negate());

// Two quiet folds of light follow the brush. Keep the centre dark so the
// moving glass and the individual sparks stay clearly silhouetted.
export function createPolarSky(view: View, steer: V2, power: F) {
  const { aspect, time: t } = view;
  return (source: V2) => {
    const p = source.sub(0.5).mul(vec2(aspect, 1));
    const axis = p.x.add(p.y.mul(0.55)).sub(steer.x.mul(0.18));
    const wave = sin(axis.mul(4.5).sub(t.mul(0.25))).mul(0.16).add(p.y).add(steer.y.mul(0.2));
    const veil = glow(wave.add(0.19).mul(4.6)).mul(glow(axis.add(0.31).mul(2.2)));
    const wash = glow(wave.sub(0.1).mul(3.1)).mul(glow(axis.sub(0.26).mul(2.9)));
    const focus = glow(length(p.mul(vec2(1.7, 16)).sub(vec2(steer.x.mul(0.28), 3.17))).mul(1.9));
    const sky = vec3(0.026, 0.036, 0.069).add(vec3(0.02, 0.068, 0.083).mul(focus));
    return sky.add(vec3(0.01, 0.71, 0.57).mul(veil).add(vec3(0.44, 0.17, 0.89).mul(wash)).mul(power.mul(0.4).add(0.23)));
  };
}
