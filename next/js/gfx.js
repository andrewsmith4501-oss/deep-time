// Rendering core: quality tiers, shared shader code, sky, procedural ground textures and the post-processing chain.
import * as THREE from 'three';
import { lerp, clamp, smooth } from './util.js';

export const TIERS = {
  tv:     { px: 0.6,  scale: 0.85, msaa: 0, shadow: 512,  shadowR: 32,  tufts: 1400,  tuftR: 18, ferns: 380,  fernR: 28, treeNear: 16, treeMid: 48,  ao: 0, refl: 0,   rays: 0, npc: 9,  tex: 256,  lodD: 0.38, detail: 0, imp: 750 },
  low:    { px: 1.25, scale: 0.8,  msaa: 0, shadow: 1024, shadowR: 42,  tufts: 5000,  tuftR: 26, ferns: 900,  fernR: 40, treeNear: 26, treeMid: 80,  ao: 0, refl: 0,   rays: 0, npc: 16, tex: 512,  lodD: 0.55, detail: 0 },
  medium: { px: 1.5,  scale: 1,    msaa: 2, shadow: 2048, shadowR: 58,  tufts: 14000, tuftR: 36, ferns: 2200, fernR: 58, treeNear: 38, treeMid: 115, ao: 0, refl: 0,   rays: 1, npc: 24, tex: 512,  lodD: 0.8,  detail: 1 },
  high:   { px: 1.75, scale: 1,    msaa: 2, shadow: 3072, shadowR: 76,  tufts: 42000, tuftR: 48, tufts2: 18000, ferns: 5200, fernR: 76, treeNear: 52, treeMid: 150, ao: 1, refl: 512, rays: 1, far: 2048, shaft: 3, cloud: 4, taa: 1, npc: 32, tex: 1024, lodD: 1,    detail: 1 },
  ultra:  { px: 2,    scale: 1,    msaa: 2, shadow: 4096, shadowR: 95,  tufts: 92000, tuftR: 66, tufts2: 46000, ferns: 11000, fernR: 115, treeNear: 80, treeMid: 210, ao: 1, refl: 1024, rays: 1, far: 3072, shaft: 2, cloud: 3, taa: 1, npc: 40, tex: 1024, lodD: 1.5, detail: 1 },
};

// Uniforms every material shares
export const G = {
  uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3(0.4, 0.6, 0.3).normalize() }, uSunCol: { value: new THREE.Color(4, 3.6, 3) },
  uSunVis: { value: new THREE.Vector3(0.4, 0.6, 0.3).normalize() }, uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() },
  uFog: { value: new THREE.Vector4(0.0011, 0.012, 1, 0) }, uCloud: { value: new THREE.Vector4(0.45, 0, 0, 0.6) }, uNoise: { value: null },
  uWind: { value: new THREE.Vector4(1, 0.3, 1, 0) }, uPlayer: { value: new THREE.Vector4(0, 0, 0, 1) }, uFrm: { value: 0 }, uCO: { value: new THREE.Vector2() }, uNight: { value: 0 }, uWet: { value: 0 },
  uHeight: { value: null }, uBiome: { value: null }, uNorm: { value: null }, uWorld: { value: new THREE.Vector4(2560, 1024, 2.5, 1280) }, uFlash: { value: 0 },
  uFS: { value: null }, uFL: { value: null }, uFSM: { value: new THREE.Matrix4() }, uFSC: { value: new THREE.Vector4(0, 0, 0, 60) }, uFSz: { value: 2048 }, uCT: { value: null }, uCR: { value: new THREE.Vector3(1, 1, 0) },
};
/** defines switched on for the richer PC tiers before any shader compiles */
export const DEF = { d: {} };

export const COMMON = /* glsl */`
uniform float uTime, uNight, uWet, uFlash, uFrm; uniform vec3 uSunDir, uSunCol, uSunVis, uZen, uHor, uGlow; uniform vec4 uFog, uCloud, uWind, uPlayer, uWorld; uniform sampler2D uNoise;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec3 skyBase(vec3 d){
  float y=max(d.y,0.0), s=max(dot(d,uSunVis),0.0);
  float k=pow(1.0-y,3.2)*0.86+pow(1.0-y,14.0)*0.14;
  vec3 c=mix(uZen,uHor,k);
  float flat_=pow(1.0-y,5.0);
  c+=uGlow*(pow(s,5.0)*0.20*(0.25+flat_)+pow(s,28.0)*0.28+pow(s,260.0)*0.5);
  return c+uFlash*vec3(.35,.4,.55)*(0.4+flat_);
}
float fogAmt(vec3 ro, vec3 rd, float dist){
  float b=uFog.y, y=rd.y*b; float f=uFog.x*exp(-max(ro.y,-2.0)*b)*(abs(y)<1e-5?dist:(1.0-exp(-dist*y))/y);
  return 1.0-exp(-max(f,0.0));
}
vec3 applyFog(vec3 c, vec3 wp){
  vec3 rd=wp-cameraPosition; float d=length(rd); rd/=max(d,1e-4);
  float f=fogAmt(cameraPosition,rd,d); vec3 fd=normalize(vec3(rd.x,max(rd.y,0.03),rd.z));
  return mix(c,skyBase(fd)*mix(0.66,1.0,smoothstep(250.0,2600.0,d)),min(f,1.0));
}
float cloudShadow(vec3 wp){
  vec2 q=(wp.xz+uSunDir.xz/max(uSunDir.y,0.15)*(800.0-wp.y))*0.00042+uCloud.yz;
  float n=texture2D(uNoise,q).r*0.72+texture2D(uNoise,q*3.1).r*0.28;
  float th=1.0-uCloud.x; return 1.0-smoothstep(th-0.03,th+0.2,n)*uCloud.w;
}
#ifdef FARSH
uniform highp sampler2D uFS,uFL; uniform mat4 uFSM; uniform vec4 uFSC; uniform float uFSz;
float fsCmp(highp sampler2D t,vec2 u,float S,float r){ vec2 p=u*S-0.5; ivec2 i=ivec2(floor(p)); vec2 f=p-vec2(i); ivec2 m=ivec2(int(S)-1); if(i.x<0||i.y<0||i.x>=m.x||i.y>=m.y) return 1.0;
  float a=step(r,texelFetch(t,i,0).r),b=step(r,texelFetch(t,i+ivec2(1,0),0).r),c=step(r,texelFetch(t,i+ivec2(0,1),0).r),d=step(r,texelFetch(t,i+ivec2(1,1),0).r); return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
/** shadows past the close-up map: hills everywhere, trees beyond its edge */
float farShadow(vec3 wp,float bias){ vec4 q=uFSM*vec4(wp,1.0); vec2 u=q.xy*0.5+0.5; float d=(q.z*0.5+0.5)*6000.0; vec3 r=wp-uFSC.xyz; r-=uSunDir*dot(r,uSunDir); float w=smoothstep(0.74,0.95,length(r)/uFSC.w); float land=fsCmp(uFL,u,1024.0,d-11.0-bias); if(w<=0.0) return land; vec2 e=vec2(0.7)/uFSz; float all=(fsCmp(uFS,u+e,uFSz,d-bias)+fsCmp(uFS,u-e,uFSz,d-bias)+fsCmp(uFS,u+vec2(e.x,-e.y),uFSz,d-bias)+fsCmp(uFS,u+vec2(-e.x,e.y),uFSz,d-bias))*0.25; return min(land,mix(1.0,all,w)); }
#else
float farShadow(vec3 wp,float bias){ return 1.0; }
#endif
/** cheap sky reflection for wet and smooth surfaces */
vec3 skyRef(vec3 V,vec3 N,float rough,float f0){ vec3 R=reflect(-V,N); R.y=abs(R.y)+0.02; float g=1.0-rough; float f=f0+(max(g,f0)-f0)*pow(1.0-max(dot(V,N),0.0),5.0); return skyBase(normalize(R))*f*g*g; }`;
export const FARSH_GLSL = '';
export const HEIGHT_GLSL = /* glsl */`
uniform highp sampler2D uHeight; uniform sampler2D uBiome;
float hAt(vec2 xz){ vec2 g=clamp((xz+uWorld.w)/uWorld.z,vec2(0.0),vec2(uWorld.y-1.001)); ivec2 i=ivec2(floor(g)); vec2 f=g-vec2(i); ivec2 m=ivec2(int(uWorld.y)-1);
  float a=texelFetch(uHeight,i,0).r,b=texelFetch(uHeight,min(i+ivec2(1,0),m),0).r,c=texelFetch(uHeight,min(i+ivec2(0,1),m),0).r,d=texelFetch(uHeight,min(i+ivec2(1,1),m),0).r;
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
vec2 wUv(vec2 xz){ return ((xz+uWorld.w)/uWorld.z+0.5)/uWorld.y; }`;

