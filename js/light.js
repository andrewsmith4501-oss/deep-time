// PC lighting: whole-valley shadows, light shafts from the real shadow map, and ray-marched clouds.
import * as THREE from 'three';
import { G, COMMON, DEF, fsMat, fsPass } from './gfx.js';

// ---------- shadows for everything beyond the close-up shadow map ----------
export class FarShadow {
  constructor(r, world, flora, size) {
    this.r = r; const mk = s => new THREE.WebGLRenderTarget(s, s, { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.all = mk(size); this.land = mk(1024); this.cam = new THREE.OrthographicCamera(-1500, 1500, 1500, -1500, 0, 6000); this.last = new THREE.Vector3(9, 9, 9); this.t = 0;
    const F = 'varying float d_; void main(){ gl_FragColor=vec4(d_,0.0,0.0,1.0); }', tm = this.tm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'varying float d_; void main(){ vec4 p=viewMatrix*modelMatrix*vec4(position,1.0); d_=-p.z; gl_Position=projectionMatrix*p; }', fragmentShader: F });
    this.s1 = new THREE.Scene(); this.s2 = new THREE.Scene(); for (const c of world.chunks) { const m = new THREE.Mesh(c.userData.lods[1], tm); m.position.copy(c.position); m.frustumCulled = false; (this.lm ||= []).push(m); this.s1.add(m); }
    const u = flora.impU, cols = u.cols; this.tm2 = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { tI: { value: u.tI }, L: { value: new THREE.Vector3() } }, vertexShader: `attribute vec4 iP; attribute vec3 iS; uniform vec3 L; varying float d_; varying vec2 v_; void main(){ vec3 t=normalize(vec3(L.x,0.0,L.z)+1e-4); vec3 r=vec3(t.z,0.0,-t.x); vec3 w=iP.xyz+r*position.x*iS.x+vec3(0.0,position.y*iS.y,0.0); v_=vec2((iP.w+clamp(position.x*0.5+0.5,0.01,0.99))/${cols}.0,position.y); vec4 p=viewMatrix*vec4(w,1.0); d_=-p.z; gl_Position=projectionMatrix*p; }`, fragmentShader: 'uniform sampler2D tI; varying float d_; varying vec2 v_; void main(){ if(texture2D(tI,v_).a<0.35) discard; gl_FragColor=vec4(d_,0.0,0.0,1.0); }' });
    const im = new THREE.Mesh(flora.imp.geometry, this.tm2); im.frustumCulled = false; this.s2.add(im); G.uFS.value = this.all.texture; G.uFL.value = this.land.texture; this.size = size;
  }
  update(dt, sun, R, force) {
    G.uFSC.value.set(sun.target.position.x, sun.target.position.y, sun.target.position.z, R); this.t -= dt; const L = G.uSunDir.value; if (!force && (this.t > 0 || this.last.distanceToSquared(L) < 2e-6)) return; this.t = .35; this.last.copy(L); const c = this.cam; c.position.copy(L).multiplyScalar(3000).setY(L.y * 3000 + 60); c.up.set(0, 1, 0); if (L.y > .98) c.up.set(1, 0, 0); c.lookAt(0, 60, 0); c.updateMatrixWorld(); c.updateProjectionMatrix(); G.uFSM.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); this.tm2.uniforms.L.value.copy(L);
    const r = this.r, ac = r.autoClear, cc = r.getClearColor(_c), ca = r.getClearAlpha(), au = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.autoClear = false; r.setClearColor(0xffffff, 1); for (const t of [this.land, this.all]) { r.setRenderTarget(t); r.clear(); this.fill(t); r.render(this.s1, c); if (t === this.all) r.render(this.s2, c); } r.setRenderTarget(null); r.setClearColor(cc, ca); r.autoClear = ac; r.shadowMap.autoUpdate = au;
  }
  fill(t) { this.fm ||= fsMat('void main(){ gl_FragColor=vec4(1e6); }'); fsPass(this.r, this.fm, t); }
}
const _c = new THREE.Color();
/** fullscreen pass that knows the real camera */
const camMat = (frag, u) => { const m = fsMat('uniform vec3 uCam;\n' + frag.replaceAll('cameraPosition', 'uCam'), { ...u, uCam: { value: new THREE.Vector3() } }); m.defines = { ...DEF.d }; return m; };

