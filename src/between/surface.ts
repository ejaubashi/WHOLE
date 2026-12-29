import {
  BufferAttribute, BufferGeometry, DoubleSide, Matrix3, Mesh, PerspectiveCamera, Scene, ShaderMaterial, WebGLRenderer,
} from 'three';
import { SAMPLES } from '@/core/between';
import {
  CAMERA_Z, COLUMNS, LEAF_SIZE, ROWS, closedLeaf, openLeaf, type Leaf, type leafGrid, type pageMotion, type Point3,
} from '@/core/folio';

const tau = 2 * Math.PI;
const sheets = 2 * SAMPLES;
const thread = 14;
const sheetSize = LEAF_SIZE + (thread + 1) * 2;
const orbit = 8;
const drops = Math.ceil(sheets / 3) + orbit * 2;
const total = sheets * sheetSize + drops * 11 * 7 + 57 * 37;

// Both poses share one indexed mesh. A sheet and its thread start moving
// together, carrying the glass bead on their tip all the way to its new home.
function createPages() {
  const geometry = new BufferGeometry();
  const attr = (n: number) => new BufferAttribute(new Float32Array(total * n), n);
  const closed = attr(3), open = attr(3), info = attr(4);
  const closedNormal = attr(3), openNormal = attr(3);
  const indices: number[] = [];
  let cursor = 0;
  function grid(m: number, n: number) {
    for (let i = 0; i < m; i++) {
      for (let j = 0; j < n; j++) {
        const k = cursor + i * (n + 1) + j;
        indices.push(k, k + 1, k + n + 1, k + n + 1, k + 1, k + n + 2);
      }
    }
    cursor += (m + 1) * (n + 1);
  }
  for (let i = 0; i < sheets; i++) {
    grid(ROWS, COLUMNS);
    grid(thread, 1);
  }
  for (let i = 0; i < drops; i++) grid(10, 6);
  grid(56, 36);
  geometry.setIndex(indices);
  geometry.setAttribute('info', info);
  geometry.setAttribute('unfolded', open);
  geometry.setAttribute('unfoldedNormal', openNormal);

  function vertex(a: Point3, b: Point3, u: number, v: number, f: number, side: number) {
    closed.setXYZ(cursor, ...a);
    open.setXYZ(cursor, ...b);
    info.setXYZW(cursor++, u, v, f, side);
  }
  function pearl(a: Point3, b: Point3, r: number, size: number, f: number, m = 10, n = 6) {
    for (let i = 0; i <= m; i++) {
      for (let j = 0; j <= n; j++) {
        const t = tau * i / m, phi = Math.PI * j / n;
        const x = Math.sin(phi) * Math.cos(t), y = Math.sin(phi) * Math.sin(t), z = Math.cos(phi);
        vertex([a[0] + r*x, a[1] + r*y, a[2] + r*z],
          [b[0] + size*x, b[1] + size*y, b[2] + size*z], i / m, j / n, f, 0);
      }
    }
  }

  function update(leaves: Leaf[], points: ReturnType<typeof leafGrid>) {
    cursor = 0;
    const tips: Point3[] = [], ends: Point3[] = [];
    for (const [index, leaf] of leaves.entries()) {
      const { f, side } = leaf;
      const start = index * LEAF_SIZE * 3, end = start + LEAF_SIZE * 3;
      closed.array.set(points.closed.subarray(start, end), cursor * 3);
      open.array.set(points.open.subarray(start, end), cursor * 3);
      for (let i = 0; i <= ROWS; i++) {
        for (let j = 0; j <= COLUMNS; j++) {
          info.setXYZW(cursor++, i / ROWS, j * 2 / COLUMNS - 1, f, side);
        }
      }
      const root = closedLeaf(leaf, 1, 0), lip = openLeaf(leaf, 1, 0);
      const length = (.024 + .057 * Math.cos(4*f+.2) ** 2) * (1 + .35 * Math.sin(7*f));
      for (let j = 0; j <= thread; j++) {
        const u = j / thread, rise = length * u, angle = -.46 * rise;
        const x = root[0] * (1 + rise), y = root[1] * (1 + rise);
        const a: Point3 = [x*Math.cos(angle) - y*Math.sin(angle), y*Math.cos(angle) + x*Math.sin(angle),
          root[2] + .12 * rise * Math.sin(f * 9)];
        const b: Point3 = [lip[0] + .013 * u*u * Math.cos(6*f), lip[1] - side * .14 * rise, lip[2]];
        if (j === thread) { tips.push(a); ends.push(b); }
        for (const direction of [-1, 1]) {
          const offset = direction * (.00067 - .00037 * u);
          vertex([a[0] + offset, a[1], a[2]], [b[0] + offset, b[1], b[2]], 2, u, f, side);
        }
      }
    }
    for (let i = 0; i < sheets; i += 3) {
      const l = leaves[i]!, radius = .0023 + .0085 * Math.sin(37 * i + .8) ** 6;
      pearl(tips[i]!, ends[i]!, radius, .7 * radius, l.f);
    }
    // Two small constellations travel from the pearl to the inward edges.
    for (const side of [-1, 1]) {
      for (let j = 0; j < orbit; j++) {
        const f = j / (orbit - 1), angle = f * 2.03 + .39;
        const r = .099 + f * .021, size = .003 + .011 * f ** 3;
        pearl([side*r*Math.cos(angle), side*r*Math.sin(angle), .03*Math.cos(3*angle)],
          [side * (.28 + .165 * (f - .5)), -side * (.19 + .01 * Math.cos(5*f)), 0],
          size, .53 * size, f);
      }
    }
    pearl([0, 0, 0], [0, 0, 0], .073, .018, .5, 56, 36);
    geometry.setAttribute('position', open);
    geometry.setAttribute('normal', openNormal);
    geometry.computeVertexNormals();
    geometry.setAttribute('position', closed);
    geometry.setAttribute('normal', closedNormal);
    geometry.computeVertexNormals();
    info.needsUpdate = closed.needsUpdate = open.needsUpdate = true;
  }
  return { geometry, update };
}