// Global shader chunk changes: aerial fog that matches the sky, moving cloud shadows, light through leaves.
{
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = 'varying vec3 vWPos;';
  C.fog_vertex = `{ vec4 w_=vec4(transformed,1.0);
  #ifdef USE_INSTANCING
    w_=instanceMatrix*w_;
  #endif
    vWPos=(modelMatrix*w_).xyz; }`;
  C.fog_pars_fragment = 'varying vec3 vWPos;\n' + COMMON;
  C.fog_fragment = 'if(!(gl_FragColor.r+gl_FragColor.g+gl_FragColor.b<1e4)) gl_FragColor.rgb=diffuseColor.rgb*0.2; gl_FragColor.rgb=clamp(applyFog(gl_FragColor.rgb,vWPos),0.0,64.0);';
  C.lights_fragment_begin = C.lights_fragment_begin.replace(/(getDirectionalLightInfo\( directionalLight, directLight \);)/, '$1\n directLight.color*=cloudShadow(vWPos)*farShadow(vWPos,FSBIAS);')
    .replace(/(#if \( NUM_DIR_LIGHTS > 0 \)[\s\S]*?RE_Direct\( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight \);)/,
      `$1
  #ifdef FOLIAGE
    { float wrap_=max(0.0,0.45-0.55*dot(geometryNormal,directLight.direction)); float thru_=pow(max(dot(-geometryViewDir,directLight.direction),0.0),4.0);
      reflectedLight.directDiffuse+=directLight.color*material.diffuseColor*vec3(1.08,1.08,0.52)*FOLIAGE*(wrap_*0.20+thru_*0.42); }
  #endif
  #ifdef RIMSKIN
    { float r_=pow(1.0-max(dot(geometryNormal,geometryViewDir),0.0),3.0); reflectedLight.directDiffuse+=directLight.color*r_*RIMSKIN*(0.35+0.65*max(dot(-geometryViewDir,directLight.direction),0.0))*(0.02+material.diffuseColor*0.45); }
  #endif`);
}
let patchId = 0;
/** Give a material the shared uniforms plus optional string edits: {v:[[find,replace]..], f:[..], u:{}, vp:'', fp:''} */
export function patch(mat, o = {}) {
  const id = o.id || 'p' + (patchId++);
  mat.fog = true;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, G, o.u || {});
    s.fragmentShader = Object.entries(DEF.d).map(([k, v]) => `#define ${k} ${v}\n`).join('') + `#define FSBIAS ${o.bias ?? '1.2'}\n` + s.fragmentShader;
    if (o.vp) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + o.vp);
    if (o.fp) s.fragmentShader = s.fragmentShader.replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + o.fp);
    for (const [a, b] of o.v || []) s.vertexShader = s.vertexShader.replace(a, b);
    for (const [a, b] of o.f || []) s.fragmentShader = s.fragmentShader.replace(a, b);
  };
  mat.customProgramCacheKey = () => id;
  return mat;
}

// ---------- fullscreen helper ----------
const fsGeo = new THREE.BufferGeometry();
fsGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const fsMesh = new THREE.Mesh(fsGeo); fsMesh.frustumCulled = false;
const fsScene = new THREE.Scene(); fsScene.add(fsMesh);
export function fsPass(r, mat, target, layer) { fsMesh.material = mat; r.setRenderTarget(target, layer); r.render(fsScene, fsCam); }
const FSV = 'varying vec2 vUv; void main(){ vUv=position.xy*0.5+0.5; gl_Position=vec4(position.xy,0.0,1.0); }';
export const fsMat = (frag, uniforms = {}, extra = {}) => new THREE.ShaderMaterial({ vertexShader: FSV, fragmentShader: 'varying vec2 vUv;\n' + frag, uniforms, depthTest: false, depthWrite: false, ...extra });