// ---------- light shafts ----------
export class Shafts {
  constructor() {
    this.m = camMat('#include <packing>\n' + COMMON + /* glsl */`uniform highp sampler2D td; uniform sampler2D tS; uniform mat4 iPV,sM; uniform float fr,maxD,near_; uniform vec2 sR;
      float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(0.06711056,0.00583715)))); }
      void main(){ float z=texture2D(td,vUv).r; vec4 q=iPV*vec4(vUv*2.0-1.0,z*2.0-1.0,1.0); vec3 wp=q.xyz/q.w; vec3 ro=cameraPosition, rd=wp-ro; float dist=length(rd); rd/=dist; float L=min(dist,maxD); const int N=22; float j=ign(gl_FragCoord.xy+fr*5.588238); float c=dot(rd,uSunDir); float ph=mix(0.22/pow(1.0+0.42-1.30*c,1.5)*0.62,0.30,0.25); float sum=0.0; float prev=0.0;
        for(int i=0;i<N;i++){ float t=(float(i)+j)/float(N); t=t*t*0.75+t*0.25; float s=t*L; float ds=s-prev; prev=s; vec3 p=ro+rd*s; if(p.y<-0.2) break; vec4 sp=sM*vec4(p,1.0); vec3 sc=sp.xyz/sp.w; float v=1.0; if(sc.x>0.0&&sc.x<1.0&&sc.y>0.0&&sc.y<1.0&&sc.z<1.0) v=step(sc.z-0.0006,unpackRGBAToDepth(texture2D(tS,sc.xy))); else v=farShadow(p,1.5);
          float n=texture2D(uNoise,p.xz*0.011+vec2(uTime*0.004,p.y*0.02)).r; float dn=exp(-max(p.y-uFSC.y+4.0,0.0)*0.045)*(0.35+1.3*smoothstep(0.35,0.75,n)); sum+=v*dn*ds; }
        float amt=uFog.x*2.3*ph*sum; vec3 col=uSunCol*cloudShadow(ro+rd*min(L,60.0))*amt; gl_FragColor=vec4(min(col,vec3(3.0)),clamp(dist/300.0,0.0,1.0)); }`, { ...G, td: { value: null }, tS: { value: null }, iPV: { value: new THREE.Matrix4() }, sM: { value: new THREE.Matrix4() }, fr: { value: 0 }, maxD: { value: 130 }, near_: { value: 0 }, sR: { value: new THREE.Vector2() } });
    this.b = fsMat(`uniform sampler2D t; uniform vec2 px; void main(){ vec4 c=texture2D(t,vUv); vec3 s=c.rgb; float w=1.0; for(int i=-4;i<=4;i++){ if(i==0)continue; vec4 q=texture2D(t,vUv+px*float(i)); float k=exp(-abs(q.a-c.a)*40.0/(c.a+0.06))*exp(-float(i*i)*0.07); s+=q.rgb*k; w+=k; } gl_FragColor=vec4(s/w,c.a); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
  }
  render(r, post, cam, sun, a, b) { const U = this.m.uniforms, map = sun.shadow.map; if (!map) return null; U.td.value = post.main.depthTexture; U.tS.value = map.texture; U.sM.value.copy(sun.shadow.matrix); U.iPV.value.copy(cam.matrixWorld).multiply(cam.projectionMatrixInverse); U.fr.value = (U.fr.value + 1) % 8; fsCamPos(this.m, cam); fsPass(r, this.m, a); const B = this.b.uniforms; B.t.value = a.texture; B.px.value.set(1 / a.width, 0); fsPass(r, this.b, b); B.t.value = b.texture; B.px.value.set(0, 1 / a.height); fsPass(r, this.b, a); return a.texture; }
}
// fullscreen passes use their own camera, so hand them the real one by name
function fsCamPos(m, cam) { m.uniforms.uCam.value.copy(cam.position); }

// ---------- clouds ----------
const N3 = /* glsl */`
float h3(vec3 p){ uvec3 v=uvec3(ivec3(floor(p*10.0+0.5))+4096); v=v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; return float(v.x>>8u)/16777216.0; }
float vn3(vec3 p,float P){ vec3 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); vec3 a=mod(i,P),b=mod(i+1.0,P); return mix(mix(mix(h3(a),h3(vec3(b.x,a.yz)),f.x),mix(h3(vec3(a.x,b.y,a.z)),h3(vec3(b.xy,a.z)),f.x),f.y),mix(mix(h3(vec3(a.xy,b.z)),h3(vec3(b.x,a.y,b.z)),f.x),mix(h3(vec3(a.x,b.yz)),h3(b),f.x),f.y),f.z); }
float wo3(vec3 p,float P){ vec3 i=floor(p),f=fract(p); float m=1.0; for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec3 g=vec3(x,y,z),c=mod(i+g,P); vec3 o=vec3(h3(c),h3(c+17.3),h3(c+41.7)); m=min(m,length(g+o-f)); } return 1.0-m; }`;
const hal = (i, b) => { let f = 1, q = 0; while (i > 0) { f /= b; q += f * (i % b); i = Math.floor(i / b); } return q; };
export class Clouds {
  constructor(r, taa) {
    this.taa = taa; const S = taa ? 128 : 80, rt = this.vol = new THREE.WebGL3DRenderTarget(S, S, S, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }); rt.texture.wrapR = THREE.RepeatWrapping; const m = fsMat(N3 + 'uniform float z; void main(){ vec3 u=vec3(vUv,z); float p=vn3(u*4.0,4.0)*0.55+vn3(u*8.0,8.0)*0.28+vn3(u*16.0,16.0)*0.17; float w=wo3(u*4.0,4.0)*0.62+wo3(u*8.0,8.0)*0.26+wo3(u*16.0,16.0)*0.12; float d=wo3(u*10.0,10.0)*0.6+wo3(u*20.0,20.0)*0.4; gl_FragColor=vec4(clamp(p*0.5+w*0.62-0.05,0.0,1.0),w,d,1.0); }', { z: { value: 0 } }); for (let i = 0; i < S; i++) { m.uniforms.z.value = (i + .5) / S; fsPass(r, m, rt, i); } r.setRenderTarget(null); m.dispose();
    this.m = camMat('#define NSTEP ' + (taa ? 30 : 44) + '\n' + COMMON + /* glsl */`uniform highp sampler3D tV; uniform mat4 iP,cW; uniform float fr; const float B0=640.0,B1=1420.0;
      float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(0.06711056,0.00583715)))); }
      float cov(vec3 p){ vec2 q=p.xz*0.00042+uCloud.yz; float n=textureLod(uNoise,q,1.0).r*0.86+textureLod(uNoise,q*2.7,1.0).r*0.14; float th=1.0-uCloud.x; return smoothstep(th-0.01,th+0.12,n); }
      float den(vec3 p,bool hi){ float h=(p.y-B0)/(B1-B0); if(h<0.0||h>1.0) return 0.0; float c=cov(p); float top=mix(0.35,1.0,c); float prof=smoothstep(0.0,0.10,h)*smoothstep(top,top*0.45,h); c*=prof; if(c<0.02) return 0.0; vec3 q=vec3(p.x,p.y*1.75,p.z)+vec3(uTime*3.0,0.0,uTime*1.2); vec4 n=textureLod(tV,q*0.00062,0.0); float sh=smoothstep(0.30,0.86,n.r*0.62+textureLod(tV,q.zxy*0.00135+0.4,0.0).g*0.42); float lo=0.92-c*0.92; float d=clamp((sh-lo)/max(1.0-lo,0.05),0.0,1.0)*smoothstep(0.0,0.35,c); if(d<=0.0) return 0.0; if(hi){ float e=textureLod(tV,q*0.0037+vec3(0.0,-uTime*0.004,0.0),0.0).b*0.68+textureLod(tV,q.yzx*0.0103+0.2,0.0).b*0.32; float er=(1.0-e)*mix(0.62,0.34,h); d=clamp((d-er)/(1.0-er),0.0,1.0); } return clamp(d*3.4,0.0,1.0); }
      void main(){ vec4 v=iP*vec4(vUv*2.0-1.0,1.0,1.0); vec3 rd=normalize((cW*vec4(v.xyz/v.w,0.0)).xyz); vec3 ro=cameraPosition; if(rd.y<0.012){ gl_FragColor=vec4(0.0,0.0,0.0,1.0); return; }
        float t0=(B0-ro.y)/rd.y,t1=(B1-ro.y)/rd.y; t1=min(t1,t0+2600.0); if(t0>14000.0){ gl_FragColor=vec4(0.0,0.0,0.0,1.0); return; } const int N=NSTEP; float dt=(t1-t0)/float(N); float t=t0+dt*ign(gl_FragCoord.xy+fr*5.588238); float T=1.0; vec3 C=vec3(0.0); float c=dot(rd,uSunDir); float ph=mix(0.079/pow(1.0+0.5625-1.5*c,1.5)*5.2,0.30/pow(1.09+0.6*c,1.5),0.35); ph=ph/(1.0+ph*0.42); float over=smoothstep(0.55,0.85,uCloud.x);
        vec3 amb0=mix(uZen,uHor,0.55); vec3 sun=uSunCol*mix(1.0,0.35,over);
        for(int i=0;i<N;i++){ vec3 p=ro+rd*t; float d=den(p,true); if(d>0.004){ float ls=0.0,st=48.0; vec3 lp=p; for(int k=0;k<3;k++){ lp+=uSunDir*st; ls+=den(lp,k<1)*st*1.25; st*=2.2; } float ext=0.017; float be=exp(-ls*ext)*0.78+exp(-ls*ext*0.22)*0.22; float pw=1.0-exp(-d*5.0); float h=(p.y-B0)/(B1-B0); vec3 li=sun*be*ph*(0.45+0.75*pw)*0.56+amb0*(0.24+0.66*h)*mix(1.0,0.62,over)+uFlash*vec3(.8,.9,1.2); float a=exp(-d*dt*ext); C+=T*(1.0-a)*li; T*=a; if(T<0.03) break; } t+=dt; }
        float far_=exp(-max(t0-900.0,0.0)*0.00020); vec3 hz=skyBase(rd); { float l_=max(C.r,max(C.g,C.b)); C/=1.0+max(l_-0.75,0.0)*0.45; hz/=1.0+max(max(hz.r,hz.g)-0.8,0.0)*0.45; } C=mix(hz*(1.0-T),C,far_); float edge=smoothstep(0.012,0.07,rd.y); C*=edge; T=mix(1.0,T,edge); gl_FragColor=vec4(C,T); }`, { ...G, tV: { value: rt.texture }, iP: { value: new THREE.Matrix4() }, cW: { value: new THREE.Matrix4() }, fr: { value: 0 } });
    this.b = fsMat('uniform sampler2D t; uniform vec2 px; void main(){ vec4 s=texture2D(t,vUv)*0.25; s+=(texture2D(t,vUv+px*vec2(1,0))+texture2D(t,vUv-px*vec2(1,0))+texture2D(t,vUv+px*vec2(0,1))+texture2D(t,vUv-px*vec2(0,1)))*0.125; s+=(texture2D(t,vUv+px)+texture2D(t,vUv-px)+texture2D(t,vUv+px*vec2(1,-1))+texture2D(t,vUv+px*vec2(-1,1)))*0.0625; gl_FragColor=s; }', { t: { value: null }, px: { value: new THREE.Vector2() } });
  }
  size(w, h) { this.w = w; this.h = h; this.a?.dispose(); this.c?.dispose(); const o = { type: THREE.HalfFloatType, depthBuffer: false }; this.a = new THREE.WebGLRenderTarget(w, h, o); this.c = new THREE.WebGLRenderTarget(w, h, o); }
  render(r, cam) { const U = this.m.uniforms; const oj = G.uCO.value.set(0, 0); if (this.taa) { const n = G.uFrm.value; oj.set((hal(n + 1, 2) - .5) / this.w, (hal(n + 1, 3) - .5) / this.h); } U.iP.value.makeTranslation(oj.x * 2, oj.y * 2, 0).premultiply(cam.projectionMatrixInverse); U.cW.value.copy(cam.matrixWorld); U.fr.value = this.taa ? G.uFrm.value : 0; fsCamPos(this.m, cam); fsPass(r, this.m, this.a); this.b.uniforms.t.value = this.a.texture; { const k = this.taa ? .8 : 1; this.b.uniforms.px.value.set(k / this.w, k / this.h); } fsPass(r, this.b, this.c); G.uCT.value = this.c.texture; }
}
