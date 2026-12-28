// Sweep an elliptical section along a closed space curve. The section can
// roll independently of the centreline, like a ribbon with rounded edges.
export type Form = 'fold' | 'solar' | 'wave' | 'orbit' | 'bloom' | 'silk';

const { sin, cos, PI, hypot } = Math;
const turn = PI * 2;

function section(form: Form, u: number, flex: number) {
  let r, z, width, depth, roll;
  switch (form) {
    case 'fold': {
      const sway = 0.92 * flex;
      r = 0.52 + 0.035 * cos(3 * u + sway) + 0.051 * sin(2 * u - 0.4);
      z = 0.205 * sin(2 * u + 0.15 + sway) + 0.036 * cos(3 * u);
      width = 0.312 + 0.036 * sin(2 * u + 1.4) + 0.013 * flex;
      depth = 0.104 + 0.02 * cos(2 * u - 0.6);
      roll = u + 0.22 * sin(3 * u + 0.4) + 0.85 * flex + 0.3;
      break;
    }
    case 'solar': {
      const pleat = 0.5 + 0.5 * cos(40 * u);
      r = 0.5 + 0.019 * cos(u * 3);
      z = 0.14 * sin(u * 3 + flex);
      width = 0.192 + 0.024 * pleat;
      depth = 0.12 + 0.043 * pleat;
      roll = u * 2 + 0.84 * flex;
      break;
    }
    case 'wave':
      r = 0.6 + 0.031 * sin(3 * u + flex);
      z = (0.068 + flex * 0.07) * sin(4 * u);
      width = 0.048 + 0.012 * sin(4 * u);
      depth = 0.076;
      roll = u * 2;
      break;
    case 'orbit':
      r = 0.69;
      z = 0.08 * sin(u * 2 + flex);
      width = 0.064;
      depth = 0.019;
      roll = u + 0.48 * flex;
      break;
    case 'bloom': {
      const petal = 0.5 + 0.5 * cos(9 * u);
      r = 0.314 + 0.144 * petal + 0.153 * flex;
      z = (0.13 - flex * 0.066) * sin(9 * u + 0.45) + 0.08 * cos(3 * u);
      width = 0.089 + 0.069 * petal + 0.026 * flex;
      depth = 0.084;
      roll = 0.86 * sin(u * 9) + 0.42 * flex;
      break;
    }
    case 'silk':
      return {
        x: 0.57 * sin(u), y: (0.36 + flex * 0.085) * sin(2 * u),
        z: 0.275 * cos(u) + 0.105 * sin(3 * u),
        width: 0.18 + 0.046 * sin(u * 3), depth: 0.064,
        roll: 2 * u + flex * 0.95,
      };
  }
  return { x: r * cos(u), y: r * sin(u), z, width, depth, roll };
}

// The topology is shared by the relaxed and flexed poses. Weld both
// seams so interpolated normals stay continuous as the light moves.
export function sweep(form: Form, rings: number, sides: number) {
  const count = rings * sides;
  const indices = new Uint16Array(count * 6);
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < sides; j++) {
      const a = i * sides + j;
      const b = (a + sides) % count;
      const c = i * sides + (j + 1) % sides;
      const d = (c + sides) % count;
      indices.set([a, b, c, c, b, d], 6 * a);
    }
  }

  function pose(flex: number) {
    const points = new Float32Array(count * 3);
    for (let i = 0; i < rings; i++) {
      const u = turn * i / rings;
      const s = section(form, u, flex);
      const a = section(form, u - 0.001, flex);
      const b = section(form, u + 0.001, flex);
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
      const flat = hypot(dx, dy), speed = hypot(flat, dz);
      const nx = dy / flat, ny = -dx / flat;
      const bx = ny * dz / speed, by = -nx * dz / speed, bz = flat / speed;
      const ca = cos(s.roll), sa = sin(s.roll);
      for (let j = 0; j < sides; j++) {
        const v = turn * j / sides;
        const w = cos(v) * s.width;
        const h = sin(v) * s.depth;
        const radial = w * ca - h * sa;
        const axial = w * sa + h * ca;
        const k = (i * sides + j) * 3;
        points[k] = s.x + nx * radial + bx * axial;
        points[k + 1] = s.y + ny * radial + by * axial;
        points[k + 2] = s.z + bz * axial;
      }
    }
    return points;
  }
  return { indices, rest: pose(0), flexed: pose(1) };
}