// ---------- tileable procedural textures (painted by the GPU once at load) ----------
const TILE = /* glsl */`
float hs(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 hs2(vec2 p){ return vec2(hs(p),hs(p+71.7)); }
float vn(vec2 p,float P){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.0-15.0)+10.0); vec2 a=mod(i,P),b=mod(i+1.0,P);
  return mix(mix(hs(a),hs(vec2(b.x,a.y)),f.x),mix(hs(vec2(a.x,b.y)),hs(b),f.x),f.y); }
float fb(vec2 u,float P){ float s=0.0,a=0.5; for(int i=0;i<6;i++){ s+=a*vn(u*P+float(i)*3.0*P*0.0,P); P*=2.0; a*=0.52; } return s; }
vec3 vo(vec2 u,float P){ vec2 p=u*P,i=floor(p),f=fract(p); float a=9.0,b=9.0,id=0.0; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),c=mod(i+g,P); vec2 o=hs2(c+P); float d=length(g+o-f); if(d<a){b=a;a=d;id=hs(c+5.3);} else if(d<b)b=d; } return vec3(a,b,id); }
// scatter leaf shapes; returns height, id, midrib
vec3 leaves(vec2 u,float P,float asp,float sd,float size){ vec2 p=u*P,i=floor(p),f=fract(p); vec3 best=vec3(0.0,0.0,1.0);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),c=mod(i+g,P); vec2 o=hs2(c+sd); float a=hs(c+sd*2.0+9.0)*6.283,z=hs(c+sd+3.7); vec2 q=g+o-f; q=mat2(cos(a),sin(a),-sin(a),cos(a))*q; q/=size*(0.6+0.6*z);
    float w=max(0.0,1.0-abs(q.x)); float e=abs(q.y)*asp/max(w*sqrt(w+0.15),0.001); if(abs(q.x)<1.0&&e<1.0){ float h=(0.35+0.65*z)*(0.75+0.25*(1.0-e))-0.12*q.x*q.x; if(h>best.x) best=vec3(h,z,smoothstep(0.0,0.14,abs(q.y)*asp)); } } return best; }
`;
export function makeGroundTextures(renderer, size) {
  const L = 7;
  const mk = () => { const rt = new THREE.WebGLArrayRenderTarget(size, size, L, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }); rt.texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return rt; };
  const A = mk(), B = mk();
  const m1 = fsMat(TILE + /* glsl */`uniform int uL;
  void main(){ vec2 u=vUv; vec3 c=vec3(0.5); float h=0.5;
   if(uL==0){ // moss, sprouts and low fern cover
     float n=fb(u,5.0); c=mix(vec3(.085,.105,.035),vec3(.13,.12,.05),vn(u*9.0,9.0)); h=n*0.3;
     for(int i=0;i<4;i++){ float P=28.0+float(i)*13.0; vec3 l=leaves(u+float(i)*0.137,P,2.9+float(i)*0.6,float(i)*13.0+1.0,0.95); float lh=l.x*0.75+0.12+n*0.2; if(l.x>0.0&&lh>h){ h=lh; vec3 g=mix(vec3(.074,.112,.038),vec3(.165,.192,.070),l.y); g=mix(g,vec3(.26,.235,.09),step(0.9,hs(vec2(l.y,3.0)))); c=g*(0.55+0.5*l.x)*(0.8+0.25*l.z); } }
   } else if(uL==1){ // forest litter
     float n=fb(u,6.0); c=mix(vec3(.075,.052,.032),vec3(.13,.09,.055),n); h=n*0.35;
     for(int i=0;i<3;i++){ vec3 l=leaves(u+float(i)*0.21,30.0+float(i)*13.0,2.2,float(i)*17.0+3.0,0.85); float lh=l.x*0.6+n*0.25; if(l.x>0.0&&lh>h){ h=lh; c=mix(vec3(.17,.10,.05),vec3(.31,.21,.11),l.y)*(0.5+0.55*l.x)*(0.8+0.25*l.z); if(l.y>0.86)c=vec3(.20,.21,.08)*(0.5+0.5*l.x);} }
     for(int i=0;i<3;i++){ vec3 l=leaves(u+float(i)*0.33,30.0+float(i)*9.0,16.0,float(i)*7.0+31.0,1.25); float lh=l.x*0.55+0.2; if(l.x>0.0&&lh>h){ h=lh; c=mix(vec3(.24,.15,.075),vec3(.36,.25,.14),l.y)*(0.5+0.5*l.x);} }
   } else if(uL==2){ // rock
     vec2 w=u+0.035*vec2(fb(u,4.0),fb(u+0.37,4.0)); float n=fb(u,8.0),r=1.0-abs(2.0*fb(w,5.0)-1.0); vec3 v=vo(w+0.05*vec2(r,n),5.0),v2=vo(w*vec2(1.0,2.0)+0.06*vec2(n,r)+0.2,12.0); float cr=mix(1.0,smoothstep(0.0,0.05,v.y-v.x),smoothstep(0.40,0.62,fb(u+0.13,3.0))),cr2=mix(1.0,smoothstep(0.0,0.07,v2.y-v2.x),smoothstep(0.42,0.6,fb(u+0.77,4.0)));
     h=(0.35+0.35*n+0.25*pow(r,3.0)+0.12*v.z)*mix(0.72,1.0,cr)*mix(0.9,1.0,cr2); c=mix(vec3(.15,.145,.135),vec3(.34,.325,.30),n*0.9+v.z*0.25-0.1)*mix(0.72,1.0,cr)*mix(0.86,1.0,cr2);
     c=mix(c,vec3(.23,.24,.14),smoothstep(0.55,0.75,fb(u+0.61,7.0))*0.6);
   } else if(uL==3){ // sand
     float w=fb(u,4.0); float r=sin((u.y*14.0+w*3.0)*6.2831)*0.5+0.5; float g=vn(u*256.0,256.0); h=0.4+r*0.22+g*0.10+w*0.2; c=mix(vec3(.46,.37,.24),vec3(.60,.51,.36),w*0.7+r*0.2)*(0.88+0.2*g);
     vec3 v=vo(u,24.0); if(v.z>0.9&&v.x<0.22){ h+=0.25*(1.0-v.x/0.22); c=mix(vec3(.30,.27,.24),vec3(.7,.66,.58),fract(v.z*37.0)); }
   } else if(uL==4){ // mud
     float n=fb(u,5.0),m=fb(u+0.3,12.0); vec3 v=vo(u+0.05*vec2(n,m),19.0); float cr=mix(1.0,smoothstep(0.0,0.10,v.y-v.x),smoothstep(0.42,0.6,fb(u+0.5,3.0))); h=0.3+0.45*n+0.16*m; h*=mix(0.9,1.0,cr); c=mix(vec3(.085,.062,.04),vec3(.19,.145,.095),n*0.8+m*0.25)*mix(0.82,1.0,cr);
     vec3 l=leaves(u,13.0,4.0,55.0,0.6); if(l.x>0.55){ c=mix(vec3(.16,.10,.05),vec3(.2,.17,.06),l.y); h+=0.08; }
   } else if(uL==5){ // ash and cooled lava
     vec2 w=u+0.05*vec2(fb(u,4.0),fb(u+0.5,4.0)); vec3 v=vo(w,7.0),v2=vo(w,22.0); float n=fb(u,9.0); float cr=smoothstep(0.0,0.13,v.y-v.x); h=(0.35+0.4*n+0.2*v.z)*mix(0.35,1.0,cr)*mix(0.8,1.0,smoothstep(0.0,0.2,v2.y-v2.x)); c=mix(vec3(.028,.026,.027),vec3(.12,.11,.105),n)*mix(0.4,1.0,cr);
   } else { // badlands clay
     float n=fb(u,6.0); vec2 w=u+0.09*vec2(n,fb(u+0.3,6.0)); vec3 v=vo(w,17.0); float m=fb(u+0.2,22.0); float cr=mix(1.0,smoothstep(0.0,0.09,v.y-v.x),smoothstep(0.50,0.64,fb(u+0.4,4.0))); h=(0.30+0.45*n+0.28*m)*mix(0.78,1.0,cr); c=mix(vec3(.32,.20,.13),vec3(.54,.385,.27),n*0.65+m*0.4)*mix(0.80,1.0,cr); vec3 q=vo(u,40.0); if(q.z>0.86&&q.x<0.25){h+=0.16;c*=0.75+fract(q.z*31.0)*0.5;}
   }
   gl_FragColor=vec4(sqrt(clamp(c,0.0,1.0)),clamp(h,0.0,1.0)); }`, { uL: { value: 0 } });
  const m2 = fsMat(/* glsl */`uniform highp sampler2DArray t; uniform int uL; uniform float px;
   float H(vec2 o){ return texture(t,vec3(vUv+o*px,float(uL))).a; }
   void main(){ float k=${(size / 256).toFixed(1)}*1.6; vec2 g=vec2(H(vec2(1,0))-H(vec2(-1,0)),H(vec2(0,1))-H(vec2(0,-1)))*k; float h=H(vec2(0)); float b=(H(vec2(5,0))+H(vec2(-5,0))+H(vec2(0,5))+H(vec2(0,-5)))*0.25;
   vec3 n=normalize(vec3(-g,1.0)); float r=uL==4?0.62:uL==2?0.82:uL==5?0.7:0.93; gl_FragColor=vec4(n.xy*0.5+0.5,clamp(r-(h-0.5)*0.15,0.05,1.0),clamp(0.78+(h-b)*2.2,0.25,1.0)); }`, { t: { value: A.texture }, uL: { value: 0 }, px: { value: 1 / size } });
  for (let i = 0; i < L; i++) { m1.uniforms.uL.value = i; fsPass(renderer, m1, A, i); }
  for (let i = 0; i < L; i++) { m2.uniforms.uL.value = i; fsPass(renderer, m2, B, i); }
  // generic noise: r fbm, g fbm2, b ridged, a voronoi
  const mk2 = (s) => new THREE.WebGLRenderTarget(s, s, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 });
  const noiseRT = mk2(512);
  fsPass(renderer, fsMat(TILE + 'void main(){ vec2 w=vUv+0.05*vec2(fb(vUv,3.0),fb(vUv+0.4,3.0)); float a=fb(w,4.0); vec3 v=vo(w,8.0); a=mix(a,1.0-v.x,0.28); float r=1.0-abs(2.0*fb(vUv+0.2,6.0)-1.0); gl_FragColor=vec4(clamp((a-0.5)*1.5+0.5,0.0,1.0),fb(vUv+0.7,8.0),r*r,vo(vUv,20.0).x); }'), noiseRT);
  // reptile skin: r = height of scales, g = big wrinkles, b = cell id, a = fine noise
  const skinRT = mk2(size);
  fsPass(renderer, fsMat(TILE + `void main(){ vec2 w=vUv+0.012*vec2(fb(vUv,6.0),fb(vUv+0.4,6.0)); vec3 v=vo(w,26.0),s=vo(w+0.1,70.0); float big=smoothstep(0.02,0.42,v.y-v.x),sm=smoothstep(0.0,0.4,s.y-s.x); float m=smoothstep(0.42,0.58,fb(vUv+0.6,4.0)); float h=mix(sm*0.6,big*0.8+sm*0.2,m*0.8); float wr=1.0-abs(2.0*fb(vec2(vUv.x,vUv.y)+0.3,5.0)-1.0); gl_FragColor=vec4(h,pow(wr,4.0),mix(s.z,v.z,m),fb(vUv,16.0)); }`), skinRT);
  // finer hide: r = height of a pebbled basement of small scales with scattered larger ones, g = the larger ones, b = scale id, a = pores
  const skin2 = mk2(size); skin2.texture.anisotropy = 8;
  fsPass(renderer, fsMat(TILE + `void main(){ vec2 w=vUv+0.008*vec2(fb(vUv,8.0),fb(vUv+0.4,8.0)); vec3 A=vo(w,28.0),B=vo(w+0.13,74.0),C=vo(w+0.31,148.0); float se=smoothstep(0.40,0.62,fb(vUv+0.6,3.0)); float mB=smoothstep(0.0,0.24,B.y-B.x),mC=smoothstep(0.02,0.36,C.y-C.x); float ba=mix(mC*0.50,mB*0.62*(1.0-0.3*B.x)+mC*0.12,se); float f=step(0.80,A.z),rr=A.x*(1.0+0.7*fract(A.z*37.0)); float di=smoothstep(0.34,0.24,rr)*f,ri=smoothstep(0.42,0.33,rr)*(1.0-di)*f; float h=mix(ba,1.0-rr*0.9,di)*(1.0-ri*0.8); gl_FragColor=vec4(h,di,mix(mix(C.z,B.z,se),fract(A.z*17.0),di),fb(vUv,44.0)); }`), skin2);
  // water ripples: height + normal
  const wavH = mk2(512), wav = mk2(512);
  fsPass(renderer, fsMat(TILE + 'void main(){ vec2 u=vUv; float a=1.0-abs(2.0*fb(u+0.05*fb(u,4.0),6.0)-1.0), b=fb(u+0.3,10.0); gl_FragColor=vec4(a*0.6+b*0.4); }'), wavH);
  fsPass(renderer, fsMat('uniform sampler2D t; void main(){ float p=1.0/512.0; float x=texture2D(t,vUv+vec2(p,0)).r-texture2D(t,vUv-vec2(p,0)).r,y=texture2D(t,vUv+vec2(0,p)).r-texture2D(t,vUv-vec2(0,p)).r; gl_FragColor=vec4(vec2(x,y)*5.0+0.5,texture2D(t,vUv).r,1.0); }', { t: { value: wavH.texture } }), wav);
  renderer.setRenderTarget(null);
  G.uNoise.value = noiseRT.texture;
  return { albedo: A.texture, normal: B.texture, noise: noiseRT.texture, skin: skinRT.texture, skin2: skin2.texture, waves: wav.texture };
}

