import * as T from 'three';
import { ribbons, SIDES } from '@/core/ribbons';

const vertexShader = `
varying vec3 norm;varying vec3 pos;varying float edge;
attribute float bevel;
void main(){
  vec4 p=modelViewMatrix*vec4(position,1.);
  pos=p.xyz+vec3(0.,0.,5.);norm=normalMatrix*normal;
  edge=bevel;
  gl_Position=projectionMatrix*p;
}`;
const fragmentShader = `
varying vec3 norm;varying vec3 pos;varying float edge;
uniform float angle;uniform float shine;
float bell(float x,float f){ x*=f;return exp(-x*x); }
vec3 pearl=vec3(.99,.994,1.);
vec3 navy=vec3(.012,.017,.089);
vec3 peach=vec3(1.,.559,.362);
void main(){
  // Cobalt dichroic glass with a long reflected softbox and a warm rim.
  vec3 n=normalize(norm);
  if(n.z<0.) n=-n;
  vec3 p=pos;
  vec3 r=reflect(vec3(0.,0.,-1.),n);
  float q=r.y-.36*r.x+.16*cos(2.4*r.z+1.)+.14*p.y+.23*shine;
  float flow=sin(p.x*3.-p.y*2.+.24*p.z)+.68*cos(4.3*p.z+p.y*2.7+.3);
  float t=clamp(.65*p.y-.32*p.x+.315*flow+.46*n.y+.35,0.,1.);
  float facing=clamp(n.z,0.,1.);
  vec3 light=normalize(vec3(-.6,.64,.48));
  float lit=dot(n,light);
  float spec=clamp(dot(r,light),0.,1.);
  float a=dot(r,vec3(-.4,.74,.5))+.3*sin(3.2*p.y+.6*p.x+.52*p.z);
  float contour=n.x*.63+n.y*.36;
  vec3 mirror=.5+.5*cos(vec3(.64,2.1,4.2)+facing*6.+4.*p.y+q*2.);
  vec3 dye=mix(vec3(.115,.077,.861),vec3(.373,.173,1.),smoothstep(.15,.83,t));
  dye=mix(dye,vec3(.008,.807,1.),smoothstep(-.07,1.,-flow*.42+p.x*.42-n.x*.6));
  dye=mix(dye,vec3(1.,.317,.447),smoothstep(.54,1.,t)*.78);
  vec3 ice=mix(vec3(.307,.84,1.),vec3(.998,.67,.794),smoothstep(-.06,.83,t+.25*p.x));
  vec3 col=mix(navy,dye,smoothstep(-.56,.54,.48*lit+.39*p.z+.19*p.y+.25*q));
  col=mix(col,ice,.87*smoothstep(-.16,1.08,a));
  col=mix(col,navy,.82*bell(q+.35-.12*p.x,4.7));
  col+=dye*bell(q-.07,6.)*.29+vec3(.19,.62,1.)*bell(q-.02,25.)*.43;
  col+=vec3(1.,.457,.162)*bell(q+.606,10.)*.74+pearl*bell(q+.585,48.)*.61;
  col=mix(col,pearl,.78*bell(q-.51,8.6));
  col+=pearl*(bell(q-.61,33.)*.47+bell(q-.82,20.)*.29);
  col+=pow(spec,12.)*.48+pow(spec,160.)*1.1;
  float filter1=sin(5.*p.y+3.*p.x-.7*r.z+.4*q);
  float filter2=cos(3.*p.y+2.*p.x-.7*r.z+1.6*contour);
  vec3 luster=mix(vec3(.97,.847,.904),vec3(.72,.93,1.),smoothstep(-.9,.65,filter1-.7*filter2));
  float roll=smoothstep(.22,.96,facing);
  col=mix(col,luster, .135*roll+.049);
  col=mix(col,mirror,.048);
  col=mix(col,vec3(.96,.982,1.),.5*roll*bell(filter1+.72,8.));
  col=mix(col,navy,.20*bell(contour+filter1*.18,21.));
  col+=peach*bell(filter2-.7,18.)*.25;
  col+=ice*bell(filter1+.89,25.)*.18;
  col*=.67+.34*smoothstep(-.65,.6,p.z+.22*n.y);
  col=mix(col,navy,.87*pow(1.-facing,2.4));
  col+=pearl*bell(facing-.19,27.)*.59;
  float d=abs(edge);
  col+=dye*bell(d-.96,45.)*.37+pearl*bell(d-.995,160.)*.5;
  float ink=1.-smoothstep(.0,13.,min(angle,90.-angle));
  col=mix(col,vec3(.054,.059,.079)+.023*col+.4*bell(p.y+p.x*.4+.39+shine,24.)*ice,ink);
  gl_FragColor=vec4(clamp(col,0.,1.),1.);
}`;

export function createDisplay(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!context) return null;
  const renderer = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1.5, 1.5, 1.5, -1.5, 0.1, 20);
  camera.position.z = 5;
  const uniforms = { angle: { value: 0 }, shine: { value: 0 } };
  const material = new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms, side: T.DoubleSide });
  const { positions, indices, bevel } = ribbons();
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3));
  geometry.setAttribute('bevel', new T.BufferAttribute(bevel, 1));
  geometry.setIndex(new T.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  const mesh = new T.Mesh(geometry, material);
  scene.add(mesh);

  // The mesh never deforms. Use the same camera rotation for the two
  // silhouettes and the space set aside for the lettering around them.
  function orient(angle: number) {
    const rad = Math.PI / 180;
    const arc = Math.sin(angle * 2 * rad);
    mesh.rotation.set(11 * arc * rad, -angle * rad, 38 * arc * rad, 'ZXY');
    mesh.updateMatrix();
    uniforms.angle.value = angle;
    const m = mesh.matrix.elements;
    let rx = 0,
      ry = 0;
    for (let i = 0; i < positions.length; i += (3 * SIDES) / 2) {
      const x = positions[i]!,
        y = positions[i + 1]!,
        z = positions[i + 2]!;
      rx = Math.max(rx, Math.abs(m[0] * x + m[4] * y + m[8] * z));
      ry = Math.max(ry, Math.abs(m[1] * x + m[5] * y + m[9] * z));
    }
    return { rx, ry };
  }
  function draw(size: number, light: number) {
    const dpr = Math.min(2.5, Math.max(1.75, window.devicePixelRatio));
    const pixels = Math.round(Math.min(1470, size * dpr));
    if (canvas.width !== pixels || canvas.height !== pixels) renderer.setSize(pixels, pixels, false);
    uniforms.shine.value = light;
    renderer.render(scene, camera);
  }
  function dispose() {
    geometry.dispose();
    material.dispose();
    renderer.dispose();
  }
  return { orient, draw, dispose };
}
