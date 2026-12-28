import {
  BufferAttribute, BufferGeometry, Mesh, PerspectiveCamera, Scene, ShaderMaterial, WebGLRenderer,
} from 'three';
import { arch, CAMERA_Z, SECTIONS, type Frame, type framing } from '@/core/ribbon';

const circumference = 56;
const wire = 8;
const stride = circumference + 4 * wire;
const tau = 2 * Math.PI;

// Weld both directions, including the fine threads along each edge.
// Sharing the vertices across the last section keeps reflected light continuous.
function topology() {
  const index: number[] = [];
  for (let i = 0; i < SECTIONS; i++) {
    let offset = 0;
    for (const count of [circumference, wire, wire, wire, wire]) {
      const row = i * stride + offset, next = (i + 1) % SECTIONS * stride + offset;
      for (let j = 0; j < count; j++) {
        const k = (j + 1) % count;
        index.push(row + j, row + k, next + j, next + j, row + k, next + k);
      }
      offset += count;
    }
  }
  return index;
}

function ribbonMesh() {
  const geometry = new BufferGeometry();
  const positions = new BufferAttribute(new Float32Array(SECTIONS * stride * 3), 3);
  const weave = new BufferAttribute(new Float32Array(SECTIONS * stride * 3), 3);
  geometry.setAttribute('position', positions);
  geometry.setAttribute('weave', weave);
  geometry.setIndex(topology());

  function update(frames: Frame[]) {
    let index = 0;
    for (let i = 0; i < SECTIONS; i++) {
      const { center, across, up, width, hue } = frames[i]!;
      const t = tau * i / SECTIONS;
      // Approximate occlusion by the other two folds in object space. Sample
      // along the width, then interpolate across the much denser profile.
      const shade = (h: number) => {
        let total = 0, shadow = 0;
        const x = center[0] + width * h * across[0];
        const y = center[1] + width * h * across[1];
        const z = center[2] + width * h * across[2];
        for (let k = 24; k < SECTIONS - 24; k += 8) {
          const other = frames[(i + k) % SECTIONS]!.center;
          const dx = other[0] - x, dy = other[1] - y, dz = other[2] - z;
          total += Math.exp(-25 * (dx * dx + dy * dy + dz * dz));
          if (dz > .03) {
            const offset = (dx - dz * .17) ** 2 + (dy - dz * .13) ** 2;
            shadow += Math.exp(-offset / (.004 + .06 * dz * dz));
          }
        }
        return Math.min(1, total * .26 + shadow * .32);
      };
      const left = shade(-1), mid = shade(0), right = shade(1);
      const put = (h: number, height: number) => {
        const p = width * h, q = width * height;
        positions.setXYZ(index, center[0] + p * across[0] + q * up[0],
          center[1] + p * across[1] + q * up[1], center[2] + p * across[2] + q * up[2]);
        weave.setXYZ(index++, hue, h, mid + ((h > 0 ? right : left) - mid) * Math.abs(h));
      };
      for (let j = 0; j < circumference; j++) {
        const phi = tau * j / circumference, h = Math.cos(phi);
        put(h, .155 * Math.sin(phi) + arch(h));
      }
      for (const sign of [-1, 1]) {
        for (let layer = 1; layer <= 2; layer++) {
          const gap = (.049 + .024 * Math.sin(2 * t + sign) * Math.cos(3 * t - .88)) * layer;
          const lift = sign * .04 * Math.cos(2 * t) * layer;
          for (let j = 0; j < wire; j++) {
            const phi = tau * j / wire;
            put(sign * (1 + gap) + .011 * Math.cos(phi), lift + .011 * Math.sin(phi));
          }
        }
      }
    }
    positions.needsUpdate = weave.needsUpdate = true;
    geometry.computeVertexNormals();
  }
  return { geometry, update };
}