// ---------- sky ----------
const KEYS = [ // sin(elevation): zenith, horizon, glow, light, ambient sky, ambient ground
  [-0.30, [.0030, .0060, .0190], [.0100, .0170, .0370], [0, 0, 0], [.34, .48, .82], [.075, .115, .205], [.02, .03, .036]],
  [-0.12, [.0120, .0230, .0720], [.0700, .0620, .1100], [.12, .05, .04], [.16, .20, .36], [.090, .110, .200], [.03, .03, .035]],
  [-0.02, [.0400, .0800, .2100], [.4600, .2300, .1700], [1.2, .40, .15], [.6, .25, .12], [.260, .260, .400], [.09, .075, .07]],
  [0.08,  [.0900, .1900, .4100], [.7800, .5000, .3100], [1.9, .85, .32], [3.6, 1.75, .78], [.420, .460, .620], [.20, .15, .11]],
  [0.28,  [.0850, .2300, .5700], [.5600, .6200, .6500], [1.4, 1.0, .60], [4.9, 3.75, 2.45], [.560, .680, .860], [.30, .25, .17]],
  [0.80,  [.0600, .1950, .5600], [.4300, .5800, .7400], [.9, .82, .68], [5.2, 4.75, 4.05], [.620, .760, .960], [.34, .30, .21]],
];
const cA = new THREE.Color(), cB = new THREE.Color();
function key(i, el, out) { let k = 0; while (k < KEYS.length - 2 && el > KEYS[k + 1][0]) k++; const a = KEYS[k], b = KEYS[k + 1], t = clamp((el - a[0]) / (b[0] - a[0])); return out.copy(cA.fromArray(a[i])).lerp(cB.fromArray(b[i]), t); }

