'use strict';
/* Pencil renderer: a small WebGL2 engine.
   Meshes are shaded with hatching, every edge is a wobbly pencil stroke, and one shadow map
   feeds the cross-hatching. app.js owns the game; this file knows nothing about it. */

const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]),
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
};
// 4x4 matrices are column-major arrays, as WebGL wants them.
const M4 = {
  mul(a, b) {
    const o = new Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  },
  persp(f, asp, n, r) { return [f / asp, 0, 0, 0, 0, f, 0, 0, 0, 0, (r + n) / (n - r), -1, 0, 0, 2 * r * n / (n - r), 0]; },
  ortho(s, n, f) { return [1 / s, 0, 0, 0, 0, 1 / s, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]; },
  look(e, t, up) {
    const z = V.norm(V.sub(e, t)), x = V.norm(V.cross(up, z)), y = V.cross(z, x);
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V.dot(x, e), -V.dot(y, e), -V.dot(z, e), 1];
  },
  // Build a model matrix from three axis vectors and a position.
  basis: (x, y, z, p) => [...x, 0, ...y, 0, ...z, 0, ...p, 1],
  pt(m, p) {
    const o = [0, 1, 2, 3].map(r => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]);
    return [o[0] / o[3], o[1] / o[3], o[2] / o[3], o[3]];
  },
};
const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const SUN = V.norm([-.55, 1, .32]);
const GRAPHITE = [.17, .17, .21];

const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}`;

const MESH_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in float m;
uniform mat4 uVP,uM,uLVP;out vec3 vP,vN,vW;flat out float vM;out vec4 vS;
void main(){vec4 w=uM*vec4(p,1);vW=w.xyz;vP=p;vN=n;vM=m;vS=uLVP*w;gl_Position=uVP*w;}`;