const vertexShader = /* glsl */ `
  attribute vec3 weave;
  varying vec3 vPosition, vNormal, vWeave;
  void main() {
    vPosition = (modelViewMatrix * vec4(position, 1.)).xyz;
    vNormal = normalMatrix * normal;
    vWeave = weave;
    gl_Position = projectionMatrix * vec4(vPosition, 1.);
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vPosition, vNormal, vWeave;
  uniform float cameraZ;
  float band(float x, float w) { return exp(-x*x / (w*w)); }

  void main() {
    vec3 n = normalize(vNormal), eye = normalize(-vPosition);
    vec3 ref = reflect(-eye, n);
    float facing = min(abs(dot(eye, n)), 1.);
    float diffuse = .5 + .5 * dot(normalize(vec3(-.52, .83, .26)), n);
    float h = vWeave.y, shade = vWeave.z;
    float heat = smoothstep(-.18, .17, .7*vPosition.x + .04*vWeave.x + .136*h - .026);
    float edge = pow(min(1., abs(h)), 5.);
    float intensity = .26 + .50*diffuse + .48*(vPosition.z + cameraZ) - .27*shade;
    float pearl = .48 + .42*n.y + .24*ref.x;

    vec3 dark = mix(vec3(.021, .017, .127), vec3(.39, .037, .14), heat);
    vec3 dye = mix(vec3(.125, .117, .985), vec3(1., .305, .096), heat);
    vec3 light = mix(vec3(.46, .71, 1.), vec3(1., .817, .51), heat);
    vec3 color = mix(dark, dye, smoothstep(.04, .66, intensity + .14*edge));
    color = mix(color, light, .86*smoothstep(.33, .86, intensity + pearl*.12));
    vec3 iridescence = mix(vec3(.36, .97, 1.), vec3(1., .7, .98), .5 + .5*cos(6.*facing - 3.*h + 4.*heat));
    color = mix(color, iridescence, .34*(1. - edge)*pearl);

    // Filter the threads when a fold turns edge-on or recedes into the distance.
    float strand = h*15.;
    float visibility = 1. - smoothstep(.15, .55, fwidth(strand));
    float ribs = .5 + .5*cos(strand*6.2831853);
    float shine = .5 + .5*cos(strand*6.2831853 + 1.6);
    float grain = .68 + .32*cos(strand*.487 + .04*vWeave.x) + .23*cos(strand*1.368);
    color *= 1. - .38*ribs*ribs*visibility;
    color += .25*shine*shine*shine*visibility*grain;

    // Broad softboxes and narrow reflected strips move in opposite directions
    // over the two faces as the visitor turns the knot.
    float spark = .56*band(ref.y-.61-.26*ref.x, .24) + .19*band(ref.y+.7, .11) + .32*band(ref.x+.79, .074);
    float strip = .74*band(ref.y-.62-.28*ref.x, .03) + .65*band(ref.y+.8, .038) + .41*band(ref.x+.82, .02);
    color *= .78 + .22*smoothstep(.07, .22, facing);
    color += mix(light, vec3(1.), .56)*(spark*(.88 + .34*visibility*shine) + .51*strip)*(1. - .72*shade);
    color = mix(color, dark*.46, pow(1. - facing, 4.)*.79);
    color += .35*band(facing-.18, .065)*(light + .3);
    color += .49*band(abs(h)-.975, .011);
    color += (.14 + edge * .26) * band(ref.x - ref.y - .26, .08) * (1. - shade);
    color *= 1. - .19*shade;
    if (abs(h) > 1.) color = mix(color, dye*.42 + light*.52, .31);
    gl_FragColor = vec4(color, 1.);
  }
`;

export function createSurface(canvas: HTMLCanvasElement, repaint: () => void) {
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!context) return null;
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  const scene = new Scene(), camera = new PerspectiveCamera(24, 1, .1, 5);
  camera.position.z = CAMERA_Z;
  const { geometry, update } = ribbonMesh();
  const material = new ShaderMaterial({ vertexShader, fragmentShader, uniforms: { cameraZ: { value: CAMERA_Z } } });
  const mesh = new Mesh(geometry, material);
  mesh.matrixAutoUpdate = false;
  mesh.frustumCulled = false;
  scene.add(mesh);
  canvas.addEventListener('webglcontextlost', repaint);
  canvas.addEventListener('webglcontextrestored', repaint);

  return {
    update,
    available: () => !context.isContextLost(),
    resize(size: number) {
      renderer.setSize(size, size, false);
    },
    render(rotation: number[], bounds: ReturnType<typeof framing>) {
      const { x, y, scale } = bounds;
      camera.fov = Math.atan(1 / (2 * scale * CAMERA_Z)) * 360 / Math.PI;
      camera.setViewOffset(1, 1, x * scale, -y * scale, 1, 1);
      mesh.matrix.fromArray([rotation[0]!, rotation[1]!, rotation[2]!, 0,
        rotation[3]!, rotation[4]!, rotation[5]!, 0,
        rotation[6]!, rotation[7]!, rotation[8]!, 0, 0, 0, 0, 1]);
      mesh.matrixWorldNeedsUpdate = true;
      renderer.render(scene, camera);
    },
    dispose() {
      canvas.removeEventListener('webglcontextlost', repaint);
      canvas.removeEventListener('webglcontextrestored', repaint);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
    },
  };
}