export class Sky {
  constructor(scene, tier) {
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x445533, 1);
    scene.add(this.sun, this.sun.target, this.hemi);
    scene.fog = new THREE.Fog(0xffffff, 1, 100);
    const m = new THREE.ShaderMaterial({ uniforms: { ...G }, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.0); gl_Position=p.xyww; }',
      fragmentShader: COMMON + /* glsl */`varying vec3 vD; uniform sampler2D uCT; uniform vec3 uCR; uniform vec2 uCO;
      float cl(vec2 p){ return texture2D(uNoise,p).r*0.62+texture2D(uNoise,p*2.7+0.3).r*0.25+texture2D(uNoise,p*7.3).r*0.13; }
      void main(){ vec3 d=normalize(vD); vec3 c=skyBase(d); float s=max(dot(d,uSunVis),0.0);
        // stars and milky way
        if(uNight>0.01&&d.y>0.0){ vec3 a=d; float ca=cos(uTime*0.002),sa=sin(uTime*0.002); a.xy=mat2(ca,sa,-sa,ca)*a.xy; vec3 q=a*170.0,i=floor(q); vec3 f=fract(q)-0.5; float r=h21(i.xy+i.z*17.1); float st=smoothstep(0.32,0.0,length(f))*step(0.985,r); float tw=0.6+0.4*sin(uTime*3.0*r+r*90.0);
          float band=exp(-pow(dot(a,normalize(vec3(.5,.35,-.75)))*3.4,2.0)); float mw=band*(0.25+texture2D(uNoise,a.xz*0.7+a.y).r)*0.045; c+=uNight*(st*tw*vec3(.9,.95,1.1)*(0.4+fract(r*517.0)*1.6)+mw*vec3(.55,.62,.95))*smoothstep(0.0,0.2,d.y);
          vec3 md=uSunDir; float mm=dot(d,md); float disc=smoothstep(0.99955,0.99972,mm); c+=uNight*(disc*vec3(1.5,1.55,1.6)*(0.65+0.5*texture2D(uNoise,d.xz*9.0).r)+pow(max(mm,0.0),700.0)*0.25*vec3(.6,.75,1.0)+pow(max(mm,0.0),24.0)*0.03*vec3(.6,.75,1.0)); }
        c+=uSunCol*smoothstep(0.99970,0.99988,s)*9.0*(1.0-uNight)*step(-0.03,d.y);
        if(uCR.z>0.5){ vec4 k=texture2D(uCT,gl_FragCoord.xy*uCR.xy-uCO); float ci=texture2D(uNoise,d.xz/(d.y+0.20)*0.15*vec2(0.35,0.9)+uCloud.yz*0.6+0.4).g; ci=smoothstep(0.46,0.85,ci)*0.42*(1.0-uCloud.x*0.6); c=mix(c,uHor*0.9+uSunCol*0.10,ci*smoothstep(0.02,0.3,d.y)); c=c*k.a+k.rgb; }
        else if(d.y>0.005){ vec2 p=d.xz/(d.y+0.20)*0.15; vec2 o=uCloud.yz+cameraPosition.xz*0.00004; float th=1.0-uCloud.x; float n=cl(p+o);
          float a=smoothstep(th-0.02,th+0.24,n); vec2 ls=uSunVis.xz/(abs(uSunVis.y)+0.35)*0.018; float sh=0.0; for(int i=1;i<=4;i++) sh+=max(cl(p+o+ls*float(i))-th,0.0); sh=exp(-sh*2.6); float pw=1.0-exp(-(n-th+0.02)*9.0);
          vec3 lit=mix(uSunCol*0.30,uSunCol*0.17,uCloud.x*uCloud.x); vec3 amb=mix(uZen,uHor,0.65)*mix(1.05,0.62,smoothstep(0.55,1.0,uCloud.x)); vec3 cc=amb*(0.62+0.5*sh)+lit*sh*(0.35+0.65*pw)+uGlow*pow(s,7.0)*(1.0-a*0.55)*0.75; cc+=uFlash*vec3(.9,1.0,1.3)*n;
          // high thin cloud
          float ci=texture2D(uNoise,p*vec2(0.35,0.9)+o*0.6+0.4).g; ci=smoothstep(0.48,0.85,ci)*0.35*(1.0-uCloud.x*0.6); c=mix(c,uHor*0.9+uSunCol*0.10,ci*smoothstep(0.0,0.25,d.y));
          c=mix(c,cc,a*smoothstep(0.0,0.13,d.y)); }
        gl_FragColor=vec4(min(c,vec3(60.0)),1.0); }` });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), m); this.dome.frustumCulled = false; this.dome.renderOrder = 5; scene.add(this.dome);
    const s = this.sun; s.castShadow = true; this.setTier(tier);
    this.dir = new THREE.Vector3(); this.elev = 0;
  }
  setTier(t) {
    const s = this.sun, R = t.shadowR; s.shadow.mapSize.set(t.shadow, t.shadow); s.shadow.map?.dispose(); s.shadow.map = null;
    const c = s.shadow.camera; c.left = c.bottom = -R; c.right = c.top = R; c.near = 1; c.far = 520; c.updateProjectionMatrix(); s.shadow.bias = -0.0004; s.shadow.normalBias = 0.09; s.shadow.radius = 2.2; this.R = R; this.S = t.shadow;
  }
  /** hour 0..24, weather {cloud, fog, rain}, focus = point the shadow map follows */
  update(hour, w, focus, dt) {
    const a = (hour - 6) / 12 * Math.PI, lat = 0.42, sd = this.dir.set(Math.cos(a), Math.sin(a) * Math.cos(lat), -Math.sin(a) * Math.sin(lat) - 0.12).normalize(), el = this.elev = sd.y;
    const night = smooth(0.02, -0.16, el); G.uNight.value = night * (1 - w.cloud * 0.75); G.uSunVis.value.copy(sd);
    key(1, el, G.uZen.value); key(2, el, G.uHor.value); key(3, el, G.uGlow.value); key(4, el, G.uSunCol.value);
    const over = smooth(0.55, 0.95, w.cloud), g = G.uHor.value.r * .33 + G.uHor.value.g * .4 + G.uHor.value.b * .27;
    G.uHor.value.lerp(cA.setRGB(g * .82, g * .9, g * .98), over * 0.85); G.uZen.value.lerp(cA.setRGB(g * .42, g * .5, g * .6), over * 0.85); G.uGlow.value.multiplyScalar(1 - over * 0.85);
    const L = G.uSunDir.value; if (el > -0.04) L.copy(sd); else L.set(-sd.x * .8, Math.max(0.35, -sd.y), -sd.z + .25).normalize();
    if (L.y < 0.07) { L.y = 0.07; L.normalize(); }
    const s = this.sun, sw = smooth(-0.04, 0.01, el) + smooth(-0.04, -0.12, el); // dip while the light changes from sun to moon
    s.color.copy(G.uSunCol.value); s.intensity = clamp(sw) * (1 - over * 0.72);
    key(5, el, this.hemi.color); key(6, el, this.hemi.groundColor); this.hemi.intensity = 2.3 * (1 + over * 0.12) + G.uFlash.value * 4;
    G.uFog.value.x = (0.00085 + 0.0007 * smooth(0.25, 0.0, Math.abs(el))) * (1 + w.fog * 6 + w.rain * 2.2); G.uFog.value.y = lerp(0.0105, 0.03, w.fog);
    G.uCloud.value.x = lerp(0.22, 0.80, smooth(0, 1, w.cloud) * .5 + w.cloud * .5); G.uCloud.value.y += dt * 0.00055; G.uCloud.value.z += dt * 0.0002; G.uCloud.value.w = 0.62;
    // shadow camera snapped to texels
    const tx = 2 * this.R / this.S, q = _q.setFromRotationMatrix(_m.lookAt(L, _z, _y)), v = _v.copy(focus).applyQuaternion(_qi.copy(q).invert()); v.x = Math.round(v.x / tx) * tx; v.y = Math.round(v.y / tx) * tx; v.applyQuaternion(q);
    s.target.position.copy(v); s.position.copy(v).addScaledVector(L, 260); s.target.updateMatrixWorld();
  }
}
const _q = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _m = new THREE.Matrix4(), _z = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0), _v = new THREE.Vector3();