const MESH_FS = `#version 300 es
precision highp float;
in vec3 vP,vN,vW;flat in float vM;in vec4 vS;out vec4 o;
uniform mat4 uM;uniform vec3 uSun,uTint;uniform highp sampler2D uSh;uniform float uShadow,uX,uJit,uGrid; // uX: left edge of the sheet
${NOISE}
const vec3 PAL[10]=vec3[10](vec3(.9,.88,.8),vec3(.34,.35,.40),vec3(.85,.27,.24),vec3(.23,.47,.76),vec3(.36,.62,.28),vec3(.94,.70,.18),vec3(.92,.49,.17),vec3(.54,.39,.71),vec3(.86,.80,.66),vec3(.25,.61,.60));
// One layer of parallel pencil strokes. Falls back to its average tone when strokes get too fine.
float hatch(vec2 p,float a,float f,float w){
 float c=cos(a),s=sin(a);p=vec2(c*p.x+s*p.y,c*p.y-s*p.x);
 p.y+=(vn(p*1.6)-.5)*.13;float q=p.y*f,id=floor(q),aa=fwidth(q);
 w*=.45+1.1*vn(vec2(p.x*1.8+id*7.3,id*3.1));
 float d=abs(fract(q)-.5),l=1.-smoothstep(w-aa*.5,w+aa*.5+.02,d);
 return mix(l,clamp(w*2.,0.,1.),smoothstep(.35,.95,aa));}
float line(float d,float w){float a=max(fwidth(d),1e-4);return 1.-smoothstep(w,w+a*1.2,abs(d));}
float gridl(float x,float w){float f=fwidth(x),d=abs(fract(x+.5)-.5);return (1.-smoothstep(w,w+f*1.2,d))*(1.-smoothstep(.3,.8,f));}
void main(){
 int m=int(vM+.5);bool fog=m>=100;if(fog)m-=100;bool cut=m>=60;if(cut)m-=60;
 vec3 n=normalize(vN),wn=normalize(mat3(uM)*n);
 vec2 uv=abs(n.y)>.6?vP.xz:(abs(n.x)>abs(n.z)?vP.zy:vP.xy);
 float g=vn(uv*34.)*.6+vn(uv*83.)*.4;
 vec3 ink=vec3(.17,.17,.21),paper=vec3(.972,.968,.945)-(g-.5)*.035,col=paper;
 float sh=0.;
 if(uShadow>.5){vec3 s=vS.xyz/vS.w*.5+.5;s.xy+=(vec2(vn(vW.xz*9.),vn(vW.zx*9.+7.))-.5)*uJit;
  if(all(greaterThan(s.xy,vec2(0)))&&all(lessThan(s.xy,vec2(1))))sh=texture(uSh,s.xy).r<s.z-.0022?1.:0.;}
 bool top=n.y>.9;
 vec3 tint=vec3(1);float k=0.,dt=0.;vec3 dc=ink;
 if(m==1){k=.34;tint=vec3(.62,.64,.70);
  vec2 b=uv*(top?vec2(1.5,2.):vec2(2.,4.));b+=(vec2(vn(uv*2.3),vn(uv*2.3+9.))-.5)*.16;
  float r=floor(b.y);b.x+=.5*mod(r,2.);dt=max(gridl(b.x,.03),gridl(b.y,.035))*.62*smoothstep(.12,.5,vn(uv*5.));
  k+=.3*step(.72,h21(floor(b)+3.));}
 else if(m==2){k=.62;tint=vec3(.50,.72,.34);
  vec2 q=uv*4.,c=floor(q),f=fract(q)-.5;float r=h21(c);f-=vec2(h21(c+5.)-.5,h21(c+8.)-.5)*.4;
  float t1=length(vec2(f.x-f.y*.45,max(abs(f.y)-.17,0.))),t2=length(vec2(f.x+.12+f.y*.5,max(abs(f.y)-.13,0.)));
  dt=r>.45?(1.-smoothstep(.02,.06+fwidth(q.x)*.7,min(t1,t2)))*.75:0.;dc=vec3(.18,.36,.16);}
 else if(m==3){k=.72;tint=vec3(.40,.68,.90);
  float y=uv.y*3.2+sin(uv.x*5.+floor(uv.y)*1.7)*.16;dt=gridl(y,.05)*smoothstep(.42,.6,vn(vec2(uv.x*1.4,floor(y+.5)*3.7)));dc=vec3(.12,.34,.62);}
 else if(m==4||m==6){k=m==4?.66:.72;tint=vec3(.84,.60,.36);
  float y=m==4?uv.x*4.:uv.x*7.;dt=gridl(y,.045)*.75;dt=max(dt,.4*hatch(uv.yx,.03,13.,.07));dc=vec3(.36,.22,.13);}
 else if(m==5){k=.5;tint=vec3(.80,.66,.48);vec2 q=uv*6.,c=floor(q);float r=h21(c);
  dt=r>.5?1.-smoothstep(.04,.11,length(fract(q)-.5-(vec2(r,h21(c+4.))-.5)*.6)):0.;dt*=.7;}
 else if(m==7){k=.8;tint=vec3(.32,.60,.33);}
 else if(m==8){k=.42;tint=vec3(.58,.60,.66);}
 else if(m==9){k=.95;tint=vec3(.96,.52,.16);}
 else if(m==10){
  float a=max(hatch(uv,.7,5.,.34),max(hatch(uv,-.5,6.,.3),hatch(uv,1.9,5.,.24)));
  o=vec4(mix(paper,ink,a*(.55+.35*g)),1);return;}
 else if(m==20){ // the cutting mat under the pad
  col=vec3(.20,.42,.52)-(g-.5)*.03;vec2 q=vW.xz;
  float l=max(gridl(q.x*.5,.012),gridl(q.y*.5,.012))*.32;l=max(l,max(gridl(q.x*.1,.004),gridl(q.y*.1,.004))*.6);
  col=mix(col,vec3(.72,.87,.90),l);col=mix(col,vec3(.07,.18,.25),sh*.62*hatch(q,.75,3.4,.42)+sh*.2);o=vec4(col,1);return;}
 else if(m==21){ // sheet margin: red rule and punched holes
  if(top){vec2 q=vW.xz-vec2(uX,0);col=mix(col,vec3(.86,.30,.30),.75*max(line(q.x+.32,.018),line(q.x+.42,.018)));
   float hz=abs(fract(q.y*.5)-.5)*2.,d=length(vec2(q.x+1.3,hz));
   if(d<.2){o=vec4(.12,.27,.34,1);return;}col=mix(col,ink,.6*line(d-.215,.012));}
  else col=mix(col,ink,.35*gridl(vP.y*28.,.12));}
 else if(m>=40){k=m==40?.12:.8;tint=PAL[min(m-40,9)];}
 else if(m>=30){k=m==30?.92:.8;tint=uTint;}
 float cp=k*(.60+.40*hatch(uv,.95,8.,.34))*(.62+.62*g);
 col=mix(col,tint,clamp(cp,0.,1.));
 if(top&&m<10&&uGrid>.5){float gl=max(gridl(vW.x,.010),gridl(vW.z,.010));col=mix(col,vec3(.42,.66,.86),gl*(m==0?.85:.42));}
 col=mix(col,dc,dt*(.55+.5*g));
 float lit=dot(wn,uSun),tone=clamp(.62-lit*.72,0.,.7);if(m!=21||!top)tone=max(tone,sh*.56);else tone=sh*.5;
 float hz=0.;
 if(tone>.10)hz=max(hz,hatch(uv,.78,7.,.09+.34*(tone-.1)));
 if(tone>.38)hz=max(hz,hatch(uv,-.42,7.5,.05+.5*(tone-.38)));
 col=mix(col,ink,hz*(.34+.40*g));
 if(cut&&top)col=mix(col,ink,.62*hatch(uv,.78,4.5,.15)*(.6+.5*g));
 if(fog)col=mix(col,ink,.42*hatch(uv,.7,3.,.24)+.12);
 o=vec4(col,1);}`;

