import * as T from 'three';
import { frameCount as F, type Cast } from '@/core/cast';
type View = { axis: number; idx: number; angle: number; pitch: number; spin: number; scale: number };
const vertexShader = `
varying vec3 vN;varying vec3 vP;varying vec3 oP;varying vec2 vUV;
void main(){
 vUV=uv;vec4 p=modelViewMatrix*vec4(position,1.);vP=p.xyz+vec3(0.,0.,6.);
 oP=position;vN=normalMatrix*normal;gl_Position=projectionMatrix*p;
}`;
const fragmentShader = `
varying vec3 vN;varying vec3 vP;varying vec3 oP;varying vec2 vUV;
uniform float across;uniform float scan;uniform float finish;
float glow(float a,float b){float q=a*b;return exp(-q*q);}
vec3 film(float a){return .5+.5*cos(vec3(0.,2.094,4.188)+a);}
void main(){
 vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;
 float f=clamp(n.z,0.,1.);vec3 p=vP;
 vec3 refl=reflect(vec3(0.,0.,-1.),n);
 vec3 sun=normalize(vec3(-.57,.79,.51));float light=dot(n,sun);
 float h=n.y*.71-n.x*.47+n.z*.38;
 float facing=clamp(dot(refl,sun),0.,1.);
 float rim=1.-f;
 float sky=refl.y-.38*refl.x+sin(2.4*refl.z+1.)*.24;
 float t=oP.x*.397+.5;
 float wave=sin(p.x*3.+.24*p.y)+.41*cos(4.9*p.z+p.y*2.);
 vec3 blue=vec3(.012,.028,.4);vec3 aqua=vec3(.026,.65,.94);vec3 violet=vec3(.30,.08,.56);
 vec3 pearl=vec3(.953,.99,.989);
 vec3 rose=vec3(1.,.51,.64);
 vec3 cold=mix(blue,violet,smoothstep(-.64,.63,wave-.4*p.y));
 vec3 base=mix(cold,aqua,smoothstep(-.28,1.3,light+.16*p.y-.37*wave+.2*refl.x));
 vec3 high=mix(aqua,vec3(1.,.688,.853),smoothstep(-.75,.74,wave+refl.z*.65));
 high=mix(high,pearl,smoothstep(.35,1.29,h));
 vec3 dark=vec3(.014,.019,.082);
 float slope=light*.44+refl.z*.13+p.z*.17+.31+.18*p.y;
 vec3 tint=film(3.42*n.y-4.*n.x+4.*f+.74*wave+1.6*refl.y);
 vec3 c=mix(dark,base,smoothstep(-.3,.77,slope));
 c=mix(c,high,smoothstep(.27,1.09,slope));
 c+=tint*.126*glow(sky+.3,1.12);
 float band=sky+.16*sin(p.y*6.-p.x*4.+p.z*2.);
 c*=1.-glow(band+.48,7.)*.68;
 c+=high*(glow(band-.22,6.)*.56+glow(band-.03,21.)*.28);
 c+=vec3(.995,.56,.27)*glow(band+.69,17.)*.75;
 c=mix(c,pearl,.4*glow(sky-.52,4.)*smoothstep(-.85,.9,refl.x));
 c+=pow(facing,22.)*.73+pow(facing,180.)*.9;
 c=mix(c,dark,pow(rim,2.38)*.94);
 c+=high*(glow(f-.21,20.)*.52+glow(f-.1,70.)*.52);
 c+=vec3(1.,.73,.46)*glow(sky+.36,61.)*.57;
 c*=.81+smoothstep(-1.,1.,p.z)*.26;
 if(finish<.5){
    c=mix(c,cold,.089)*.88;
    c+=tint*.08;
    c+=glow(sin(t*95.*3.141593),4.)*.23*high;
    float edge=smoothstep(1.249,1.2599,abs(oP.x));
    float l=oP.y*.73+oP.z*.51+.22*sin(oP.z*4.-oP.y*2.);
    vec3 pane=mix(vec3(.032,.026,.29),vec3(.11,.735,.95),smoothstep(-.4,.51,l+.1));
    pane=mix(pane,vec3(.91,.532,.87),smoothstep(.0,.92,l));
    pane+=glow(l-.355,6.)*vec3(.23,.18,.21)+glow(l+.21,18.)*.07;
    c=mix(c,pane,edge*.65);
 }
 if(finish>1.5){
    c=(c*.29+high*.41+pearl*.22+tint*.086);
    c+=vec3(1.)*glow(vUV.y-.987,220.)*.64;
 }
 float plane=mix(oP.x,oP.z,across)-scan;
 float line=abs(plane);
 c=mix(c,vec3(1.,.43,.10),.91*glow(line,20.));
 c+=vec3(1.,.97,.59)*glow(line,76.);
 gl_FragColor=vec4(clamp(c,0.,1.),finish>1.5?.095:1.);
}`;
function geometry(pos: number[], inds: number[], uv?: number[]) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  if (uv) g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(inds);
  g.computeVertexNormals();
  return g;
}
function ribs(archive: Cast, every = 2) {
  const pos: number[] = [],
    inds: number[] = [],
    uv: number[] = [],
    sides = 10;
  for (let k = 0; k < F; k++) {
    if (k % every !== 0 && k !== F - 1) continue;
    const { p, x } = archive.frames[k]!;
    const base = pos.length / 3;
    for (let i = 0; i < p.length; i++) {
      const [z, y] = p[i]!,
        [zz, yy] = p[(i + 1) % p.length]!,
        [z0, y0] = p[(i + p.length - 1) % p.length]!;
      const len = Math.max(0.0001, Math.hypot(yy - y0, zz - z0)),
        nz = (yy - y0) / len,
        ny = -(zz - z0) / len;
      for (let j = 0; j < sides; j++) {
        const a = (j * 2 * Math.PI) / sides;
        const offset = 0.018 * Math.cos(a);
        pos.push(x + Math.sin(a) * 0.008 * every, y + ny * offset, z + nz * offset);
        uv.push(k / (F - 1), j / sides);
        const u = base + i * sides + j,
          v = base + i * sides + ((j + 1) % sides),
          w = base + ((i + 1) % p.length) * sides + j,
          s = base + ((i + 1) % p.length) * sides + ((j + 1) % sides);
        inds.push(u, v, w, w, v, s);
      }
    }
  }
  return geometry(pos, inds, uv);
}
function plates(archive: Cast, every = 2) {
  const pos: number[] = [],
    inds: number[] = [],
    uv: number[] = [];
  for (let k = 0; k < F; k++) {
    if (k % every !== 0 && k !== F - 1) continue;
    const f = archive.frames[k]!,
      base = pos.length / 3;
    pos.push(f.x, f.center[1], f.center[0]);
    uv.push(f.t, 0);
    f.p.forEach(([z, y], i) => {
      pos.push(f.x, y, z);
      uv.push(f.t, 1);
      inds.push(base, base + i + 1, base + ((i + 1) % f.p.length) + 1);
    });
  }
  return geometry(pos, inds, uv);
}
function body(archive: Cast, sc: number) {
  const pos = archive.vertices.flatMap(([x, y, z], i) => {
    const f = archive.frames[Math.min(F - 1, Math.floor(i / archive.frames[0]!.p.length))]!;
    if (i >= archive.vertices.length - 2) return [x, y, z];
    return [x, f.center[1] + (y - f.center[1]) * sc, f.center[0] + (z - f.center[0]) * sc];
  });
  return geometry(pos, archive.tri.flat());
}
export function display(canvas: HTMLCanvasElement) {
  const webgl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!webgl) return fallback(canvas);
  const renderer = new T.WebGLRenderer({ canvas, context: webgl, alpha: true, antialias: true });
  const scene = new T.Scene(),
    group = new T.Group();
  scene.add(group);
  const camera = new T.OrthographicCamera(-2, 2, 2, -2, 0.1, 18);
  camera.position.z = 6;
  const across = { value: 0 },
    scan = { value: 0 };
  const mats = [0, 1, 2].map(
    value =>
      new T.ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms: { across, scan, finish: { value } },
        side: T.DoubleSide,
        transparent: value === 2,
        depthWrite: value !== 2,
      }),
  );

  let cast: Cast;
  function clear() {
    for (const c of group.children) if (c instanceof T.Mesh) c.geometry.dispose();
    group.clear();
  }
  function set(data: Cast) {
    cast = data;
    clear();
    group.add(
      new T.Mesh(body(cast, 0.944), mats[0]!),
      new T.Mesh(ribs(cast), mats[1]!),
      new T.Mesh(plates(cast), mats[2]!),
    );
  }
  function dispose() {
    clear();
    mats.forEach(m => m.dispose());
    renderer.dispose();
  }
  function render({ axis, idx, angle, pitch, spin, scale }: View) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h || !cast) return;
    const dpr = Math.min(2, window.devicePixelRatio, 1650 / w);
    if (Math.round(w * dpr) !== canvas.width || Math.round(h * dpr) !== canvas.height) {
      renderer.setSize(Math.round(w * dpr), Math.round(h * dpr), false);
    }
    group.rotation.order = 'ZXY';
    group.rotation.set(0.16 + pitch, -0.63 + angle, 0.39 + spin);
    const m = group.matrix.makeRotationFromEuler(group.rotation).elements;
    let left = Infinity,
      right = -Infinity,
      top = -Infinity,
      bottom = Infinity;
    for (let i = 0; i < cast.vertices.length; i += 3) {
      const v = cast.vertices[i]!,
        x = m[0] * v[0] + m[4] * v[1] + m[8] * v[2],
        y = m[1] * v[0] + m[5] * v[1] + m[9] * v[2];
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.max(top, y);
      bottom = Math.min(bottom, y);
    }
    const size =
      Math.max(1.28, (1.56 * h) / w, ((right - left + 0.14) * 0.5 * h) / w, (top - bottom + 0.15) * 0.51) / scale;
    group.position.set(-(left + right) * 0.5, -(top + bottom) * 0.5, 0);
    camera.top = size;
    camera.bottom = -size;
    camera.left = (-size * w) / h;
    camera.right = (size * w) / h;
    camera.updateProjectionMatrix();
    across.value = axis;
    scan.value = axis ? cast.off(idx) : cast.frames[idx]!.x;

    renderer.render(scene, camera);
  }
  return { set, render, dispose };
}
function fallback(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!;
  let cast: Cast;
  function render({ axis, idx, angle, pitch, spin, scale }: View) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(2, window.devicePixelRatio);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const unit = ((canvas.height * 0.5) / Math.max(1.34, (1.63 * h) / w)) * scale;
    ctx.setTransform(unit, 0, 0, -unit, canvas.width * 0.5, canvas.height * 0.5);
    ctx.clearRect(-5, -5, 10, 10);
    ctx.rotate(0.39 + spin);
    const sin = Math.sin,
      cos = Math.cos,
      ay = -0.63 + angle,
      ax = 0.16 + pitch;
    const layers = cast.frames.filter((f, i) => i % 2 === 0 || i === idx || i === F - 1);
    if (sin(ay) > 0) layers.reverse();
    for (const f of layers) {
      ctx.beginPath();
      for (const [z, y] of f.p) {
        const x = f.x * cos(ay) + z * sin(ay);
        ctx.lineTo(x, y * cos(ax) - (z * cos(ay) - f.x * sin(ay)) * sin(ax));
      }
      ctx.closePath();
      const g = ctx.createLinearGradient(0, -0.8, 0, 0.96);
      ['#18104d', '#5560ff', '#90f4ff', '#2c19a7', '#efa5f0', '#1b41fa'].forEach((v, i) => g.addColorStop(i / 5, v));
      ctx.fillStyle = g;
      ctx.globalAlpha = 0.12;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.lineWidth = 0.024;
      ctx.strokeStyle = '#120e50';
      ctx.stroke();
      ctx.lineWidth = 0.019;
      ctx.strokeStyle = !axis && f === cast.frames[idx] ? '#ff8200' : g;
      ctx.stroke();
      ctx.lineWidth = 0.004;
      ctx.strokeStyle = '#ffffffb0';
      ctx.stroke();
    }
    {
      ctx.beginPath();
      for (const l of cast.film(axis, idx)) {
        l.forEach(([a, y], j) => {
          const x = axis ? a : cast.frames[idx]!.x,
            z = axis ? cast.off(idx) : a;
          ctx[j ? 'lineTo' : 'moveTo'](
            x * cos(ay) + z * sin(ay),
            y * cos(ax) - (z * cos(ay) - x * sin(ay)) * sin(ax),
          );
        });
        ctx.closePath();
      }
      ctx.lineWidth = 0.011;
      ctx.strokeStyle = '#ff6700';
      ctx.stroke();
    }
  }
  return {
    set(data: Cast) {
      cast = data;
    },
    render,
    dispose() {
      ctx.clearRect(-5, -5, 10, 10);
    },
  };
}