// ---------- post processing ----------
const _mi = new THREE.Matrix4();
export class Post {
  constructor(r, tier) { this.r = r; this.mips = []; this.sense = 0; this.hurt = 0; this.under = 0; this.setTier(tier);
    this.down = fsMat(`uniform sampler2D t; uniform vec2 px; uniform float first; vec3 S(vec2 o){ vec3 c=texture2D(t,vUv+o*px).rgb; uvec3 b_=floatBitsToUint(c)&uvec3(0x7f800000u); if(b_.r==0x7f800000u||b_.g==0x7f800000u||b_.b==0x7f800000u) c=vec3(0.0); c=min(c,vec3(30.0)); if(first>0.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(0.75,2.2,l)*0.9+0.035; c/=1.0+l*0.03; } return c; }
      void main(){ vec3 c=S(vec2(0))*0.125+(S(vec2(-1,1))+S(vec2(1,1))+S(vec2(-1,-1))+S(vec2(1,-1)))*0.125; c+=(S(vec2(-2,0))+S(vec2(2,0))+S(vec2(0,2))+S(vec2(0,-2)))*0.0625+(S(vec2(-2,2))+S(vec2(2,2))+S(vec2(-2,-2))+S(vec2(2,-2)))*0.03125; gl_FragColor=vec4(c,1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.up = fsMat(`uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=vec3(0.0); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ float w=(2.0-abs(float(x)))*(2.0-abs(float(y)))/16.0; c+=w*texture2D(t,vUv+vec2(x,y)*px*1.2).rgb; } gl_FragColor=vec4(c,1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending, transparent: true });
    this.ray = fsMat(`uniform sampler2D t; uniform vec2 sun; uniform float k; float hh(vec2 p){ return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5); } void main(){ vec2 d=(sun-vUv)/26.0*0.9; vec2 u=vUv+d*hh(gl_FragCoord.xy); vec3 c=vec3(0.0); float w=1.0,s=0.0; for(int i=0;i<26;i++){ vec3 q=texture2D(t,clamp(u,0.001,0.999)).rgb; c+=min(q,vec3(4.0))*w; s+=w; w*=0.955; u+=d; } gl_FragColor=vec4(c/s*k*smoothstep(1.3,0.1,length((sun-vUv)*vec2(1.4,1.0))),1.0); }`, { t: { value: null }, sun: { value: new THREE.Vector2() }, k: { value: 0 } });
    this.aoM = fsMat(`uniform highp sampler2D td; uniform mat4 iP,P; uniform vec2 px; uniform float fr; float hh(vec2 p){ p+=fr*5.588238; return fract(52.9829189*fract(dot(p,vec2(0.06711056,0.00583715)))); }
      vec3 vp(vec2 u){ float z=texture2D(td,u).r; vec4 q=iP*vec4(u*2.0-1.0,z*2.0-1.0,1.0); return q.xyz/q.w; }
      void main(){ vec3 p=vp(vUv); if(-p.z>220.0){ gl_FragColor=vec4(1.0); return; } vec3 a=vp(vUv+vec2(px.x,0))-p,b=p-vp(vUv-vec2(px.x,0)),c=vp(vUv+vec2(0,px.y))-p,d=p-vp(vUv-vec2(0,px.y)); vec3 dx=abs(a.z)<abs(b.z)?a:b,dy=abs(c.z)<abs(d.z)?c:d; vec3 n=normalize(cross(dx,dy));
        float R=clamp(-p.z*0.07,0.35,3.0),o=0.0,ph=hh(gl_FragCoord.xy)*6.283; for(int i=0;i<12;i++){ float f=(float(i)+0.5)/12.0,an=ph+float(i)*2.39996; vec2 uv=vUv+vec2(cos(an),sin(an))*sqrt(f)*R*vec2(P[0][0],P[1][1])*0.5/-p.z; vec3 v=vp(uv)-p; float l=length(v); o+=max(0.0,dot(v,n)/(l+0.001)-0.12)*smoothstep(R*1.6,R*0.4,l); }
        gl_FragColor=vec4(clamp(1.0-o/12.0*2.3,0.0,1.0),clamp(-p.z/220.0,0.0,1.0),0.0,1.0); }`, { td: { value: null }, iP: { value: new THREE.Matrix4() }, P: { value: new THREE.Matrix4() }, fr: { value: 0 }, px: { value: new THREE.Vector2() } });
    this.aoB = fsMat(`uniform sampler2D t; uniform vec2 px; void main(){ vec2 c=texture2D(t,vUv).rg; float s=c.r,w=1.0; for(int i=-3;i<=3;i++){ if(i==0)continue; vec2 q=texture2D(t,vUv+px*float(i)).rg; float k=exp(-abs(q.g-c.g)*220.0/(c.g*14.0+0.4))*exp(-float(i*i)*0.12); s+=q.r*k; w+=k; } gl_FragColor=vec4(s/w,c.g,0.0,1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.fin = fsMat(`uniform sampler2D t,tb,tr,ta,ts,tE; uniform vec2 px; uniform float useE; uniform float useS,sharp; uniform float useAo,useFx,time,sense,hurt,under,expo,night;
      vec3 F(vec2 u){ return texture2D(t,u).rgb; } float lu(vec3 c){ c=c/(1.0+c); return dot(c,vec3(.3,.59,.11)); }
      vec3 fx(vec2 u){ vec3 m=F(u); float M=lu(m),a=lu(F(u+vec2(-1,-1)*px)),b=lu(F(u+vec2(1,-1)*px)),c=lu(F(u+vec2(-1,1)*px)),d=lu(F(u+vec2(1,1)*px)); float lo=min(M,min(min(a,b),min(c,d))),hi=max(M,max(max(a,b),max(c,d))); if(hi-lo<max(0.03,hi*0.12))return m;
        vec2 e=vec2(-((a+b)-(c+d)),(a+c)-(b+d)); float r=max((a+b+c+d)*0.03,0.008); e=clamp(e/(min(abs(e.x),abs(e.y))+r),-6.0,6.0)*px; vec3 A=0.5*(F(u+e*(1.0/3.0-0.5))+F(u+e*(2.0/3.0-0.5))),B=A*0.5+0.25*(F(u-e*0.5)+F(u+e*0.5)); float l=lu(B); return (l<lo||l>hi)?A:B; }
      vec3 tm(vec3 c){ mat3 a=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777),b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); c=a*c; c=(c*(c+0.0245786)-0.000090537)/(c*(0.983729*c+0.4329510)+0.238081); return clamp(b*c,0.0,1.0); }
      void main(){ vec2 u=vUv; if(under>0.0) u+=vec2(sin(u.y*24.0+time*2.0),cos(u.x*20.0+time*1.7))*0.0035*under; vec3 c=useFx>0.5?fx(u):F(u); if(sharp>0.0){ vec3 a=F(u+vec2(px.x,0.0)),b=F(u-vec2(px.x,0.0)),d=F(u+vec2(0.0,px.y)),e=F(u-vec2(0.0,px.y)); vec3 lo=min(c,min(min(a,b),min(d,e))),hi=max(c,max(max(a,b),max(d,e))); c=clamp(c+(c-(a+b+d+e)*0.25)*sharp,lo*0.92,hi*1.08); } if(useAo>0.5) c*=mix(vec3(0.16,0.17,0.20),vec3(1.0),texture2D(ta,u).r);
        c+=texture2D(tb,u).rgb*0.17+texture2D(tr,u).rgb*mix(1.0,0.45,useS); if(useS>0.5) c+=texture2D(ts,u).rgb; if(under>0.0) c=mix(c,vec3(.02,.09,.10)*(0.4+lu(c)*2.5),under*0.8);
        vec2 q=vUv-0.5; float v=1.0-dot(q,q)*0.62; c*=v*expo; if(useE>0.5) c*=mix(clamp(pow(0.135/exp(texture2D(tE,vec2(0.5)).r),0.55),0.52,1.25),1.0,night*0.8); c=tm(c); c=pow(c,vec3(1.0/2.2)); float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.10); c=mix(c,c*c*(3.0-2.0*c),0.30); c+=vec3(-.006,.0,.012)*(1.0-l)+vec3(.012,.004,-.012)*l;
        c=mix(c,vec3(l)*vec3(.55,.75,.72)+vec3(.0,.02,.03),sense*0.62*smoothstep(0.05,0.5,length(q)+0.25)); c=mix(c,vec3(l*0.7+.12,l*.12,l*.1),hurt*smoothstep(0.2,0.75,length(q))*0.85);
        c=mix(c,vec3(l)*vec3(.80,.94,1.14),night*0.46*smoothstep(0.55,0.10,l)); c+=(fract(sin(dot(gl_FragCoord.xy+fract(time)*61.0,vec2(12.9898,78.233)))*43758.5453)-0.5)*0.016; gl_FragColor=vec4(c,1.0); }`,
      { t: { value: null }, tb: { value: null }, tr: { value: null }, ta: { value: null }, ts: { value: null }, tE: { value: null }, useE: { value: 0 }, useS: { value: 0 }, sharp: { value: 0 }, px: { value: new THREE.Vector2() }, useAo: { value: 0 }, useFx: { value: 0 }, time: { value: 0 }, sense: { value: 0 }, hurt: { value: 0 }, under: { value: 0 }, expo: { value: 1 }, night: { value: 0 } });
    // temporal anti-aliasing: every frame looks through a slightly different pixel offset, and history is followed by depth and clamped to what is on screen now
    this.taa = fsMat(`uniform sampler2D t,th,ta; uniform highp sampler2D td; uniform mat4 iVP,pVP,plM; uniform vec4 plA,plB; uniform vec2 px; uniform float reset,useAo;
      vec3 toY(vec3 c){ return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.0,-.5)),dot(c,vec3(-.25,.5,-.25))); } vec3 frY(vec3 c){ return vec3(c.x+c.y-c.z,c.x+c.z,c.x-c.y-c.z); }
      vec3 S(vec2 u){ vec3 c=texture2D(t,u).rgb; uvec3 b=floatBitsToUint(c)&uvec3(0x7f800000u); if(b.r==0x7f800000u||b.g==0x7f800000u||b.b==0x7f800000u) c=vec3(0.0); if(useAo>0.5) c*=mix(vec3(0.16,0.17,0.20),vec3(1.0),texture2D(ta,u).r); return c/(1.0+max(c.r,max(c.g,c.b))); }
      vec3 H(vec2 u){ vec2 sz=1.0/px,p=u*sz,c=floor(p-0.5)+0.5,f=p-c; vec2 w0=f*(-0.5+f*(1.0-0.5*f)),w1=1.0+f*f*(-2.5+1.5*f),w2=f*(0.5+f*(2.0-1.5*f)),w3=f*f*(-0.5+0.5*f),w12=w1+w2; vec2 a=(c-1.0)*px,b=(c+w2/w12)*px,d=(c+2.0)*px; vec3 r=texture2D(th,vec2(b.x,a.y)).rgb*w12.x*w0.y+texture2D(th,vec2(a.x,b.y)).rgb*w0.x*w12.y+texture2D(th,b).rgb*w12.x*w12.y+texture2D(th,vec2(d.x,b.y)).rgb*w3.x*w12.y+texture2D(th,vec2(b.x,d.y)).rgb*w12.x*w3.y; float w=w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y; return max(r/w,vec3(0.0)); }
      void main(){ vec3 m1=vec3(0.0),m2=vec3(0.0),c0=vec3(0.0); float zb=1.0; vec2 zo=vec2(0.0); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 o=vec2(x,y)*px; vec3 s=toY(S(vUv+o)); if(x==0&&y==0) c0=s; m1+=s; m2+=s*s; float z=texture2D(td,vUv+o).r; if(z<zb){ zb=z; zo=o; } }
        m1/=9.0; vec3 sd=sqrt(max(m2/9.0-m1*m1,vec3(0.0))); vec4 w=iVP*vec4((vUv+zo)*2.0-1.0,zb*2.0-1.0,1.0); w/=w.w;
        vec3 ab=plB.xyz-plA.xyz,q=w.xyz-plA.xyz; float h=clamp(dot(q,ab)/max(dot(ab,ab),1e-3),0.0,1.0); if(length(q-ab*h)<plA.w&&w.y>plB.w) w=plM*vec4(w.xyz,1.0);
        vec4 p=pVP*vec4(w.xyz,1.0); vec2 u=p.xy/p.w*0.5+0.5-zo; vec3 c=c0; if(reset<0.5&&p.w>0.0&&u.x>0.0&&u.y>0.0&&u.x<1.0&&u.y<1.0){ vec3 hc=toY(H(u)); vec3 e=sd*1.25+0.002; vec3 d=hc-m1,ad=abs(d/e); float k=max(ad.x,max(ad.y,ad.z)); if(k>1.0) hc=m1+d/k; float mv=length((u-vUv)/px); c=mix(hc,c0,clamp(0.07+mv*0.006+(k>1.0?0.05:0.0),0.07,0.22)); } gl_FragColor=vec4(max(frY(c),vec3(0.0)),1.0); }`,
      { t: { value: null }, th: { value: null }, ta: { value: null }, td: { value: null }, iVP: { value: new THREE.Matrix4() }, pVP: { value: new THREE.Matrix4() }, plM: { value: new THREE.Matrix4() }, plA: { value: new THREE.Vector4(0, -999, 0, 0) }, plB: { value: new THREE.Vector4(0, -999, 0, 0) }, px: { value: new THREE.Vector2() }, reset: { value: 1 }, useAo: { value: 0 } });
    this.untm = fsMat('uniform sampler2D t; void main(){ vec3 c=min(texture2D(t,vUv).rgb,vec3(0.995)); gl_FragColor=vec4(c/(1.0-max(c.r,max(c.g,c.b))),1.0); }', { t: { value: null } }); this.jn = 0; this.pVP = new THREE.Matrix4(); this.pPl = new THREE.Matrix4(); this.pCam = new THREE.Vector3(1e9, 0, 0);
    // eye adaptation: log-average brightness of the picture, eased over time into one pixel
    this.lumM = fsMat('uniform sampler2D t,p; uniform float k; void main(){ float s=0.0,w=0.0; for(int y=0;y<9;y++)for(int x=0;x<16;x++){ vec2 u=(vec2(x,y)+0.5)/vec2(16.0,9.0); vec3 c=min(texture2D(t,u).rgb,vec3(6.0)); float g=1.0-0.75*length(u-0.5); s+=log(dot(c,vec3(.3,.59,.11))+0.004)*g; w+=g; } float v=s/w,o=texture2D(p,vec2(0.5)).r; if(!(v>-9.0&&v<9.0)) v=-1.7; gl_FragColor=vec4(k>=1.0||!(o>-9.0&&o<9.0)?v:mix(o,v,k),0.0,0.0,1.0); }', { t: { value: null }, p: { value: null }, k: { value: 1 } }); const lo = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }; this.lA = new THREE.WebGLRenderTarget(1, 1, lo); this.lB = new THREE.WebGLRenderTarget(1, 1, lo); this.lk = 1;
    this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.black.needsUpdate = true;
  }
  setTier(t) { this.t = t; this.w = 0; }
  resize(w, h) {
    if (w === this.w && h === this.h) return; this.w = w; this.h = h;
    [this.main, this.hA, this.hB, this.hdr, this.ao1, this.ao2, this.rayT, this.sA, this.sB, ...this.mips].forEach(x => { x?.depthTexture?.dispose(); x?.dispose(); });
    const o = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.main = new THREE.WebGLRenderTarget(w, h, { ...o, depthBuffer: true, samples: this.t.msaa });
    if (this.t.ao) { this.main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); this.ao1 = new THREE.WebGLRenderTarget(w >> 1, h >> 1, o); this.ao2 = new THREE.WebGLRenderTarget(w >> 1, h >> 1, o); } else this.ao1 = this.ao2 = null;
    this.hA = this.hB = this.hdr = null; if (this.t.taa && this.t.ao) { this.hA = new THREE.WebGLRenderTarget(w, h, o); this.hB = new THREE.WebGLRenderTarget(w, h, o); this.hdr = new THREE.WebGLRenderTarget(w, h, o); this.pCam.set(1e9, 0, 0); }
    this.mips = []; let a = w >> 1, b = h >> 1; for (let i = 0; i < 6 && b > 8; i++) { this.mips.push(new THREE.WebGLRenderTarget(a, b, o)); a >>= 1; b >>= 1; }
    const q = this.t.shaft; this.sA = this.sB = null; if (q) { this.sA = new THREE.WebGLRenderTarget(Math.ceil(w / q), Math.ceil(h / q), o); this.sB = new THREE.WebGLRenderTarget(Math.ceil(w / q), Math.ceil(h / q), o); } if (this.clouds) this.clouds.size(Math.ceil(w / this.t.cloud), Math.ceil(h / this.t.cloud)); G.uCR.value.set(1 / w, 1 / h, 0);
    this.rayT = this.t.rays ? new THREE.WebGLRenderTarget(w >> 2, h >> 2, o) : null;
  }
  render(scene, cam, expo) {
    const r = this.r, M = this.mips, au0 = r.shadowMap.autoUpdate, T = this.hA ? this.taa.uniforms : null; let vp = null, P0 = null, I0 = null;
    if (T) { const j = this.jn = (this.jn + 1) % 16, hal = (i, b) => { let f = 1, q = 0; while (i > 0) { f /= b; q += f * (i % b); i = Math.floor(i / b); } return q; }; G.uFrm.value = j; cam.updateMatrixWorld(); vp = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); P0 = cam.projectionMatrix.clone(); I0 = cam.projectionMatrixInverse.clone(); const jx = (hal(j + 1, 2) - .5) * 2 / this.w, jy = (hal(j + 1, 3) - .5) * 2 / this.h; cam.projectionMatrix.premultiply(new THREE.Matrix4().makeTranslation(jx, jy, 0)); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); T.iVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert(); }
    if (this.clouds) { r.shadowMap.autoUpdate = false; this.clouds.render(r, cam); r.shadowMap.autoUpdate = au0; G.uCR.value.z = 1; } r.setRenderTarget(this.main); r.render(scene, cam); G.uCR.value.z = 0;
    r.autoClear = false; r.shadowMap.autoUpdate = false;
    const F = this.fin.uniforms; if (this.ao1) { const U = this.aoM.uniforms; U.td.value = this.main.depthTexture; U.iP.value.copy(cam.projectionMatrixInverse); U.P.value.copy(cam.projectionMatrix); U.px.value.set(1 / this.w, 1 / this.h); U.fr.value = T ? this.jn : 0; fsPass(r, this.aoM, this.ao1); const B = this.aoB.uniforms; B.t.value = this.ao1.texture; B.px.value.set(2 / this.w, 0); fsPass(r, this.aoB, this.ao2); B.t.value = this.ao2.texture; B.px.value.set(0, 2 / this.h); fsPass(r, this.aoB, this.ao1); F.ta.value = this.ao1.texture; }
    let lit = this.main; if (T) {
      T.t.value = this.main.texture; T.th.value = this.hB.texture; T.ta.value = this.ao1.texture; T.useAo.value = 1; T.td.value = this.main.depthTexture; T.pVP.value.copy(this.pVP); T.px.value.set(1 / this.w, 1 / this.h); T.reset.value = this.pCam.distanceTo(cam.position) > 9 ? 1 : 0; const b = this.body; if (b) { T.plM.value.copy(this.pPl).multiply(_mi.copy(b.m).invert()); T.plA.value.set(b.a.x, b.a.y, b.a.z, b.r); T.plB.value.set(b.b.x, b.b.y, b.b.z, b.y); this.pPl.copy(b.m); } else T.plA.value.w = 0;
      fsPass(r, this.taa, this.hA); this.pVP.copy(vp); this.pCam.copy(cam.position); this.untm.uniforms.t.value = this.hA.texture; fsPass(r, this.untm, this.hdr); lit = this.hdr; const x = this.hA; this.hA = this.hB; this.hB = x; cam.projectionMatrix.copy(P0); cam.projectionMatrixInverse.copy(I0); }
    const D = this.down.uniforms; let src = lit;
    for (let i = 0; i < M.length; i++) { D.t.value = src.texture; D.px.value.set(1 / src.width, 1 / src.height); D.first.value = i ? 0 : 1; fsPass(r, this.down, M[i]); src = M[i]; }
    let ray = null;
    if (this.rayT) { const s = _v.copy(G.uSunVis.value).multiplyScalar(500).add(cam.position).project(cam), vis = s.z < 1 && G.uSunVis.value.y > -0.03 ? smooth(1.9, 0.7, Math.max(Math.abs(s.x), Math.abs(s.y))) : 0; if (vis > 0) { const U = this.ray.uniforms; U.t.value = M[1].texture; U.sun.value.set(s.x * .5 + .5, s.y * .5 + .5); U.k.value = vis * 0.55; fsPass(r, this.ray, this.rayT); ray = this.rayT.texture; } }
    for (let i = M.length - 1; i > 0; i--) { this.up.uniforms.t.value = M[i].texture; this.up.uniforms.px.value.set(1 / M[i].width, 1 / M[i].height); fsPass(r, this.up, M[i - 1]); }
    const sh = this.shafts && this.sA ? this.shafts.render(r, this, cam, this.sunL, this.sA, this.sB) : null; F.useS.value = sh ? 1 : 0; F.ts.value = sh || this.black; F.sharp.value = T ? .55 : this.t.msaa >= 4 ? .32 : 0;
    F.useAo.value = this.ao1 && !T ? 1 : 0; F.useFx.value = this.t.msaa ? 0 : 1; F.t.value = lit.texture; F.tb.value = M[0].texture; F.tr.value = ray || this.black; F.px.value.set(1 / this.w, 1 / this.h); F.time.value = G.uTime.value; F.sense.value = this.sense; F.hurt.value = this.hurt; F.under.value = this.under; F.expo.value = expo; F.night.value = G.uNight.value; F.useE.value = this.t.detail ? 1 : 0; if (this.t.detail) { const L = this.lumM.uniforms, now = performance.now(), dt = Math.min(.25, (now - (this.lt || 0)) / 1000); this.lt = now; L.t.value = lit.texture; L.p.value = this.lB.texture; L.k.value = this.lk || this.pCam2?.distanceTo(cam.position) > 30 ? 1 : 1 - Math.exp(-dt * 1.6); this.lk = 0; (this.pCam2 ||= new THREE.Vector3()).copy(cam.position); fsPass(r, this.lumM, this.lA); F.tE.value = this.lA.texture; const x = this.lA; this.lA = this.lB; this.lB = x; }
    fsPass(r, this.fin, null); r.autoClear = true; r.shadowMap.autoUpdate = true;
  }
}

/** real GPU time per frame, so a throttled or vsynced window never looks like a slow graphics card */
export class GpuClock {
  static make(gl) { const x = gl.getExtension('EXT_disjoint_timer_query_webgl2'); return x ? new GpuClock(gl, x) : null; }
  constructor(gl, x) { this.gl = gl; this.x = x; this.q = []; this.free = []; this.ms = 0; this.cpu = 0; this.n = 0; }
  begin() { const gl = this.gl; this.t = performance.now(); while (this.q.length && gl.getQueryParameter(this.q[0], gl.QUERY_RESULT_AVAILABLE)) { const q = this.q.shift(); if (!gl.getParameter(this.x.GPU_DISJOINT_EXT)) { this.ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; this.n++; } this.free.push(q); } this.on = this.q.length < 6; if (this.on) { const q = this.free.pop() || gl.createQuery(); gl.beginQuery(this.x.TIME_ELAPSED_EXT, q); this.q.push(q); } }
  end() { if (this.on) this.gl.endQuery(this.x.TIME_ELAPSED_EXT); this.cpu = performance.now() - this.t; }
  busy(raw) { return this.n > 5 && this.ms > .2 ? Math.min(100, raw, Math.max(this.ms, this.cpu)) : Math.min(100, raw); }
}