const LINE_VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 c;layout(location=1) in vec3 a;layout(location=2) in vec3 b;
layout(location=3) in vec4 s;layout(location=4) in vec4 k; // s: seed,width,overshoot,wobble
uniform mat4 uVP,uM;uniform vec2 uR;uniform float uF,uB,uDpr;
out float vE,vT;out vec3 vW;out vec4 vC;flat out float vSd;
float h(float x){return fract(sin(x*127.1)*43758.5453);}
float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h(i),h(i+1.),f);}
void main(){
 vec3 A=(uM*vec4(a,1)).xyz,B=(uM*vec4(b,1)).xyz,d=B-A;float L=max(length(d),1e-4);vec3 u=d/L;
 float t=mix(-s.z,L+s.z,c.x);vec3 P=A+u*t;
 vec4 p0=uVP*vec4(P,1),p1=uVP*vec4(P+u*.02,1);
 vec2 e=(p1.xy/p1.w-p0.xy/p0.w)*uR;e=length(e)>1e-6?normalize(e):vec2(1,0);vec2 nn=vec2(-e.y,e.x);
 float px=.5*uR.y*uF/p0.w,sd=s.x+uB*17.;
 float w=clamp(s.y*px,.75*uDpr,9.*uDpr)*.5+.5;
 float wob=((n1(t*1.1+sd)-.5)*.085+(n1(t*4.+sd*2.)-.5)*.03)*s.w*px;
 vec2 off=nn*(wob+c.y*w*1.35);
 gl_Position=p0+vec4(off/uR*2.*p0.w,-.0016*p0.w*min(1.,14./p0.w),0);
 vE=c.y;vT=c.x;vW=P;vC=k;vC.a*=clamp(s.y*px/(.75*uDpr)*1.1,.16,1.); // far-off strokes go lighter instead of merging into black
 vSd=sd;}`;
const LINE_FS = `#version 300 es
precision highp float;in float vE,vT;in vec3 vW;in vec4 vC;flat in float vSd;out vec4 o;
${NOISE}
void main(){float g=vn(vec2(vW.x+vW.y*.7,vW.z+vW.y*.7)*42.+vSd);
 float a=(1.-smoothstep(.45,1.,abs(vE)))*(.55+.75*g)*(.72+.4*vn(vec2(vT*6.,vSd)));
 a=clamp(a,0.,1.)*vC.a;o=vec4(vC.rgb*a,a);}`;

const TEX_VS = `#version 300 es
precision highp float;layout(location=0) in vec3 p;layout(location=1) in vec2 t;
uniform mat4 uVP,uM;out vec2 vT;void main(){vT=t;gl_Position=uVP*uM*vec4(p,1);}`;
const TEX_FS = `#version 300 es
precision highp float;in vec2 vT;uniform sampler2D uT;uniform float uA,uCut;uniform vec3 uMul;out vec4 o;
void main(){vec4 c=texture(uT,vT);if(c.a<uCut)discard;float a=(uCut>.3?1.:c.a)*uA;vec3 r=uCut>.3?c.rgb/max(c.a,.01):c.rgb/max(c.a,.01);o=vec4(r*uMul*a,a);}`;
const SH_VS = `#version 300 es
precision highp float;layout(location=0) in vec3 p;uniform mat4 uVP,uM;void main(){gl_Position=uVP*uM*vec4(p,1);}`;
const SH_FS = `#version 300 es
precision highp float;out vec4 o;void main(){o=vec4(1);}`;

/* Geometry collector. Faces go to v, pencil edges to e. */
class Geo {
  constructor() { this.v = []; this.e = []; this.x = p => p; this.seed = 1; }
  face(pts, mat) {
    pts = pts.map(this.x);
    const n = V.norm(V.cross(V.sub(pts[1], pts[0]), V.sub(pts[2], pts[0])));
    for (let i = 1; i < pts.length - 1; i++) for (const p of [pts[0], pts[i], pts[i + 1]]) this.v.push(...p, ...n, mat);
  }
  // Each edge is stroked twice with different seeds: the sketchy double line.
  line(a, b, { w = .034, col = GRAPHITE, a: al = .85, over = .05, wob = 1, twice = true } = {}) {
    a = this.x(a); b = this.x(b);
    // The wobble comes from the place on the map, so strokes keep their shape when a wall is redrawn at another height.
    this.seed = Math.abs(Math.sin(a[0] * 12.99 + a[2] * 78.23 + b[0] * 37.72 + b[2] * 4.13 + w * 91.7) * 9781.3) % 97;
    this.e.push(...a, ...b, this.seed, w, over, wob, ...col, al);
    if (twice) this.e.push(...a, ...b, this.seed + 31, w * .6, over * 1.8, wob * 1.4, ...col, al * .6);
  }
  // n-sided prism or (r1 = 0) cone, standing on y0.
  prism(cx, cz, n, r0, r1, y0, y1, mat, rot = 0, opt) {
    const ring = (r, y) => Array.from({ length: n }, (_, i) => {
      const t = rot + i / n * Math.PI * 2; return [cx + Math.cos(t) * r, y, cz + Math.sin(t) * r];
    });
    const A = ring(r0, y0), B = ring(r1, y1);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      if (r1) this.face([A[i], B[i], B[j], A[j]], mat); else this.face([A[i], [cx, y1, cz], A[j]], mat);
      this.line(A[i], A[j], opt);
      if (r1) this.line(B[i], B[j], opt);
      if (n < 9) this.line(A[i], r1 ? B[i] : [cx, y1, cz], opt);
    }
    if (r1) this.face(B.slice().reverse(), mat);
  }
  box(cx, cz, w, d, y0, y1, mat, opt) {
    const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2;
    const P = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
    this.face(P.map(p => [p[0], y1, p[1]]).reverse(), mat);
    for (let i = 0; i < 4; i++) {
      const a = P[i], b = P[(i + 1) % 4];
      this.face([[a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]], [b[0], y0, b[1]]], mat);
      this.line([a[0], y1, a[1]], [b[0], y1, b[1]], opt);
      this.line([a[0], y0, a[1]], [b[0], y0, b[1]], opt);
      this.line([a[0], y0, a[1]], [a[0], y1, a[1]], opt);
    }
  }
}

class Pencil {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('webgl2');
    this.canvas = canvas;
    this.pMesh = this.prog(MESH_VS, MESH_FS); this.pLine = this.prog(LINE_VS, LINE_FS);
    this.pTex = this.prog(TEX_VS, TEX_FS); this.pSh = this.prog(SH_VS, SH_FS);
    const S = 34, strip = [];
    for (let i = 0; i <= S; i++) strip.push(i / S, -1, i / S, 1);
    this.stripN = strip.length / 2; this.strip = this.buf(strip);
    this.quad = this.texGeo([[-.5, 0, 0, 0, 1], [.5, 0, 0, 1, 1], [.5, 1, 0, 1, 0], [-.5, 0, 0, 0, 1], [.5, 1, 0, 1, 0], [-.5, 1, 0, 0, 0]].flat());
    const n = this.shSize = 2048;
    this.shTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.shTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, n, n, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.shFb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.shFb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shTex, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.cam = { x: 12, z: 12, yaw: .6, pitch: .85, dist: 26 };
    this.F = 1 / Math.tan(.33); this.maxDpr = 2;
  }
  prog(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h);
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h));
      gl.attachShader(p, h);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const a = gl.getActiveUniform(p, i).name; u[a] = gl.getUniformLocation(p, a); }
    return { p, u };
  }
  buf(arr, usage) { const gl = this.gl, b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), usage || gl.STATIC_DRAW); return b; }
  attr(loc, n, stride, off, div) { const gl = this.gl; gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, stride * 4, off * 4); if (div) gl.vertexAttribDivisor(loc, 1); }
  // Upload a Geo. Pass the previous result to reuse its buffers.
  upload(geo, old) {
    const gl = this.gl;
    if (old) {
      gl.bindBuffer(gl.ARRAY_BUFFER, old.vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(geo.v), gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, old.eb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(geo.e), gl.DYNAMIC_DRAW);
      old.nv = geo.v.length / 7; old.ne = geo.e.length / 14; return old;
    }
    const m = { nv: geo.v.length / 7, ne: geo.e.length / 14 };
    m.va = gl.createVertexArray(); gl.bindVertexArray(m.va); m.vb = this.buf(geo.v);
    this.attr(0, 3, 7, 0); this.attr(1, 3, 7, 3); this.attr(2, 1, 7, 6);
    m.ea = gl.createVertexArray(); gl.bindVertexArray(m.ea);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.strip); this.attr(0, 2, 2, 0);
    m.eb = this.buf(geo.e); this.attr(1, 3, 14, 0, 1); this.attr(2, 3, 14, 3, 1); this.attr(3, 4, 14, 6, 1); this.attr(4, 4, 14, 10, 1);
    gl.bindVertexArray(null); return m;
  }
  texGeo(arr) { const gl = this.gl, va = gl.createVertexArray(); gl.bindVertexArray(va); this.buf(arr); this.attr(0, 3, 5, 0); this.attr(1, 2, 5, 3); gl.bindVertexArray(null); return { va, n: arr.length / 5 }; }
  texture(cv) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const x = gl.getExtension('EXT_texture_filter_anisotropic'); if (x) gl.texParameterf(gl.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return t;
  }
  // size overrides the layout size, for pictures drawn off screen
  get cw() { return this.size ? this.size[0] : this.canvas.clientWidth; }
  get ch() { return this.size ? this.size[1] : this.canvas.clientHeight; }
  resize() {
    const c = this.canvas, d = this.dpr = this.size ? 1 : Math.min(window.devicePixelRatio || 1, this.maxDpr || 2), w = Math.max(1, Math.round(this.cw * d)), h = Math.max(1, Math.round(this.ch * d));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; return true; }
    return false;
  }
  updateCam() {
    const k = this.cam, cp = Math.cos(k.pitch), t = [k.x, k.y || 0, k.z];
    this.eye = V.add(t, V.mul([cp * Math.sin(k.yaw), Math.sin(k.pitch), cp * Math.cos(k.yaw)], k.dist));
    this.right = [Math.cos(k.yaw), 0, -Math.sin(k.yaw)]; this.fwd = [-Math.sin(k.yaw), 0, -Math.cos(k.yaw)];
    this.upv = V.cross(this.right, V.norm(V.sub(t, this.eye)));
    this.dir = V.norm(V.sub(t, this.eye));
    this.asp = this.cw / Math.max(1, this.ch);
    this.VP = M4.mul(M4.persp(this.F, this.asp, .5, 420), M4.look(this.eye, t, this.fwd));
  }
  // Pointer position (CSS px in the canvas) to a world ray.
  ray(x, y) {
    const nx = (x / this.cw * 2 - 1) * this.asp / this.F, ny = (1 - y / this.ch * 2) / this.F;
    return V.norm(V.add(this.dir, V.add(V.mul(this.right, nx), V.mul(this.upv, ny))));
  }
  screen(p) { const q = M4.pt(this.VP, p); return [(q[0] + 1) / 2 * this.cw, (1 - q[1]) / 2 * this.ch, q[3]]; }
  mesh(m, M = IDENT, tint = [1, 1, 1]) {
    const gl = this.gl, u = this.pMesh.u; gl.uniformMatrix4fv(u.uM, false, M); gl.uniform3fv(u.uTint, tint);
    gl.bindVertexArray(m.va); gl.drawArrays(gl.TRIANGLES, 0, m.nv);
  }
  lines(m, M = IDENT) {
    if (!m.ne) return; const gl = this.gl; gl.uniformMatrix4fv(this.pLine.u.uM, false, M);
    gl.bindVertexArray(m.ea); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, this.stripN, m.ne);
  }
  tex(geo, t, M, a = 1, cut = .5, mul = [1, 1, 1]) {
    const gl = this.gl, u = this.pTex.u; gl.bindTexture(gl.TEXTURE_2D, t); gl.uniformMatrix4fv(u.uM, false, M);
    gl.uniform1f(u.uA, a); gl.uniform1f(u.uCut, cut); gl.uniform3fv(u.uMul, mul); gl.bindVertexArray(geo.va); gl.drawArrays(gl.TRIANGLES, 0, geo.n);
  }
  useMesh(shadow) {
    const gl = this.gl, { p, u } = this.pMesh; gl.useProgram(p); gl.uniformMatrix4fv(u.uVP, false, this.VP); gl.uniformMatrix4fv(u.uLVP, false, this.LVP);
    gl.uniform3fv(u.uSun, SUN); gl.uniform1f(u.uShadow, shadow ? 1 : 0); gl.uniform1f(u.uGrid, this.grid === 0 ? 0 : 1); gl.uniform1f(u.uX, this.orgX || 0); gl.uniform1f(u.uJit, Math.min(.0032, .064 / (this.sunR || 20))); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.shTex); gl.uniform1i(u.uSh, 0);
  }
  useLines(boil) {
    const gl = this.gl, { p, u } = this.pLine; gl.useProgram(p); gl.uniformMatrix4fv(u.uVP, false, this.VP);
    gl.uniform2f(u.uR, this.canvas.width, this.canvas.height); gl.uniform1f(u.uF, this.F); gl.uniform1f(u.uB, boil); gl.uniform1f(u.uDpr, this.dpr);
  }
  useTex(vp) { const gl = this.gl; gl.useProgram(this.pTex.p); gl.uniformMatrix4fv(this.pTex.u.uVP, false, vp || this.VP); gl.uniform1i(this.pTex.u.uT, 0); gl.activeTexture(gl.TEXTURE0); }

  /* scene: {statics:[mesh], tokens:[{M,tex,base,baseM,tint,ghost}], over:mesh, dice:[{kind,M,tint}], boil} */
  render(s, dice) {
    const gl = this.gl; this.updateCam();
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    // 1. shadow map from the sun
    const c = this.sunAt || [12, 0, 12]; this.LVP = M4.mul(M4.ortho(this.sunR || 20, 1, 80), M4.look(V.add(c, V.mul(SUN, 40)), c, [0, 0, -1]));
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shFb); gl.viewport(0, 0, this.shSize, this.shSize); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND);
    gl.useProgram(this.pSh.p); gl.uniformMatrix4fv(this.pSh.u.uVP, false, this.LVP);
    const solid = (m, M) => { gl.uniformMatrix4fv(this.pSh.u.uM, false, M || IDENT); gl.bindVertexArray(m.va); gl.drawArrays(gl.TRIANGLES, 0, m.nv); };
    s.statics.forEach(m => solid(m)); s.tokens.forEach(t => solid(t.base, t.baseM));
    this.useTex(this.LVP); s.tokens.forEach(t => this.tex(this.quad, t.tex, t.M));
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    // 2. paper and pencil
    gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.clearColor(...(this.sky || [.2, .42, .52]), 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this.useMesh(true); s.statics.forEach(m => this.mesh(m)); s.tokens.forEach(t => this.mesh(t.base, t.baseM, t.tint));
    this.useTex(); s.tokens.forEach(t => this.tex(this.quad, t.tex, t.M, 1, .5, t.mul));
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    // Minis hidden behind walls show through as a faint sketch.
    gl.depthFunc(gl.GREATER); s.tokens.forEach(t => this.tex(this.quad, t.tex, t.M, .2, .05)); gl.depthFunc(gl.LEQUAL);
    this.useLines(s.boil); s.statics.forEach(m => this.lines(m)); s.tokens.forEach(t => this.lines(t.base, t.baseM)); if (s.over) this.lines(s.over);
    gl.depthMask(true);
    // 3. dice roll on top of everything
    if (dice.length) {
      gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND);
      this.useMesh(false); dice.forEach(d => this.mesh(d.kind.mesh, d.M, d.tint));
      gl.enable(gl.BLEND); gl.depthMask(false);
      this.useTex(); dice.forEach(d => this.tex(d.kind.decals, this.atlas, d.M, 1, .02));
      this.useLines(s.boil); dice.forEach(d => this.lines(d.kind.mesh, d.M)); gl.depthMask(true);
    }
    gl.bindVertexArray(null);
  }
}

/* Dice: convex hulls from vertex lists, numbered by face. */
const DICE = (() => {
  const P = (1 + Math.sqrt(5)) / 2, q = 1 / P, s = [-1, 1], out = {};
  const pts = {
    4: [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]],
    6: s.flatMap(x => s.flatMap(y => s.map(z => [x, y, z]))),
    8: [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]],
    10: [[0, 1, 0], [0, -1, 0], ...Array.from({ length: 10 }, (_, i) => [Math.cos(i * Math.PI / 5), i % 2 ? .1056 : -.1056, Math.sin(i * Math.PI / 5)])],
    12: [...s.flatMap(x => s.flatMap(y => s.map(z => [x, y, z]))), ...s.flatMap(a => s.flatMap(b => [[0, a * q, b * P], [a * q, b * P, 0], [a * P, 0, b * q]]))],
    20: s.flatMap(a => s.flatMap(b => [[0, a, b * P], [a, b * P, 0], [a * P, 0, b]])),
  };
  for (const k in pts) {
    const R = V.len(pts[k][0]), scale = { 4: 1.15, 6: .98, 8: 1.05, 10: 1.05, 12: 1, 20: 1.05 }[k], vs = pts[k].map(v => V.mul(v, scale / R)), faces = new Map();
    for (let a = 0; a < vs.length; a++) for (let b = a + 1; b < vs.length; b++) for (let c = b + 1; c < vs.length; c++) {
      let n = V.norm(V.cross(V.sub(vs[b], vs[a]), V.sub(vs[c], vs[a]))), d = V.dot(n, vs[a]);
      if (d < 0) { n = V.mul(n, -1); d = -d; }
      if (d < .05 || vs.some(v => V.dot(n, v) > d + 1e-3)) continue;
      const key = n.map(x => Math.round(x * 50)).join(); if (!faces.has(key)) faces.set(key, { n, d });
    }
    out[k] = [...faces.values()].map(({ n, d }) => {
      const f = vs.filter(v => Math.abs(V.dot(n, v) - d) < 2e-3), c = V.mul(f.reduce(V.add), 1 / f.length), u = V.norm(V.sub(f[0], c)), w = V.cross(n, u);
      f.sort((a, b) => Math.atan2(V.dot(V.sub(a, c), w), V.dot(V.sub(a, c), u)) - Math.atan2(V.dot(V.sub(b, c), w), V.dot(V.sub(b, c), u)));
      let up = f[0];
      if (k == 6) up = V.mul(V.add(f[0], f[1]), .5);
      if (k == 10) up = f.reduce((a, b) => Math.abs(b[1]) > Math.abs(a[1]) ? b : a);
      up = V.norm(V.sub(up, c));
      const inr = Math.min(...f.map((v, i) => V.len(V.sub(V.mul(V.add(v, f[(i + 1) % f.length]), .5), c))));
      return { n, d, f, c, up, inr };
    });
  }
  return out;
})();

function buildDice(R, font) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1024; const x = cv.getContext('2d');
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#26262e';
  const put = (i, t) => { x.font = `${t.length > 1 ? 82 : 104}px ${font}`; x.fillText(t, i % 8 * 128 + 64, (i >> 3) * 128 + 68); if (t === '6' || t === '9') x.fillRect(i % 8 * 128 + 42, (i >> 3) * 128 + 112, 44, 6); };
  for (let i = 0; i <= 20; i++) put(i, String(i));
  for (let i = 0; i < 10; i++) put(24 + i, i + '0');
  R.atlas = R.texture(cv);
  const kinds = {};
  for (const id of ['4', '6', '8', '10', '12', '20', '00']) {
    const faces = DICE[id === '00' ? 10 : id], g = new Geo(), dec = [], seen = new Set();
    faces.forEach((F, i) => {
      g.face(F.f, 31);
      F.f.forEach((a, j) => { const b = F.f[(j + 1) % F.f.length], key = [a, b].map(p => p.map(q => q.toFixed(2)).join()).sort().join('|'); if (!seen.has(key)) { seen.add(key); g.line(a, b, { w: .07, over: .06, wob: .8 }); } });
      const cell = id === '00' ? 24 + i : id === '10' ? i : i + 1, h = F.inr * ({ 4: .95, 6: .85, 8: .95, 10: .95, '00': .9, 12: .85, 20: 1.05 })[id];
      const r = V.cross(F.up, F.n), c = V.add(F.c, V.mul(F.n, .012)), u0 = cell % 8 / 8, v0 = (cell >> 3) / 8;
      const at = (a, b) => [...V.add(c, V.add(V.mul(r, a * h), V.mul(F.up, b * h))), u0 + (a + 1) / 16, v0 + (1 - b) / 16];
      dec.push(...at(-1, -1), ...at(1, -1), ...at(1, 1), ...at(-1, -1), ...at(1, 1), ...at(-1, 1));
    });
    kinds[id] = { faces, mesh: R.upload(g), decals: R.texGeo(dec) };
  }
  return kinds;
}