const vertexShader = /* glsl */ `
  attribute vec4 info;
  attribute vec3 unfolded, unfoldedNormal;
  uniform mat3 spin;
  uniform float fit, phase[${SAMPLES}];
  uniform vec4 arc[${SAMPLES}];
  varying vec3 pos, N;
  varying vec4 coord;

  void main() {
    float f = info.w < 0. ? 1.-info.z : info.z;
    int j = int(f * ${SAMPLES - 1}. + .5);
    float t = phase[j];
    vec4 r = arc[j];
    vec3 p = spin * position, n = spin * normal;
    p.xy *= fit;
    if (info.w == 0.) {
      p = mix(p, unfolded, t);
      N = mix(n, unfoldedNormal, t);
    } else {
      mat2 from = mat2(r.x,r.y,-r.y,r.x), to = mat2(r.z,r.w,-r.w,r.z);
      p.xy = from * p.xy + to * unfolded.xy;
      p.z = mix(p.z, unfolded.z, t);
      N = vec3(from * n.xy + to * unfoldedNormal.xy, mix(n.z, unfoldedNormal.z, t));
    }
    coord = info;
    pos = (viewMatrix * vec4(p,1.)).xyz;
    gl_Position = projectionMatrix * vec4(pos,1.);
  }
`;

const fragmentShader = /* glsl */ `
  uniform float cameraZ;
  varying vec3 pos,N;
  varying vec4 coord;
  float band(float x,float w){return exp(-x*x/(w*w));}
  void main(){
    vec3 n=normalize(N), eye=normalize(-pos), ref=reflect(-eye,n);
    float face=min(1.,abs(dot(eye,n)));
    if(dot(eye,n)<0.)n=-n;
    float u=coord.x,v=coord.y,f=coord.z,s=coord.w;
    float z=pos.z+cameraZ;
    // The two hands colour opposite faces of the ridged glass.
    float light=dot(n,normalize(vec3(-.25,.84,.35)))*.5+.5;
    float intensity=.06+.44*light+.76*z+.22*u-.127*abs(v)+.15*sin(f*11.);
    float pearl=.7+.3*n.y+.24*ref.x;
    vec3 dark=mix(vec3(.016,.006,.105),vec3(.243,.002,.048),.5+.5*s);
    vec3 base=mix(vec3(.163,.088,.83),vec3(1.,.232,.026),.5+.5*s);
    vec3 high=mix(vec3(.19,.729,1.),vec3(1.,.714,.191),.5+.5*s);
    vec3 col=mix(dark,base,smoothstep(.04,.66,intensity));
    col=mix(col,high,smoothstep(.4,.96,intensity));
    vec3 iri=mix(vec3(.29,.963,.996),vec3(1.,.55,.91),.5+.5*cos(6.*face-3.*v+3.*u));
    float fres=pow(1.-face,1.9);
    col=mix(col,iri,(.36*pearl+.21*fres)*smoothstep(.0,.68,intensity));
    float spec=band(ref.y-.61-.26*ref.x,.26)*.46 +band(ref.y+.7,.11)*.19 +band(ref.x+.79,.074)*.32;
    float lit=band(ref.y-.62-.28*ref.x,.03)*.74+band(ref.y+.8,.038)*.65+band(ref.x+.82,.02)*.41;
    col+=spec*(.6+.32*high)+lit*(.24+.32*high);
    col=mix(col,dark,fres*.57);
    col+=.43*band(face-.18,.06)*(high+.3);
    float rim=1.-abs(v);
    col*=.49+.51*smoothstep(.0,.15,rim);
    col+=.88*band(rim,.015+fwidth(v)*.36);
    col=mix(col,.73+.27*high,.52*smoothstep(.71,1.,u));
    float vein=1. - smoothstep(.1,.8,fwidth(v*14.));
    col+=.132*sin(v*86.-7.*u+f*7.)*vein;
    if(u>1.1) col=dark*.66+.21*high;
    if(abs(s)<.5) {
      // The pearl gathers both colours around a moving caustic.
      vec2 p=n.xy;
      float wobble=.14*sin(4.5*p.x+2.6*p.y);
      float h=(p.x*.37+p.y*.92)+wobble;
      float curve=cos(4.55*face+1.6*p.x+2.6*p.y);
      float bend=h-.26*curve-.08*ref.x;
      float warm=smoothstep(-.4,.51,p.x-.6*p.y-.32*ref.x);
      vec3 caustic=mix(vec3(.151,.17,1.),vec3(.99,.31,.05),warm);
      vec3 glass=vec3(.018,.012,.09)+.8*caustic*smoothstep(-.63,.19,bend);
      glass=mix(glass,vec3(.978,.968,1.),smoothstep(-.09,.52,bend));
      glass=mix(glass,caustic,band(face-.45,.21)*.78);
      glass+=.77*band(bend+.47,.17)*(.41+caustic);
      glass+=.63*band(face-.36,.16)*(.74+caustic*.26);
      glass+=.51*vec3(band(face-.58,.061),band(face-.6,.062),band(face-.65,.078))*(.5+.5*curve);
      glass=mix(glass,vec3(.036,.015,.082),band(face-.205,.077));
      glass+=.7*band(face-.09,.06);
      glass+=.93*band(ref.x+.76,.094)*smoothstep(.15,.55,ref.y)+.93*band(ref.y-.82+.21*ref.x,.12);
      glass+=.84*band(ref.y+.28-.36*ref.x,.037)*smoothstep(.25,.55,ref.x)+.62*band(ref.x-.72,.05)*smoothstep(-.35,.2,ref.y);
      col=glass;
    }
    gl_FragColor=vec4(col,1);
  }
`;

export function createSurface(canvas: HTMLCanvasElement, motion: ReturnType<typeof pageMotion>, repaint: () => void) {
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!context) return null;
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  const scene = new Scene(), camera = new PerspectiveCamera(Math.atan(.5 / CAMERA_Z) * 360 / Math.PI, 1, .1, 5);
  camera.position.z = CAMERA_Z;
  const { geometry, update } = createPages();
  const uniforms = {
    spin: { value: new Matrix3() }, fit: { value: 1 }, cameraZ: { value: CAMERA_Z },
    phase: { value: motion.phase }, arc: { value: motion.arc },
  };
  const material = new ShaderMaterial({ vertexShader, fragmentShader, uniforms, side: DoubleSide });
  const mesh = new Mesh(geometry, material);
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
    render(rotation: number[], fit: number) {
      uniforms.spin.value.fromArray(rotation);
      uniforms.fit.value = fit;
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
