/* Frente Viva: materiais, modelos e cenário. Tudo é gerado por código, sem arquivos de textura.
   Duas facções originais: Colônia (máquinas industriais) e Basalto (lajes de pedra em torno de um núcleo de lava). */
(function (root) {
'use strict';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), lin = c => new THREE.Color(c).convertSRGBToLinear();
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, PI = Math.PI;
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;

// ── Ruído ──
const hash = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967295; };
function noise(x, y, z = 0) {
  const a = Math.floor(x), b = Math.floor(y), c = Math.floor(z), f = t => t * t * (3 - 2 * t), u = f(x - a), v = f(y - b), w = f(z - c), L = (p, q, t) => p + (q - p) * t;
  const k = d => L(L(hash(a, b, c + d), hash(a + 1, b, c + d), u), L(hash(a, b + 1, c + d), hash(a + 1, b + 1, c + d), u), v); return L(k(0), k(1), w);
}
const fbm = (x, y, z = 0, o = 4) => { let s = 0, a = .5, n = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y, z); n += a; x = x * 2.03 + 7; y = y * 2.03 + 3; z *= 2.03; a *= .5; } return s / n; };

// ── Texturas geradas ──
function tex(n, draw, mip = true) { const c = document.createElement('canvas'); c.width = c.height = n; draw(c.getContext('2d'), n); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (!mip) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; } return t; }
// Ruído que se repete sem emenda: R macio, G fino, B fissuras
const noiseT = tex(512, (x, n) => {
  const im = x.createImageData(n, n), d = im.data, per = (px, py, f, s) => { const a = Math.floor(px * f), b = Math.floor(py * f), u = px * f - a, v = py * f - b, q = t => t * t * (3 - 2 * t), h = (i, j) => hash((i % f + f) % f, (j % f + f) % f, s); return (h(a, b) * (1 - q(u)) + h(a + 1, b) * q(u)) * (1 - q(v)) + (h(a, b + 1) * (1 - q(u)) + h(a + 1, b + 1) * q(u)) * q(v); };
  const pts = []; for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) pts.push([(i + hash(i, j, 91)) / 12, (j + hash(i, j, 92)) / 12]);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const u = i / n, v = j / n, r = per(u, v, 4, 1) * .5 + per(u, v, 9, 2) * .28 + per(u, v, 21, 3) * .22, g = per(u, v, 48, 4) * .5 + per(u, v, 110, 5) * .5;
    let a = 9, b = 9; const ci = u * 12 | 0, cj = v * 12 | 0, w = (r - .5) * .05; for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) { const p = pts[(ci + y + 12) % 12 * 12 + (cj + z + 12) % 12]; let dx = Math.abs(p[0] - u - w), dy = Math.abs(p[1] - v + w); if (dx > .5) dx = 1 - dx; if (dy > .5) dy = 1 - dy; const e = Math.hypot(dx, dy); if (e < a) { b = a; a = e; } else if (e < b) b = e; }
    const k = (j * n + i) * 4; d[k] = r * 255; d[k + 1] = g * 255; d[k + 2] = clamp((b - a) * 12 * 3.2, 0, 1) * 255; d[k + 3] = 255;
  } x.putImageData(im, 0, 0);
});
// Chapas de metal: R altura (junções e rebites), G variação de tom, B desgaste
const panelT = tex(512, (x, n) => {
  x.fillStyle = 'rgb(200,128,0)'; x.fillRect(0, 0, n, n); const cut = (a, b, w, h, k) => { if (k > 0 && (w > 70 || h > 70)) { if (w > h) { const s = w * (.35 + rnd() * .3) | 0; cut(a, b, s, h, k - 1); cut(a + s, b, w - s, h, k - 1); } else { const s = h * (.35 + rnd() * .3) | 0; cut(a, b, w, s, k - 1); cut(a, b + s, w, h - s, k - 1); } return; }
    x.fillStyle = `rgb(${190 + rnd() * 40 | 0},${88 + rnd() * 90 | 0},0)`; x.fillRect(a, b, w, h); x.strokeStyle = 'rgb(30,60,0)'; x.lineWidth = 3; x.strokeRect(a, b, w, h); x.fillStyle = 'rgb(255,170,0)'; for (const [p, q] of [[9, 9], [w - 9, 9], [9, h - 9], [w - 9, h - 9]]) { x.beginPath(); x.arc(a + p, b + q, 2.4, 0, 7); x.fill(); }
    if (rnd() < .3 && w > 40 && h > 40) for (let i = 0; i < 4; i++) { x.fillStyle = 'rgb(50,60,0)'; x.fillRect(a + w * .3, b + h * .35 + i * 7, w * .4, 3); } };
  cut(0, 0, n, n, 6);
});
const puffT = tex(128, (x, n) => { const im = x.createImageData(n, n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const u = i / n * 2 - 1, v = j / n * 2 - 1, r = Math.hypot(u, v), f = fbm(i / 18, j / 18, 4), k = (j * n + i) * 4; im.data[k] = im.data[k + 1] = im.data[k + 2] = 110 + f * 145; im.data[k + 3] = clamp((1 - r) * 1.5 - (f < .5 ? (.5 - f) * 1.6 : 0), 0, 1) * 255; } x.putImageData(im, 0, 0); }, false);

// ── Texturas fotográficas (ambientCG, domínio público) ──
const loading = new THREE.LoadingManager(), TL = new THREE.TextureLoader(loading), photo = n => { const t = TL.load('a/' + n + '.jpg'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
// Névoa com espalhamento do sol: o horizonte clareia na direção da luz
THREE.ShaderChunk.fog_pars_vertex += '\n#ifdef USE_FOG\nvarying vec3 vFogW;\n#endif'; THREE.ShaderChunk.fog_vertex += '\n#ifdef USE_FOG\nvFogW=(vec4(mvPosition.xyz,0.)*viewMatrix).xyz;\n#endif';
THREE.ShaderChunk.fog_pars_fragment += '\n#ifdef USE_FOG\nvarying vec3 vFogW;\n#endif';
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
 float fogFactor=smoothstep(fogNear,fogFar,fogDepth);fogFactor=1.-pow(1.-fogFactor,1.6);float fvS=pow(max(dot(normalize(vFogW),vec3(-.6508,.6074,-.4555)),0.),6.);
 gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor*(1.+vec3(1.1,.75,.45)*fvS),fogFactor);
#endif`;

// ── Materiais ──
const U = { uT: { value: 0 }, tN: { value: noiseT }, tP: { value: panelT }, tS: { value: null }, tW: { value: null }, tM: { value: photo('metal') }, aC: { value: photo('areia_c') }, aN: { value: photo('areia_n') }, dC: { value: photo('terra_c') }, dN: { value: photo('terra_n') }, rC: { value: photo('rocha_c') }, rN: { value: photo('rocha_n') }, fC: { value: photo('piso_c') }, fN: { value: photo('piso_n') } };
const BUMP = `vec3 fvB(vec3 n,float h,float k){vec3 p=-vViewPosition;vec3 dx=dFdx(p),dy=dFdy(p);vec3 a=cross(dy,n),b=cross(n,dx);float d=dot(dx,a);d*=gl_FrontFacing?1.:-1.;vec3 g=sign(d)*(dFdx(h)*a+dFdy(h)*b)*k;return normalize(abs(d)*n-g);}
vec3 fvT(sampler2D t,vec3 p,vec3 n){vec3 w=pow(abs(n),vec3(5.));w/=w.x+w.y+w.z;return texture2D(t,p.zy).rgb*w.x+texture2D(t,p.xz).rgb*w.y+texture2D(t,p.xy).rgb*w.z;}`;
// O contorno (fvRim) pinta a borda das unidades com a cor da facção para destacar a silhueta vista de cima
function makeMat(kind) { // 'metal', 'pedra' (Basalto) e 'rocha' (cenário)
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 1 }), metal = kind === 'metal', rocha = kind === 'rocha', S = rocha ? '.11' : '.42';
  m.customProgramCacheKey = () => 'fv' + kind;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aMat;varying vec4 vMat;varying vec3 vOP,vON;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat=aMat;vOP=position;vON=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vMat;varying vec3 vOP,vON;uniform mat3 normalMatrix;uniform float uT;uniform sampler2D tN,${metal ? 'tP,tM' : 'rC,rN'};`)
      .replace('void main() {', BUMP + `
vec3 fvN(sampler2D t,vec3 p,vec3 n,float k,out float ro){vec3 w=pow(abs(n),vec3(5.));w/=w.x+w.y+w.z;vec3 x=texture2D(t,p.zy).rgb,y=texture2D(t,p.xz).rgb,z=texture2D(t,p.xy).rgb;ro=x.b*w.x+y.b*w.y+z.b*w.z;x=x*2.-1.;y=y*2.-1.;z=z*2.-1.;return normalize(n+k*(w.x*vec3(0.,x.y,x.x)+w.y*vec3(y.x,0.,-y.y)+w.z*vec3(z.x,z.y,0.)));}
void main() {`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 oN=normalize(vON);float lit=step(.5,vMat.z),ao=vMat.w;vec3 nz=fvT(tN,vOP*${rocha ? '.085' : '.22'},oN);float fvH=0.,fvR=0.,far=1.-smoothstep(30.,90.,length(vViewPosition));vec3 nObj=oN;
        ${metal ? `vec3 pn=fvT(tP,vOP*.24,oN),mt=fvT(tM,vOP*.35,oN),m2=fvT(tM,vOP*1.3,oN);fvH=pn.r*.011*far;float scr=smoothstep(.66,.82,nz.r*.8+m2.g*.28);float dirt=smoothstep(2.,.0,vOP.y)*.55*(.3+nz.r)+(1.-ao)*.5;
          diffuseColor.rgb*=mix(1.,(.75+.3*pn.g)*(.55+.5*smoothstep(.1,.55,pn.r))*(.75+.5*mt.r),1.-lit);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.19,.18),scr*.55*(1.-lit));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.15,.095,.06),dirt*.8*(1.-lit));fvR=(mt.r-.5)*.55+(m2.g-.5)*.25+dirt*.35;`
        : `vec3 rw=fvT(rC,vOP*${S},oN);rw*=rw;vec3 rb=fvT(rC,vOP*${S}*.27+.3,oN);float L=dot(rw,vec3(.33))*7.5,L2=dot(rb,vec3(.33))*2.9,ro1,ro2;nObj=fvN(rN,vOP*${S},oN,${rocha ? '1.25' : '.9'},ro1);${rocha ? 'nObj=fvN(rN,vOP*.027+.3,nObj,.7,ro2);' : ''}
          diffuseColor.rgb*=mix(1.,(.25+.85*L)*(.5+.5*L2),1.-lit);fvR=(ro1-.6)*.5;
          ${rocha ? 'float band=fvT(tN,vec3(vOP.x*.008,vOP.y*.13+nz.r*.12,vOP.z*.008),vec3(1.,0.,0.)).r;diffuseColor.rgb*=.68+band*.65;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.195,.12)*(.5+.6*L),smoothstep(.5,.95,nObj.y)*.8);' : ''}`}
        diffuseColor.rgb*=mix(1.,.35+.65*ao,1.-lit);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(vMat.y+fvR,.1,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vMat.x;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${metal ? 'normal=fvB(normal,fvH,1.-lit);' : 'normal=normalize(normalMatrix*nObj)*(gl_FrontFacing?1.:-1.);'}`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse*=ao;reflectedLight.indirectSpecular*=ao*ao;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance+=diffuseColor.rgb*vMat.z*(.92+.08*sin(uT*3.+vOP.y*2.));
        ${kind !== 'rocha' ? `float fvRim=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),3.);totalEmissiveRadiance+=${kind === 'metal' ? 'vec3(.10,.42,.40)' : 'vec3(.60,.17,.03)'}*fvRim*(.3+.7*ao)*smoothstep(6.,38.,length(vViewPosition));` : ''}
        ${kind === 'pedra' ? 'float vein=(1.-smoothstep(.0,.05,nz.b))*smoothstep(.45,.62,nz.r)*(1.-lit);totalEmissiveRadiance+=vec3(1.9,.30,.03)*vein*(.7+.3*sin(uT*2.+vOP.x*3.+vOP.y*2.));' : ''}`);
  }; return m;
}
const mats = { metal: makeMat('metal'), pedra: makeMat('pedra'), rocha: makeMat('rocha') };

// ── Geometria ──
function fromTris(t) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(t, 3)); g.computeVertexNormals(); return g; }
// Caixa com cantos chanfrados; tx e tz afinam o topo. As arestas pegam luz e dão aparência de peça usinada.
function box(w, h, d, c = .05, tx = 1, tz = 1) {
  const H = [w / 2, h / 2, d / 2]; c = Math.min(c, H[0] * .45, H[1] * .45, H[2] * .45); const p = (s, a) => { const v = [0, 1, 2].map(i => s[i] * (H[i] - (i === a ? 0 : c))), k = (v[1] + H[1]) / h; v[0] *= 1 + (tx - 1) * k; v[2] *= 1 + (tz - 1) * k; return v; }, out = [];
  const tri = (a, b, e) => { const n = [(b[1] - a[1]) * (e[2] - a[2]) - (b[2] - a[2]) * (e[1] - a[1]), (b[2] - a[2]) * (e[0] - a[0]) - (b[0] - a[0]) * (e[2] - a[2]), (b[0] - a[0]) * (e[1] - a[1]) - (b[1] - a[1]) * (e[0] - a[0])]; const m = n[0] * (a[0] + b[0] + e[0]) + n[1] * (a[1] + b[1] + e[1]) + n[2] * (a[2] + b[2] + e[2]); out.push(...a, ...(m > 0 ? b : e), ...(m > 0 ? e : b)); }, quad = (a, b, e, f) => { tri(a, b, e); tri(a, e, f); }, edge = []; const mark = v => { while (edge.length < out.length / 3) edge.push(v); };
  const mk = (a, sa, b, sb, e, se) => { const s = []; s[a] = sa; s[b] = sb; s[e] = se; return s; };
  for (let a = 0; a < 3; a++) { const b = (a + 1) % 3, e = (a + 2) % 3; for (const s of [-1, 1]) { quad(p(mk(a, s, b, -1, e, -1), a), p(mk(a, s, b, 1, e, -1), a), p(mk(a, s, b, 1, e, 1), a), p(mk(a, s, b, -1, e, 1), a)); mark(0); for (const t of [-1, 1]) quad(p(mk(a, s, b, t, e, -1), a), p(mk(a, s, b, t, e, 1), a), p(mk(a, s, b, t, e, 1), b), p(mk(a, s, b, t, e, -1), b)); mark(1); } }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(p([x, y, z], 0), p([x, y, z], 1), p([x, y, z], 2)); mark(1); const g = fromTris(out); g.edge = edge; return g;
}
// cápsula e torneado: volumes arredondados para membros, capacetes e canos
const lathe = (pts, n = 16) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), n);
const cap = (a, b, h, n = 9) => { const p = []; for (let i = 0; i <= 5; i++) p.push([Math.cos(-X0 + i / 5 * X0) * a, -h / 2 + Math.sin(-X0 + i / 5 * X0) * a]); for (let i = 0; i <= 5; i++) p.push([Math.cos(i / 5 * X0) * b, h / 2 + Math.sin(i / 5 * X0) * b]); p[0][0] = p[11][0] = .0001; return lathe(p, n); }, X0 = Math.PI / 2;
const P = { l: lathe, p: cap, b: box, c: (a, b, h, n = 14) => new THREE.CylinderGeometry(a, b, h, n), s: (a, n = 2) => new THREE.IcosahedronGeometry(a, n), o: a => new THREE.OctahedronGeometry(a), k: (a, h, n = 12) => new THREE.ConeGeometry(a, h, n), t: (r, q, n = 28, a = PI * 2) => new THREE.TorusGeometry(r, q, 8, n, a),
  // asa: placa trapezoidal definida por raiz, ponta, envergadura e enflechamento
  w: (r, t, l, sw, h = .12) => { const s = new THREE.Shape(); s.moveTo(0, -r / 2); s.lineTo(l, sw - t / 2); s.lineTo(l, sw + t / 2); s.lineTo(0, r / 2); const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelSize: .04, bevelThickness: .04, bevelSegments: 1 }); g.rotateX(PI / 2); return g; },
  // lasca irregular de pedra
  r: (w, h, d, k = .3) => { const g = new THREE.IcosahedronGeometry(1, 1), a = g.attributes.position, q = rnd() * 99; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), s = 1 + (noise(x * 1.7 + q + 9, y * 1.7 + 9, z * 1.7 + 9) - .5) * k * 2; a.setXYZ(i, Math.sign(x) * Math.pow(Math.abs(x), .6) * w / 2 * s, Math.sign(y) * Math.pow(Math.abs(y), .6) * h / 2 * s, Math.sign(z) * Math.pow(Math.abs(z), .6) * d / 2 * s); } g.computeVertexNormals(); return g; } };
// nome: [cor, metal, aspereza, brilho]
const C = { T: ['#2d6361', .3, .58, 0], T2: ['#223f41', .35, .6, 0], TG: ['#3fe0d4', 0, .4, 2.2], HU: ['#8d887a', .3, .62, 0], DK: ['#2a2c2d', .55, .55, 0], MT: ['#6d7072', .95, .42, 0], PL: ['#1b1c1d', .0, .62, 0], GV: ['#34322c', 0, .85, 0], FB: ['#4b4a3d', 0, .95, 0], RB: ['#171716', 0, .92, 0], GL: ['#0c1d20', .6, .08, 0], WL: ['#ffc07a', 0, .5, 1.9], YL: ['#a87a26', .25, .6, 0], RD: ['#ff3a20', 0, .5, 4], CU: ['#a8643a', .9, .38, 0],
  BS: ['#5c5553', 0, .72, 0], BD: ['#383334', 0, .62, 0], BR: ['#6e3426', 0, .65, 0], LV: ['#ff4a0c', 0, .5, 1.7], LH: ['#ff9a3c', 0, .5, 2.6], GS: ['#7dff7a', 0, .4, 1.6], OR: ['#5ee8ff', .1, .18, .75], OW: ['#d4fbff', .1, .12, 1], GD: ['#c8953c', .95, .3, 0] };
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E3 = new THREE.Euler();
function merge(parts, bake = 1) {
  const pos = [], nor = [], col = [], mt = [], wear = lin('#77746e');
  for (const [g0, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sy = 1] of parts) {
    const g = g0.index ? g0.toNonIndexed() : g0.clone(); g.applyMatrix4(M4.compose(V(x, y, z), Q.setFromEuler(E3.set(rx, ry, rz)), V(1, sy, 1)));
    const a = g.attributes.position.array, n = g.attributes.normal.array, [h, m, r, e] = C[c] || [c, 0, .85, 0], k = lin(h), kw = k.clone().lerp(wear, .38), metal = e < .5 && (c === 'T' || c === 'T2' || c === 'HU' || c === 'DK' || c === 'YL' || c === 'PL');
    for (let i = 0; i < a.length; i += 3) { const w = metal && g0.edge && g0.edge[i / 3], q = w ? kw : k; pos.push(a[i], a[i + 1], a[i + 2]); nor.push(n[i], n[i + 1], n[i + 2]); col.push(q.r, q.g, q.b); mt.push(w ? Math.min(1, m + .3) : m, w ? r * .8 : r, e, 1); }
  }
  if (bake) occlude(pos, nor, mt);
  const g = new THREE.BufferGeometry(), A = (n, v, s = 3) => g.setAttribute(n, new THREE.Float32BufferAttribute(v, s)); A('position', pos); A('normal', nor); A('color', col); A('aMat', mt, 4); g.computeBoundingSphere(); return g;
}
// Oclusão de ambiente calculada ao montar o modelo: marca os voxels ocupados e conta raios bloqueados por vértice
const DIRS = Array.from({ length: 18 }, (_, i) => { const y = 1 - (i + .5) / 9, r = Math.sqrt(1 - y * y), a = i * 2.4; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
function occlude(pos, nor, mt) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < pos.length; i++) { lo[i % 3] = Math.min(lo[i % 3], pos[i]); hi[i % 3] = Math.max(hi[i % 3], pos[i]); }
  const c = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 34, occ = new Set(), K = (x, y, z) => ((x - lo[0]) / c | 0) + ((y - lo[1]) / c | 0) * 64 + ((z - lo[2]) / c | 0) * 4096;
  for (let i = 0; i < pos.length; i += 9) { const p = pos, l = Math.max(Math.hypot(p[i] - p[i + 3], p[i + 1] - p[i + 4], p[i + 2] - p[i + 5]), Math.hypot(p[i] - p[i + 6], p[i + 1] - p[i + 7], p[i + 2] - p[i + 8])), n = Math.min(24, Math.ceil(l / c) + 1); for (let a = 0; a <= n; a++) for (let b = 0; b <= n - a; b++) { const u = a / n, v = b / n, w = 1 - u - v; occ.add(K(p[i] * w + p[i + 3] * u + p[i + 6] * v, p[i + 1] * w + p[i + 4] * u + p[i + 7] * v, p[i + 2] * w + p[i + 5] * u + p[i + 8] * v)); } }
  const memo = new Map(); for (let i = 0, q = 3; i < pos.length; i += 3, q += 4) { const k = [pos[i], pos[i + 1], pos[i + 2], nor[i], nor[i + 1], nor[i + 2]].map(v => v * 50 | 0).join(); let o = memo.get(k);
    if (o === undefined) { let hit = 0, n = 0; for (const d of DIRS) { const dt = d[0] * nor[i] + d[1] * nor[i + 1] + d[2] * nor[i + 2]; if (dt < .15) continue; n += dt; for (let s = 2; s < 8; s += 1.2) { const x = pos[i] + (nor[i] * 1.2 + d[0] * s) * c, y = pos[i + 1] + (nor[i + 1] * 1.2 + d[1] * s) * c, z = pos[i + 2] + (nor[i + 2] * 1.2 + d[2] * s) * c; if (x < lo[0] || y < lo[1] || z < lo[2] || x > hi[0] || y > hi[1] || z > hi[2]) break; if (occ.has(K(x, y, z))) { hit += dt * (1 - s / 11); break; } } } o = clamp(1 - hit / (n || 1) * 1.25, .12, 1); memo.set(k, o); } mt[q] = o; }
}
const mx = l => l.flatMap(p => [p, [p[0], p[1], -(p[2] || 0), p[3], p[4], p[5] || 0, -(p[6] || 0), -(p[7] || 0), p[8] || 1]]); // espelha no eixo x
const ringOf = (n, f) => Array.from({ length: n }, (_, i) => f(i / n * 2 * PI, i)).flat();
const X = PI / 2;

// ── Colônia: cascos facetados, hastes magnéticas, painéis claros ──
const COL = {
  coletor: [[P.b(1.35, .5, 1.9, .1, .85, .9), 'T', 0, .95, 0], [P.b(.95, .62, .8, .14, .7, .7), 'HU', 0, 1.45, .25], [P.b(.7, .26, .12, .03), 'GL', 0, 1.5, -.12, -.2], [P.b(.9, .08, .1, .02), 'WL', 0, 1.12, -.97],
    ...mx([-.68, 0, .68].flatMap(z => [[P.c(.36, .36, .28, 14), 'RB', .82, .4, z, 0, 0, X], [P.c(.18, .18, .32, 8), 'MT', .82, .4, z, 0, 0, X]])), ...mx([[P.b(.14, .1, 1.1, .02), 'MT', .45, .85, -1.25, .1], [P.b(.2, .3, .5, .04), 'DK', .6, 1.2, .75]]), [P.c(.36, .36, .8, 12), 'CU', 0, .75, -1.75, 0, 0, X], ...ringOf(8, a => [[P.k(.09, .2, 4), 'MT', -.3 + (a % .9), .75 + Math.sin(a) * .4, -1.75 + Math.cos(a) * .4, X - a]]), [P.c(.03, .03, .8, 5), 'MT', -.4, 2, .5], [P.s(.06, 1), 'RD', -.4, 2.42, .5]],
  soldado: [[P.b(.36, .2, .25, .07, 1.1), 'FB', 0, .95, 0], [P.b(.4, .08, .28, .03), 'GV', 0, 1.03, 0], ...mx([[P.b(.09, .13, .12, .03), 'FB', .2, .98, -.06], [P.b(.08, .16, .1, .03), 'GV', .22, .95, .08]]), [P.l([[.001, -.2], [.15, -.2], [.185, -.05], [.21, .12], [.19, .25], [.1, .31], [.001, .31]], 16), 'FB', 0, 1.27, 0],
    [P.b(.4, .36, .13, .05, .86), 'T', 0, 1.33, -.14, .06], [P.b(.17, .13, .04, .02), 'HU', .09, 1.4, -.215, .06], [P.b(.17, .13, .04, .02), 'T2', -.09, 1.4, -.215, .06], ...[-.12, 0, .12].map(x => [P.b(.1, .13, .06, .02), 'GV', x, 1.19, -.21]), [P.b(.36, .4, .16, .05, .85), 'T2', 0, 1.33, .17], [P.p(.065, .065, .3), 'MT', -.09, 1.35, .28], [P.p(.065, .065, .3), 'MT', .09, 1.35, .28], [P.b(.05, .012, .01, .004), 'TG', 0, 1.49, .255], [P.b(.28, .07, .06, .02), 'DK', 0, 1.16, .26],
    [P.c(.07, .085, .1, 12), 'GV', 0, 1.6, .01], [P.s(.135, 3), 'T', 0, 1.755, .015, 0, 0, 0, 1.08], [P.b(.21, .1, .12, .04, .9, .8), 'DK', 0, 1.69, -.08], [P.b(.2, .062, .06, .025), 'GL', 0, 1.755, -.125], [P.b(.06, .03, .05, .01), 'PL', .1, 1.82, -.08], [P.c(.022, .022, .05, 10), 'TG', .1, 1.82, -.12, Math.PI / 2], ...mx([[P.c(.045, .045, .04, 12), 'DK', .14, 1.74, .02, 0, 0, Math.PI / 2]]), [P.b(.02, .1, .02, .005), 'PL', -.15, 1.87, .04],
    [P.s(.105, 2), 'T', .27, 1.46, 0], [P.b(.15, .1, .2, .04, .8), 'T', .285, 1.5, 0, 0, 0, -.3], [P.s(.1, 2), 'T', -.27, 1.46, 0], [P.b(.14, .09, .18, .04, .8), 'HU', -.285, 1.5, 0, 0, 0, .3],
    [P.p(.058, .062, .2), 'FB', .31, 1.33, -.01, -.2], [P.p(.048, .055, .2), 'FB', .25, 1.2, -.14, 1.35, 0, .35], [P.b(.1, .08, .16, .03), 'T2', .27, 1.21, -.1, .1], [P.p(.04, .04, .05), 'GV', .17, 1.2, -.27, 1.4], [P.p(.058, .062, .2), 'FB', -.3, 1.32, -.08, .55], [P.p(.048, .055, .24), 'FB', -.16, 1.22, -.28, 1.4, 0, -.75], [P.p(.04, .04, .05), 'GV', .04, 1.235, -.44, 1.4],
    [P.b(.05, .085, .42, .015), 'PL', .14, 1.25, -.36], [P.b(.055, .06, .24, .015), 'DK', .14, 1.26, -.64], [P.c(.013, .013, .3, 8), 'MT', .14, 1.27, -.82, Math.PI / 2], [P.c(.02, .02, .07, 8), 'PL', .14, 1.27, -.97, Math.PI / 2], [P.b(.035, .16, .07, .01), 'PL', .14, 1.14, -.42, .15], [P.b(.04, .09, .16, .02), 'PL', .14, 1.23, -.1], [P.b(.035, .045, .12, .01), 'PL', .14, 1.325, -.4]],
  perna: [[P.p(.085, .1, .26), 'FB', 0, -.2, 0], [P.b(.15, .16, .08, .03), 'T', 0, -.24, -.07], [P.p(.06, .075, .28), 'FB', 0, -.56, .02], [P.b(.12, .1, .06, .03), 'DK', 0, -.4, -.07], [P.b(.11, .2, .06, .03, 1.1), 'T2', 0, -.6, -.05], [P.b(.13, .13, .3, .045, .85, .7), 'GV', 0, -.82, -.05]],
  cria: [[P.b(.42, .3, .9, .1, .7, .85), 'T', 0, .82, 0], [P.b(.3, .16, .7, .05), 'DK', 0, .66, 0], [P.p(.07, .1, .25), 'DK', 0, .92, -.55, -1], [P.b(.26, .2, .42, .07, .7, .6), 'T2', 0, 1.02, -.78, .1], [P.b(.2, .03, .04, .01), 'RD', 0, 1.06, -.985], ...mx([[P.k(.035, .24, 6), 'MT', .08, .92, -1, -Math.PI / 2], [P.s(.11, 2), 'DK', .24, .8, -.34], [P.s(.12, 2), 'DK', .24, .8, .34], [P.b(.06, .2, .4, .03), 'HU', .2, .9, 0]]), [P.b(.06, .05, .5, .02), 'MT', 0, 1, .1], [P.p(.02, .035, .45), 'PL', 0, 1.02, .62, -.9]],
  cria_perna: [[P.p(.04, .065, .26), 'DK', 0, -.16, .05, -.35], [P.p(.03, .04, .34), 'MT', 0, -.46, .02, .35], [P.b(.07, .05, .14, .02), 'RB', 0, -.74, -.08]],
  alvo: [[P.c(.4, .5, .14, 14), 'DK', 0, .07, 0], [P.c(.05, .05, 1.2, 10), 'MT', 0, .7, 0], [P.c(.5, .5, .08, 24), 'HU', 0, 1.6, 0, Math.PI / 2], [P.c(.32, .32, .1, 24), 'BR', 0, 1.6, 0, Math.PI / 2], [P.c(.14, .14, .12, 20), 'WL', 0, 1.6, 0, Math.PI / 2]],
  tanque: [[P.b(2.1, .7, 3.9, .16, .82, .88), 'T', 0, 1.1, 0], [P.b(1.9, .34, 1.1, .08, .8, .5), 'HU', 0, 1.25, -1.65, .28], [P.b(1.5, .24, 1.2, .05), 'DK', 0, 1.5, 1.2], ...[0, 1, 2, 3].map(i => [P.b(1.2, .06, .08, .01), i % 2 ? 'TG' : 'MT', 0, 1.64, .85 + i * .24]),
    ...mx([-1.25, 1.25].flatMap(z => [[P.b(.72, .78, 1.75, .2, .95, .72), 'RB', 1.3, .46, z], ...[-.6, -.2, .2, .6].map(q => [P.b(.78, .07, .16, .01), 'MT', 1.3, .86 - Math.abs(q) * .18, z + q]), [P.b(.18, .5, 1.5, .05, 1, .7), 'HU', 1.72, .72, z], [P.c(.22, .22, .1, 10), 'MT', 1.72, .38, z - .4, 0, 0, X], [P.c(.22, .22, .1, 10), 'MT', 1.72, .38, z + .4, 0, 0, X]])), ...mx([[P.b(.2, .14, .12, .02), 'WL', .7, 1.18, -2.1], [P.b(.22, .12, .06, .02), 'RD', .75, 1.1, 1.97], [P.b(.4, .3, .7, .05), 'DK', .95, 1.55, .1]])],
  tanque2: [[P.c(.95, 1.05, .16, 20), 'DK', 0, 1.56, 0], [P.b(1.6, .56, 2, .16, .7, .72), 'T', 0, 1.92, .1], [P.b(1.2, .4, .8, .1, .8, .7), 'HU', 0, 1.9, -.95], [P.b(.7, .14, .9, .04), 'DK', 0, 2.24, .35], ...mx([[P.b(.11, .26, 3, .03), 'MT', .15, 1.95, -2.6], [P.b(.3, .34, .5, .06), 'T2', .98, 1.92, .25]]), [P.b(.07, .1, 2.8, .02), 'TG', 0, 1.95, -2.5], ...[-1.7, -2.6, -3.5].map(z => [P.b(.52, .42, .22, .05), 'DK', 0, 1.95, z]), [P.c(.2, .24, .2, 12), 'GL', -.38, 2.3, -.1], [P.c(.02, .03, 1.5, 5), 'MT', .6, 2.8, .8], [P.s(.05, 1), 'RD', .6, 3.55, .8]],
  // Moto blindada com piloto; as rodas giram à parte (moto_roda)
  moto: [[P.b(.34, .3, 1.45, .08, .8, .9), 'T', 0, .7, 0], [P.b(.3, .3, .55, .06), 'DK', 0, .52, -.05], ...mx([[P.c(.06, .06, .26, 10), 'MT', .17, .55, -.12, 0, 0, X], [P.c(.05, .065, .75, 10), 'MT', .19, .62, .6, X], [P.c(.055, .055, .04, 10), 'RD', .19, .62, .98, X]]),
    [P.b(.5, .3, .72, .1, .72, .78), 'HU', 0, .97, -.42, -.12], [P.b(.44, .2, .05, .02), 'GL', 0, 1.2, -.78, -.55], [P.b(.22, .09, .06, .02), 'WL', 0, .95, -.83], ...mx([[P.b(.05, .62, .06, .015), 'MT', .19, .66, -.9, .32], [P.b(.05, .07, .72, .015), 'DK', .17, .46, .5, -.08], [P.b(.012, .05, .62, .004), 'TG', .2, .8, -.15]]),
    [P.b(.28, .1, .58, .04), 'RB', 0, .95, .22], [P.b(.32, .07, .62, .03), 'T2', 0, .92, .74, -.25], [P.b(.18, .06, .04, .01), 'RD', 0, .98, 1.04], ...mx([[P.b(.08, .09, .46, .02), 'PL', .31, .8, -.62], [P.c(.024, .024, .42, 8), 'MT', .31, .81, -1.05, X], [P.c(.032, .032, .04, 8), 'TG', .31, .81, -1.27, X]]),
    [P.b(.34, .4, .24, .06, .86), 'T', 0, 1.3, .1, -.45], [P.b(.3, .3, .14, .04), 'T2', 0, 1.33, .25, -.45], [P.c(.06, .07, .08, 10), 'GV', 0, 1.53, -.04], [P.s(.135, 3), 'T', 0, 1.64, -.1, 0, 0, 0, 1.05], [P.b(.2, .07, .07, .025), 'GL', 0, 1.64, -.23],
    ...mx([[P.p(.05, .055, .42), 'FB', .22, 1.3, -.22, 1.05, 0, -.12], [P.p(.042, .045, .14), 'GV', .27, 1.13, -.58, .9], [P.p(.075, .08, .42), 'FB', .16, 1, -.05, 1.25], [P.p(.06, .065, .4), 'FB', .19, .77, -.24, -.25], [P.b(.11, .1, .22, .04), 'GV', .2, .58, -.3]])],
  moto_roda: [[P.t(.33, .1, 22), 'RB', 0, 0, 0, 0, X], [P.c(.25, .25, .12, 18), 'MT', 0, 0, 0, 0, 0, X], [P.c(.09, .09, .16, 10), 'TG', 0, 0, 0, 0, 0, X], ...ringOf(5, a => [[P.b(.03, .4, .05, .01), 'DK', 0, 0, 0, a]])],
  caca: [[P.b(.8, .46, 3.2, .16, .6, .8), 'T', 0, 0, .1], [P.k(.36, 1.5, 8), 'HU', 0, -.02, -2.2, -X], [P.s(.34, 2), 'GL', 0, .24, -.75, 0, 0, 0, 1], [P.b(.2, .1, 1.1, .03), 'DK', 0, .32, .3], ...mx([[P.w(1.7, .7, 2, -.75), 'T', .35, .06, .55], [P.w(.5, .3, 1.5, -.5, .05), 'HU', .5, .12, .2], [P.b(.09, .07, .62, .02), 'TG', 2.36, 0, -.18], [P.b(.5, .46, 1.7, .12, .85, .9), 'HU', .62, -.02, 1.15], [P.c(.2, .24, .3, 14), 'DK', .62, 0, 2.1, X], [P.c(.17, .17, .06, 14), 'TG', .62, 0, 2.24, X], [P.w(.8, .4, .8, .45, .06), 'T2', .7, .2, 1.5, 0, 0, 1.1], [P.c(.07, .07, 1.5, 8), 'MT', 1.25, -.16, -.2, X], [P.b(.2, .2, .5, .04), 'DK', 1.25, -.12, .4]])],
  central: [[P.c(5, 5.5, .7, 8), 'DK', 0, .35, 0], [P.c(4, 4.7, 1.9, 8), 'HU', 0, 1.6, 0], [P.c(4.15, 4.15, .4, 8), 'T', 0, 2.7, 0], [P.c(2.5, 3.5, 1.5, 8), 'HU', 0, 3.6, 0], [P.c(2.6, 2.6, .3, 8), 'DK', 0, 4.45, 0], [P.c(1.5, 2.1, 1.5, 8), 'T', 0, 5.3, 0], [P.c(1.75, 1.75, .35, 16), 'GL', 0, 5.9, 0], [P.c(1.3, 1.7, .3, 8), 'HU', 0, 6.2, 0],
    ...ringOf(8, (a, i) => { a += PI / 8; const s = Math.sin(a), c = Math.cos(a); return [[P.b(1.1, .24, .1, .02), i % 3 ? 'WL' : 'TG', s * 4.18, 1.9, c * 4.18, -.22, a], [P.b(.5, 2.4, .9, .12, .7, .5), 'T2', Math.sin(a + PI / 8) * 4.75, 1.5, Math.cos(a + PI / 8) * 4.75, 0, a + PI / 8], [P.b(.7, .16, .1, .02), 'WL', s * 2.98, 3.7, c * 2.98, -.6, a]]; }), ...[0, 1, 2].flatMap(i => { const a = i * 2.1 + .5; return [[P.c(.42, .42, 2.1, 14), 'MT', Math.sin(a) * 3.1, 3.9, Math.cos(a) * 3.1], [P.s(.42, 2), 'HU', Math.sin(a) * 3.1, 4.95, Math.cos(a) * 3.1], [P.t(.44, .04), 'YL', Math.sin(a) * 3.1, 3.7, Math.cos(a) * 3.1, X]]; }), [P.b(2.6, 1.7, .7, .1), 'DK', 0, 1.2, -4.5], [P.b(2, 1.3, .1, .02), 'WL', 0, 1.1, -4.86], ...mx([[P.b(.3, 2, 1.1, .06), 'YL', 1.5, 1.2, -4.7]])],
  central_gira: [[P.c(.1, .14, 1.4, 8), 'MT', 0, 7, 0], [P.s(.9, 2), 'HU', 0, 7.9, .3, 1.1, 0, 0, .35], [P.c(.04, .04, .9, 6), 'MT', 0, 8.1, -.3, 1.1], [P.s(.1, 1), 'RD', 0, 8.35, -.7], [P.b(2.6, .08, .12, .02), 'MT', 0, 7.1, 0]],
  quartel: [[P.b(7, .4, 6.4, .1), 'DK', 0, .2, 0], [P.b(5.4, 2.2, 4.6, .3, .86, .82), 'HU', 0, 1.5, .2], [P.b(4.2, .5, 3.4, .15, .85, .8), 'T', 0, 2.85, .2], [P.b(1.3, .6, 1.6, .1), 'DK', 1, 3.3, .6], [P.c(.3, .3, .5, 12), 'MT', 1, 3.75, .6], ...mx([[P.b(1.1, 2.5, 1.2, .16, .8, .8), 'T', 2.5, 1.5, -1.7], [P.b(.5, .16, .08, .02), 'TG', 2.5, 2.1, -2.28], [P.b(.12, .4, 2.4, .03), 'WL', 2.66, 1.7, .8, 0, 0, .16], [P.b(.5, .4, 2.6, .1), 'T2', 2.5, .6, 1]]), [P.b(2.2, 1.6, .5, .06), 'DK', 0, 1.1, -2.1], [P.b(1.7, 1.2, .1, .02), 'WL', 0, 1, -2.38], [P.b(2, .1, 1.3, .03), 'MT', 0, .42, -2.9, .14], [P.c(.05, .07, 3, 6), 'MT', -1.5, 4.4, 1.2], [P.b(.5, .05, .05, .01), 'MT', -1.5, 5.2, 1.2], [P.s(.08, 1), 'RD', -1.5, 5.95, 1.2]],
  fabrica: [[P.b(8, .4, 7.6, .1), 'DK', 0, .2, 0], [P.b(6, 2.8, 4.8, .3, .9, .88), 'HU', 0, 1.8, .6], ...[-1.9, 0, 1.9].map(x => [P.b(1.6, .9, 4.4, .12, .4, .95), 'T', x, 3.6, .6]), ...[-1.9, 0, 1.9].map(x => [P.b(.5, .06, 3.4, .02), 'WL', x, 4.06, .6]), [P.b(3.4, 2.2, .5, .06), 'DK', 0, 1.5, -1.9], ...[0, 1, 2, 3].map(i => [P.b(3, .1, .08, .01), i % 2 ? 'WL' : 'YL', 0, .8 + i * .5, -2.18]), ...mx([[P.b(.5, 4.6, .6, .08, .7, .8), 'YL', 2.6, 2.5, -2.6], [P.c(.5, .62, 4.4, 16), 'MT', 2.3, 4, 2.6], [P.t(.54, .07), 'DK', 2.3, 5.2, 2.6, X], [P.c(.4, .4, .1, 16), 'WL', 2.3, 6.2, 2.6], [P.b(.5, .5, 4, .1), 'T2', 3.1, .7, .6]]), [P.b(5.8, .5, .7, .08), 'YL', 0, 4.8, -2.6], [P.b(.7, .5, .9, .06), 'DK', .8, 4.45, -2.6], [P.c(.04, .04, 1.6, 6), 'MT', .8, 3.5, -2.6], [P.t(.18, .05, 12), 'MT', .8, 2.6, -2.6]],
  hangar: [[P.c(4.3, 4.5, .4, 10), 'DK', 0, .2, 0], [P.c(2.6, 2.6, .12, 24), 'MT', 0, .5, -1], [P.t(2.3, .07, 36), 'TG', 0, .58, -1, X], [P.b(.3, .04, 2, .01), 'YL', -.5, .58, -1], [P.b(.3, .04, 2, .01), 'YL', .5, .58, -1], [P.b(5, 2.6, 2.4, .3, .86, .7), 'HU', 0, 1.6, 2.4], [P.b(3.6, 1.4, .3, .05), 'DK', 0, 1.2, 1.2], [P.b(3.2, 1, .08, .02), 'WL', 0, 1.15, 1.02], [P.b(4.4, .4, 1.7, .1, .9, .8), 'T', 0, 3, 2.5], ...mx([[P.b(.6, 3.6, 1.4, .12, .6, .5), 'T', 2.9, 1.9, .4, .25, 0, .25], [P.b(.1, 1.6, .1, .02), 'TG', 3.1, 2.3, -.26, .25, 0, .25]]), [P.b(1, 2.6, 1, .1, .8, .8), 'HU', 1.4, 4.2, 2.6], [P.c(1, .75, .7, 10), 'GL', 1.4, 5.8, 2.6], [P.c(1.05, 1.05, .16, 10), 'T', 1.4, 6.2, 2.6], [P.c(.03, .03, 1.4, 5), 'MT', 1.4, 6.9, 2.6]],
  torre: [[P.c(1.6, 2, .5, 8), 'DK', 0, .25, 0], [P.c(.75, 1.3, 2.6, 8), 'HU', 0, 1.7, 0], [P.c(.85, .85, .3, 8), 'T', 0, 3.1, 0], ...ringOf(4, a => [[P.b(.4, 1.8, .7, .08, .7, .3), 'T', Math.sin(a) * 1.3, 1, Math.cos(a) * 1.3, 0, a], [P.b(.1, .9, .06, .01), 'TG', Math.sin(a + .785) * 1.08, 1.7, Math.cos(a + .785) * 1.08, -.2, a + .785]])],
  torre2: [[P.b(1.3, .9, 1.5, .18, .8, .7), 'T', 0, 3.9, .1], [P.s(.18, 2), 'RD', 0, 4.1, -.72], ...mx([[P.b(.3, .44, 2, .06), 'DK', .62, 3.95, -.8], [P.c(.1, .1, 1.1, 10), 'MT', .62, 3.95, -2, X], [P.b(.06, .12, 1.4, .01), 'TG', .8, 3.95, -.9]])]
};
// ── Basalto: lajes rachadas que flutuam ao redor de brasas ──
const BAS = {
  cria: [[P.s(.13, 2), 'LV', 0, .78, .05], [P.r(.5, .34, .8), 'BS', 0, .95, .12], [P.r(.36, .26, .5), 'BD', 0, .66, .1], [P.r(.38, .32, .5), 'BS', 0, .98, -.5, .25], [P.r(.26, .12, .4), 'BD', 0, .78, -.66, -.25], ...mx([[P.s(.035, 1), 'LH', .1, 1.02, -.73], [P.k(.04, .2, 5), 'BR', .1, .86, -.84, -2.4], [P.k(.07, .42, 5), 'BR', .16, 1.22, .1, .7, 0, -.35], [P.k(.06, .34, 5), 'BD', .14, 1.14, .42, .9, 0, -.3], [P.r(.2, .3, .26), 'BD', .27, .82, -.3], [P.r(.22, .34, .3), 'BD', .27, .82, .42]]), [P.k(.08, .8, 5), 'BS', 0, .95, .85, 1.35]],
  cria_perna: [[P.r(.15, .36, .18), 'BS', 0, -.14, .04, -.4], [P.r(.1, .42, .12), 'BD', 0, -.46, .03, .35], [P.k(.07, .26, 5), 'BR', 0, -.7, -.08, -2.2]],
  bruto: [[P.r(2.3, 1.9, 1.8, .22), 'BS', 0, 2.5, 0, .15], [P.r(1.6, 1.1, 1.3), 'BD', 0, 1.55, .05], [P.r(.9, .8, .9), 'BS', 0, 3.15, -.95], [P.r(.7, .3, .6), 'BD', 0, 2.72, -1.15], [P.b(.5, .07, .06, .02), 'LH', 0, 3.2, -1.4], [P.s(.55, 2), 'LH', 0, 2.55, .85], [P.t(.62, .14, 9), 'BR', 0, 2.55, .95], ...mx([[P.r(1.1, 1.1, 1.2), 'BD', 1.35, 3, -.05], [P.r(.6, 1.5, .7), 'BS', 1.65, 2, -.3, -.2], [P.r(.95, 1.4, 1), 'BR', 1.7, 1, -.75, -.3], [P.k(.24, 1.2, 6), 'BR', .75, 3.9, .1, .3, 0, -.4], [P.k(.16, .8, 6), 'BD', 1.4, 3.8, .1, .2, 0, -.6], [P.b(.07, .9, .06, .02), 'LV', 1.92, 2.1, -.5, -.2]])],
  bruto_perna: [[P.r(.8, 1.1, .9), 'BD', 0, -.4, 0], [P.r(.75, .8, 1.1), 'BS', 0, -1.05, -.1]],
  alvo: [[P.r(1, .3, 1), 'BD', 0, .1, 0], [P.r(.3, 1.3, .3), 'BS', 0, .8, 0], [P.c(.5, .5, .1, 7), 'BD', 0, 1.6, 0, Math.PI / 2], [P.c(.3, .3, .14, 20), 'LV', 0, 1.6, 0, Math.PI / 2]],
  coletor: [[P.s(.42, 2), 'LV', 0, .95, 0], [P.r(1.5, .5, 1.9), 'BS', 0, 1.35, .1], [P.r(1.2, .35, 1.4), 'BD', 0, .5, .1], ...mx([[P.r(.35, .8, 1.3), 'BS', .78, .9, 0, 0, 0, .2], [P.k(.16, 1.2, 5), 'BD', .45, .8, -1.5, -X - .2]]), [P.k(.14, .6, 5), 'LH', 0, .85, -1.5, -X], [P.r(.5, .6, .5), 'BR', 0, 1.8, .4]],
  soldado: [[P.s(.2, 2), 'LH', 0, 1.2, 0], [P.r(.75, .5, .42), 'BS', 0, 1.5, .08], [P.r(.5, .55, .3), 'BD', 0, 1.15, .2], [P.r(.34, .4, .36), 'BS', 0, 1.92, -.02], [P.b(.26, .05, .04, .01), 'LH', 0, 1.9, -.19], [P.k(.1, .5, 4), 'BR', 0, 2.25, .08, .3], ...mx([[P.r(.32, .5, .36), 'BR', .52, 1.58, 0, 0, 0, -.3], [P.r(.2, .62, .22), 'BD', .34, .62, .02, 0, 0, .08], [P.k(.12, .5, 5), 'BS', .32, .22, 0, PI], [P.r(.18, .5, .2), 'BS', .5, 1.15, -.15, .6]]), [P.r(.16, .2, 1.1), 'BD', .34, 1.15, -.7], [P.k(.07, .7, 5), 'LV', .34, 1.17, -1.35, -X]],
  tanque: [[P.s(.85, 2), 'LV', 0, 1, 0], [P.r(2.9, .7, 4), 'BS', 0, 1.45, 0], [P.r(1.9, .4, 3), 'BD', 0, .55, 0], ...mx([[P.r(.7, 1, 1.7), 'BD', 1.45, .75, -1.25, 0, 0, -.15], [P.r(.7, 1, 1.7), 'BD', 1.45, .75, 1.25, 0, 0, -.15], [P.r(.5, .4, 1.3), 'BR', 1.2, 1.75, .6, 0, .1, .3], [P.b(.06, .1, 1.1, .02), 'LH', 1.3, 1.22, 0]]), [P.r(1.6, .7, .6), 'BR', 0, 1.2, -2, .4]],
  tanque2: [[P.s(.5, 2), 'LV', 0, 1.95, 0], [P.r(1.7, .55, 1.8), 'BS', 0, 2.3, .25], ...mx([[P.r(.34, .6, 2.6), 'BD', .32, 2.05, -1.9], [P.k(.2, .9, 5), 'BR', .75, 2.6, .7, .7, 0, -.3]]), [P.c(.09, .16, 2.9, 8), 'LH', 0, 2.05, -1.9, X]],
  // Rastro: monociclo, um anel de lajes em torno de um aro de lava, com o piloto de pedra no meio
  moto: [[P.s(.24, 2), 'LV', 0, .95, 0], [P.r(.46, .4, .7), 'BS', 0, .92, .05], [P.r(.36, .22, .5), 'BD', 0, .66, .08], [P.r(.34, .4, .3), 'BS', 0, 1.3, .08, -.3], [P.r(.24, .24, .26), 'BD', 0, 1.55, -.05], [P.b(.18, .04, .04, .01), 'LH', 0, 1.55, -.19],
    ...mx([[P.r(.18, .4, .2), 'BR', .3, 1.2, -.2, .9], [P.r(.16, .16, .7), 'BD', .42, .95, -.55], [P.k(.06, .5, 5), 'LV', .42, .96, -1.05, -X], [P.k(.05, .3, 5), 'BR', .3, 1.45, .1, .4, 0, -.4]])],
  moto_roda: [[P.t(.86, .07, 30), 'LV', 0, 0, 0, 0, X], ...ringOf(10, (a, i) => [[P.r(.42, .3, .26), i % 2 ? 'BS' : 'BD', 0, Math.sin(a) * .86, Math.cos(a) * .86, X - a]])],
  caca: [[P.s(.38, 2), 'LV', 0, 0, .5], [P.r(.8, .5, 2.6), 'BS', 0, .22, -.3], [P.k(.3, 1.5, 5), 'BD', 0, .12, -2.1, -X], ...mx([[P.w(1.5, .2, 2.3, .95, .16), 'BD', .45, .18, -.2, 0, 0, -.18], [P.r(.4, .3, 1.5), 'BR', .7, .26, .5, 0, -.35], [P.k(.12, 1.2, 4), 'BS', 2.4, -.25, .55, -X], [P.b(.05, .05, 1.2, .01), 'LH', 1.3, .03, .45, 0, -.45], [P.c(.1, .16, .2, 8), 'LH', .42, .05, 1.35, X]])],
  central: [[P.r(11, 1.4, 11, .12), 'BD', 0, .3, 0], [P.c(2.4, 2.9, .6, 12), 'LV', 0, 1, 0], [P.t(2.7, .4, 16), 'BS', 0, 1.15, 0, X], ...ringOf(7, (a, i) => [[P.r(1.9, 5 + (i % 3) * 1.1, 1.3), i % 2 ? 'BS' : 'BD', Math.sin(a) * 4, 2.7, Math.cos(a) * 4, -.32, a + PI], [P.b(.12, 2, .1, .03), 'LH', Math.sin(a) * 3.42, 2.4, Math.cos(a) * 3.42, .32, a], [P.r(1, 1.4, .8), 'BR', Math.sin(a + .45) * 4.9, .9, Math.cos(a + .45) * 4.9, .2, a]])],
  central_gira: [[P.r(1.8, 3.4, 1.6), 'BS', 0, 6.1, 0], [P.s(.6, 2), 'LH', 0, 4, 0], ...ringOf(4, a => [[P.r(.5, 1.2, .4), 'BR', Math.sin(a) * 1.8, 5.2, Math.cos(a) * 1.8, .3, a]])],
  quartel: [[P.r(7, .9, 6.4, .1), 'BD', 0, .2, 0], ...mx([[P.r(1.7, 4.4, 3.4), 'BS', 2.1, 2, .2, 0, 0, .28], [P.r(1, 2.4, 1.4), 'BR', 3, 1.1, -1.3, -.2, 0, .2], [P.b(.1, 1.8, .1, .03), 'LH', 1.38, 1.7, -1.3, 0, 0, .28]]), [P.r(3.6, 1.1, 3.4), 'BD', 0, 4, .3], [P.c(1.1, 1.3, .3, 12), 'LV', 0, .75, -.2], [P.k(.4, 1.8, 5), 'BR', 0, 5.2, .5, .2]],
  fabrica: [[P.r(8.2, 1.5, 7.8, .1), 'BD', 0, .5, 0], [P.r(6, 1.6, 5.6, .14), 'BS', 0, 1.9, .3], [P.r(4, 1.5, 3.8, .16), 'BD', 0, 3.2, .4], [P.c(1.1, 1.4, .5, 12), 'LV', 0, 4.05, .4], [P.b(1, .12, 2.6, .04), 'LV', 0, 2.3, -2.3, .65], [P.b(1.2, .12, 1.4, .04), 'LV', 0, 1.25, -3.6, .15], ...mx([[P.r(1.1, 4.6, 1.2), 'BS', 2.9, 3, 2, 0, 0, -.2], [P.r(1, 3.2, 1), 'BR', 2.9, 2, -1.8, .2, 0, -.2], [P.b(.12, 1.6, .1, .03), 'LH', 2.3, 2.8, -2.1, .2, 0, -.2]])],
  hangar: [[P.r(8.2, .9, 8.2, .1), 'BD', 0, .2, 0], [P.t(2.2, .16, 30), 'LV', 0, .68, -.5, X], ...[-2, -1, 0, 1, 2].flatMap(i => { const a = i * .5; return [[P.r(1.5, 5.2 - Math.abs(i) * .8, 1), i % 2 ? 'BR' : 'BS', Math.sin(a) * 3.3, 2.4, Math.cos(a) * 3.3 - .3, -.42, a], [P.b(.1, 1.6, .08, .02), 'LH', Math.sin(a) * 2.7, 2, Math.cos(a) * 2.7 - .3, -.42, a]]; }), ...mx([[P.r(.9, 1.8, 1), 'BD', 2.9, 1, -2.2, .2]])],
  torre: [[P.r(3.6, 1, 3.6, .15), 'BD', 0, .3, 0], ...ringOf(3, a => [[P.r(.8, 2.8, .7), 'BS', Math.sin(a) * 1.1, 1.5, Math.cos(a) * 1.1, -.25, a]]), [P.s(.45, 2), 'LV', 0, 1.6, 0]],
  torre2: [[P.r(.9, 2.6, .9), 'BS', 0, 4.1, .15], [P.b(.14, 1.2, .1, .03), 'LH', 0, 4.2, -.36], [P.s(.24, 2), 'LH', 0, 4.6, -.75], ...mx([[P.r(.4, 1.2, .6), 'BR', .75, 4, -.1, 0, 0, .25]])]
};
const GEO = {}; for (const [t, set] of [[0, COL], [1, BAS]]) for (const k in set) (GEO[k] = GEO[k] || [])[t] = merge(set[k]); for (const k in GEO) for (const t of [0, 1]) GEO[k][t] = GEO[k][t] || GEO[k][1 - t];

// ── Visão em primeira pessoa ──
// Coordenadas locais da arma: x 0 no cano, depois deslocada para a direita. Cada arma tem altura de mira própria.
const at = (l, x, y, z) => l.map(p => [p[0], p[1], (p[2] || 0) + x, (p[3] || 0) + y, (p[4] || 0) + z, ...p.slice(5)]);
const cyl = (r, h, c, y, z, n = 18) => [P.c(r, r, h, n), c, 0, y, z, X];
const finger = (x, y, z, rx, rz) => [P.p(.0105, .012, .032, 10), 'GV', x, y, z, rx, 0, rz];
// membro: cápsula esticada entre dois pontos
const limb = (a, b, r0, r1, n = 14) => { const A = V(...a), B = V(...b), d = B.clone().sub(A), g = P.p(r0, r1, d.length(), n); g.applyMatrix4(new THREE.Matrix4().compose(A.add(B).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1))); return g; };
const braco = (m, e, placa) => { const L = t => m.map((v, i) => v + (e[i] - v) * t); return [[limb(L(.06), L(.3), .03, .036), 'GV'], [limb(L(.2), L(.34), .041, .043), 'DK'], [limb(L(.28), e, .04, .06), 'FB'], [limb(L(.4), L(.78), .05, .058), placa]]; };
const maoD = [[P.b(.048, .085, .06, .02), 'GV', .012, -.075, .075, .25], ...[0, 1, 2].map(i => finger(-.018, -.05 - i * .024, .052 + i * .006, .3, 1.35)), finger(-.024, -.02, .085, 1.2, .2), ...braco([.014, -.1, .1], [.17, -.36, .56], 'T2')];
const maoE = (z, y = -.05) => [[P.b(.062, .04, .085, .018), 'GV', -.012, y - .018, z], ...[-.03, -.01, .01, .03].map(q => finger(.03, y + .008, z + q, 0, -.2)), finger(-.042, y + .014, z - .02, .5, .3), ...braco([-.02, y - .03, z + .02], [-.27, y - .27, z + .5], 'T')];
const trilho = (z0, z1, y) => { const o = []; for (let z = z0; z < z1; z += .018) o.push([P.b(.021, .006, .009, .0015), 'PL', 0, y, z]); return o; };
const reflex = (y, z) => [[P.b(.03, .012, .06, .004), 'PL', 0, y, z], [P.b(.034, .004, .01, .001), 'PL', 0, y + .046, z - .012], ...mx([[P.b(.004, .042, .012, .001), 'PL', .017, y + .025, z - .012]]), [P.b(.012, .012, .03, .003), 'DK', 0, y + .012, z + .016]];
const ARM = [
  [ // fuzil
    [P.b(.044, .062, .25, .01), 'PL', 0, 0, -.05], [P.b(.046, .04, .2, .008), 'DK', 0, .035, -.05], [P.b(.047, .02, .07, .003), 'MT', .001, .03, -.03], [P.b(.044, .054, .27, .012, .9), 'T2', 0, .012, -.31], ...[0, 1, 2, 3].flatMap(i => mx([[P.b(.004, .012, .04, .001), 'PL', .0225, .012, -.22 - i * .058]])), ...trilho(-.43, .05, .06), cyl(.0105, .2, 'MT', .016, -.52), cyl(.016, .07, 'PL', .016, -.62), ...[-.6, -.62, -.64].map(z => [P.b(.034, .004, .006, .001), 'DK', 0, .016, z]), [P.b(.026, .13, .056, .006), 'PL', 0, -.085, -.075, .16], [P.b(.028, .04, .06, .004), 'DK', 0, -.15, -.086, .16], [P.b(.034, .1, .044, .014), 'PL', 0, -.075, .065, .35], [P.t(.022, .003, 12), 'PL', 0, -.04, .025, 0, X], [P.b(.032, .05, .16, .01), 'PL', 0, .005, .16], [P.b(.036, .1, .03, .01), 'RB', 0, -.005, .245], [P.b(.01, .008, .01, .002), 'TG', .024, .012, .02], ...reflex(.066, -.02)],
  [ // escopeta
    [P.b(.05, .075, .24, .014), 'DK', 0, 0, -.02], [P.b(.052, .03, .09, .004), 'MT', .001, .012, -.04], cyl(.0155, .48, 'MT', .022, -.36), cyl(.0135, .42, 'PL', -.014, -.33), [P.b(.04, .05, .03, .006), 'DK', 0, .004, -.55], [P.l([[.026, -.08], [.031, -.07], [.029, -.03], [.031, 0], [.029, .03], [.031, .07], [.026, .08]], 18), 'FB', 0, -.016, -.3, X], ...[0, 1, 2, 3].map(i => [P.p(.0095, .0095, .035, 10), 'BR', -.032, .02, .06 - i * .026]), [P.b(.034, .1, .044, .014), 'FB', 0, -.075, .075, .4], [P.b(.036, .07, .19, .018, 1, .9), 'FB', 0, -.02, .18, -.08], [P.b(.038, .1, .025, .01), 'RB', 0, -.035, .28, -.08], [P.s(.005, 1), 'TG', 0, .042, -.58], ...mx([[P.b(.004, .012, .014, .001), 'PL', .008, .044, .04]])],
  [ // agulha: fuzil de precisão com bobinas
    [P.b(.046, .07, .3, .012), 'HU', 0, 0, -.03], [P.b(.044, .045, .3, .012), 'DK', 0, -.004, -.33], cyl(.013, .5, 'MT', .014, -.68), ...[0, 1, 2, 3, 4].map(i => [P.c(.023, .023, .02, 18), i % 2 ? 'CU' : 'PL', 0, .014, -.5 - i * .075, X]), cyl(.022, .09, 'PL', .014, -.95), cyl(.021, .2, 'PL', .085, -.04, 22), cyl(.028, .05, 'PL', .085, -.16, 22), cyl(.0265, .035, 'PL', .085, .07, 22), [P.c(.024, .024, .004, 22), 'GL', 0, .085, -.186, X], [P.c(.023, .023, .004, 22), 'GL', 0, .085, .089, X], ...[-.1, .01].map(z => [P.b(.024, .04, .02, .004), 'MT', 0, .05, z]), [P.c(.01, .01, .02, 12), 'DK', 0, .113, -.03], [P.b(.028, .07, .07, .006), 'PL', 0, -.065, -.07], [P.b(.034, .1, .044, .014), 'PL', 0, -.08, .085, .4], [P.b(.034, .06, .18, .014), 'HU', 0, -.004, .2], [P.b(.03, .02, .11, .006), 'PL', 0, .036, .2], [P.b(.038, .11, .026, .01), 'RB', 0, -.012, .3], [P.b(.006, .006, .16, .002), 'TG', .0235, .016, -.05]],
  [ // morteiro de mão
    [P.b(.06, .07, .22, .014), 'T2', 0, 0, 0], cyl(.034, .34, 'DK', .012, -.29, 24), cyl(.039, .03, 'MT', .012, -.45, 24), [P.c(.029, .029, .004, 24), 'RB', 0, .012, -.467, X], [P.c(.058, .058, .1, 6), 'MT', 0, -.012, -.07, X], ...[0, 1, 2, 3, 4, 5].map(i => [P.c(.0165, .0165, .104, 12), i ? 'YL' : 'BR', Math.sin(i * 1.047) * .036, -.012 + Math.cos(i * 1.047) * .036, -.07, X]), [P.b(.05, .04, .16, .01), 'FB', 0, -.035, -.27], [P.b(.034, .1, .044, .014), 'PL', 0, -.08, .085, .35], [P.b(.034, .04, .14, .01), 'PL', 0, .005, .18], [P.b(.044, .11, .03, .01), 'RB', 0, -.01, .26], ...reflex(.042, .02), ...trilho(-.12, .08, .04)]
];
const VMC = {
  tanque: [...mx([[P.b(.09, .2, 3, .03), 'MT', .13, -.78, -2.6]]), [P.b(.05, .08, 2.8, .02), 'TG', 0, -.78, -2.5], ...[-1.7, -2.6, -3.6].map(z => [P.b(.44, .34, .2, .05), 'DK', 0, -.78, z]), [P.b(1.7, .3, 1, .1, .8, .6), 'T', 0, -1, -1.1], ...mx([[P.b(.3, .16, .3, .04), 'DK', .55, -.8, -1], [P.b(.05, .05, .02, .01), 'TG', .55, -.78, -.84]])],
  caca: [[P.b(1.7, .26, .5, .06, .8, .6), 'DK', 0, -.62, -.8], ...mx([[P.b(.34, .16, .03, .02), 'GL', .32, -.5, -.68, -.5], [P.b(.26, .02, .02, .005), 'TG', .32, -.475, -.655, -.5], [P.b(.18, .02, .02, .005), 'WL', .28, -.52, -.63, -.5], [P.b(.05, 1.5, .07, .015), 'T2', .86, .1, -1, .35, 0, .42]]), [P.b(.6, .2, 1.4, .06, .5, .6), 'T', 0, -.72, -1.6]],
  moto: [[P.b(.86, .04, .045, .012), 'DK', 0, -.52, -.62], ...mx([[P.c(.032, .032, .15, 8), 'RB', .45, -.52, -.62, 0, 0, X], [P.b(.06, .07, .6, .02), 'PL', .34, -.56, -1.15], [P.c(.022, .022, .45, 8), 'MT', .34, -.55, -1.6, X], [P.c(.03, .03, .03, 8), 'TG', .34, -.55, -1.83, X], [P.b(.02, .02, .3, .005), 'TG', .27, -.54, -1.1]]),
    [P.b(.34, .12, .2, .03), 'T', 0, -.6, -.78, -.3], [P.b(.24, .07, .02, .01), 'GL', 0, -.55, -.69, -.6], [P.b(.18, .012, .012, .004), 'TG', 0, -.535, -.685, -.6], [P.b(.34, .1, .02, .01), 'GL', 0, -.52, -1.02, -.7], [P.b(.56, .2, .5, .08, .75, .8), 'HU', 0, -.82, -1.15]],
  coletor: [[P.b(1.3, .2, .6, .06), 'T', 0, -.66, -.8], [P.c(.2, .2, .6, 14), 'CU', 0, -.62, -1.6, 0, 0, X], ...mx([[P.b(.08, .08, .9, .02), 'MT', .34, -.6, -1.2]])]
};
// Versões do Basalto: pedra, lasca e brasa nas mesmas funções
const pedraM = (z) => [[P.r(.09, .12, .12), 'BD', .012, -.075, .075], [P.r(.12, .11, .3), 'BS', .05, -.17, .26, .5], [P.r(.09, .07, .12), 'BD', -.02, -.07, z], [P.r(.11, .1, .3), 'BS', -.11, -.16, z + .2, .5, -.45]];
const ARMB = [
  [[P.r(.07, .09, .36), 'BD', 0, 0, -.1], [P.r(.05, .05, .4), 'BS', 0, .02, -.38], [P.k(.02, .26, 7), 'LV', 0, .014, -.62, -X], [P.b(.008, .01, .22, .002), 'LH', .034, .01, -.12], [P.r(.04, .16, .07), 'BR', 0, -.09, -.08], ...mx([[P.k(.01, .07, 5), 'BR', .018, .075, -.05]])],
  [[P.r(.09, .1, .3), 'BS', 0, 0, -.05], ...[-1, 0, 1].map(i => [P.k(.024, .5, 7), i ? 'BD' : 'BR', i * .026, .012, -.4, -X, 0, 0]), [P.b(.06, .008, .03, .002), 'LH', 0, .045, -.17], [P.s(.02, 2), 'LV', 0, .014, -.62]],
  [[P.r(.07, .08, .4), 'BD', 0, 0, -.1], [P.k(.026, .9, 7), 'BS', 0, .012, -.68, -X], ...[0, 1, 2, 3].map(i => [P.t(.03, .005, 8), 'LV', 0, .012, -.4 - i * .12]), [P.t(.028, .008, 14), 'BR', 0, .085, -.1], [P.r(.03, .05, .04), 'BD', 0, .05, -.06]],
  [[P.r(.12, .12, .3), 'BS', 0, 0, -.05], [P.t(.05, .02, 10), 'BD', 0, .012, -.36], [P.c(.05, .06, .3, 9), 'BS', 0, .012, -.24, X], [P.s(.04, 2), 'LV', 0, .012, -.34], ...mx([[P.k(.016, .12, 5), 'BR', .055, .06, -.1, -.6]])]
];
const VMB = {
  tanque: [...mx([[P.r(.3, .5, 2.6), 'BD', .34, -.85, -2.2]]), [P.c(.07, .12, 2.9, 8), 'LH', 0, -.82, -2.3, X], [P.r(1.8, .4, 1), 'BS', 0, -1.1, -1]],
  caca: [[P.r(1.9, .36, .6), 'BS', 0, -.72, -.9], [P.b(.7, .02, .03, .005), 'LH', 0, -.53, -.78], ...mx([[P.r(.14, 1.6, .16), 'BD', .9, .1, -1.05, .35, 0, .42]]), [P.k(.22, 1.5, 5), 'BR', 0, -.7, -1.9, -X]],
  moto: [...mx([[P.r(.14, .1, .34), 'BD', .4, -.56, -.68], [P.r(.16, .14, .6), 'BS', .42, -.64, -1.1], [P.k(.05, .45, 5), 'LV', .42, -.62, -1.6, -X]]), [P.s(.12, 2), 'LV', 0, -.62, -.9], [P.r(.5, .2, .4), 'BS', 0, -.78, -1], ...[1.35, 1.6, 1.85].map(t => [P.r(.4, .26, .3), 'BD', 0, -.5 + Math.cos(t) * .86, -Math.sin(t) * .86, X - t])],
  coletor: [[P.r(1.4, .3, .7), 'BS', 0, -.72, -.9], ...mx([[P.k(.13, 1.1, 5), 'BD', .35, -.6, -1.6, -X]]), [P.k(.1, .6, 5), 'LH', 0, -.6, -1.6, -X]]
};
const VM = {}; ARM.forEach((g, i) => { const z = [-.3, -.3, -.33, -.27][i], f = [.004, -.02, 0, -.04][i]; VM['soldado' + i] = [merge(at([...g, ...maoD, ...maoE(z, f - .02)], .11, -.125, -.3)), merge(at([...ARMB[i], ...pedraM(z)], .11, -.125, -.3))]; });
VMC.cria = [[P.b(.2, .1, .5, .04), 'T2', 0, -.34, -.55], ...mx([[P.k(.02, .2, 8), 'MT', .07, -.3, -.9, -X], [P.b(.05, .12, .4, .02), 'HU', .14, -.34, -.5]])]; VMB.cria = [[P.r(.3, .14, .5), 'BS', 0, -.36, -.55], ...mx([[P.k(.03, .2, 5), 'BR', .08, -.3, -.88, -X]])]; VMC.bruto = VMB.bruto = [...mx([[P.r(.7, .6, 1), 'BR', .95, -.8, -1.5]])];
for (const k in VMC) VM[k] = [merge(VMC[k]), merge(VMB[k])];

// ── Céu: entardecer com planeta anelado ──
const SUN = V(-.6, .56, -.42).normalize();
const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: SUN }, env: { value: 0 }, noite: { value: 0 }, tN: { value: noiseT } },
  vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 d;uniform vec3 sun;uniform float env,noite;uniform sampler2D tN;
  float h(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
  void main(){vec3 v=normalize(d);float y=max(v.y,0.),s=max(dot(v,sun),0.);
   vec3 c=mix(vec3(.60,.34,.19),vec3(.21,.23,.23),smoothstep(0.,.22,y));c=mix(c,vec3(.018,.055,.075),smoothstep(.12,.75,y));
   c+=vec3(1.,.45,.16)*(pow(s,6.)*.35+pow(s,60.)*.8)+vec3(9.,6.,3.4)*smoothstep(.9988,.9994,s)*(1.-env);
   if(noite>.5){c=mix(vec3(.030,.034,.040),vec3(.004,.008,.016),smoothstep(0.,.5,y))+vec3(.10,.14,.2)*pow(s,24.)+vec3(1.6,1.8,2.1)*smoothstep(.9985,.999,s)*(1.-env);}
   if(env<.5){vec3 q=floor(v*260.);c+=(1.+noite*1.5)*vec3(.8,.9,1.)*step(.9972,h(q))*smoothstep(.25,.6,y)*h(q+3.)*.7;
    vec3 pd=normalize(vec3(.75,.42,-.72)),r=normalize(cross(pd,vec3(0.,1.,0.))),u=cross(r,pd);vec2 p=vec2(dot(v,r),dot(v,u));float f=dot(v,pd),R=.2,l=length(p)/R;
    if(f>0.){vec2 e=vec2(p.x*.94+p.y*.34,(-p.x*.34+p.y*.94)*3.9)/R;float el=length(e),bands=texture2D(tN,vec2(el*.55,.3)).r;float ring=smoothstep(1.35,1.42,el)*(1.-smoothstep(2.25,2.35,el))*(.25+bands);bool front=e.y<0.;
     if(l<1.){vec3 n=vec3(p/R,sqrt(1.-l*l));float li=clamp(dot(n,normalize(vec3(-.75,.35,.5))),0.,1.);float b=texture2D(tN,vec2(n.x*.06+.2,(n.y*.94-n.x*.3)*.55)).r;vec3 pc=mix(vec3(.42,.22,.13),vec3(.62,.47,.33),smoothstep(.35,.65,b))*(li*1.15+.02)*(1.-.72*noite);c=mix(c,pc+c*.35,smoothstep(1.,.985,l));}
     if(l>1.||front)c=mix(c,vec3(.62,.5,.38)*(1.-.75*noite),ring*.6);}
    float cl=texture2D(tN,v.xz/(y+.12)*.11).r*.65+texture2D(tN,v.xz/(y+.12)*.34).r*.35;c=mix(c,mix(vec3(.75,.42,.26),vec3(.03,.035,.045),noite)*(.5+pow(s,3.)),smoothstep(.52,.78,cl)*.5*smoothstep(.02,.2,y));}
   if(v.y<0.)c=mix(c,mix(vec3(.11,.07,.045),vec3(.006),noite),smoothstep(0.,-.12,v.y)*step(.5,env));gl_FragColor=vec4(c,1.);
#include <encodings_fragment>
}` });

// ── Terreno ──
// Relevo do chão: o leito do rio, os lagos e as poças de lava ficam abaixo do nível do resto do mapa
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function fundo(T) {
  return (x, z) => {
    let h = 0; if (Math.abs(z - x) * .7072 < 40) h = -.9 * (1 - sm(2.5, 6.5, T.rioPerto(x, z)[0]));
    for (const [lx, lz, r] of T.LAGOS) { const d = Math.hypot(x - lx, z - lz); if (d < r + 2) h = Math.min(h, -1.6 * (1 - sm(r - 3, r + 1.5, d))); }
    for (const [lx, lz, r] of T.LAVA) { const d = Math.hypot(x - lx, z - lz); if (d < r + 1.5) h = Math.min(h, -.5 * (1 - sm(r - 2, r + 1, d))); }
    return h;
  };
}
function ground(HALF, ROCKS, NODES, BASE, T) {
  const dep = fundo(T);
  { // máscara do terreno: R margem úmida, G calor da lava, B profundidade do chão (0 a 1,6 m), usada na lama e na borda suave da água
    const n = 1024, c = document.createElement('canvas'); c.width = c.height = n; const x2 = c.getContext('2d'), im = x2.createImageData(n, n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = (i + .5) / n * 2 * HALF - HALF, z = (j + .5) / n * 2 * HALF - HALF, k = (j * n + i) * 4; let w = 0, l = 0, b = 0;
      if (Math.abs(z - x) * .7072 < 45) w = 1 - sm(T.RIO_CHEIO - 1, T.RIO_CHEIO + 5, T.rioPerto(x, z)[0]);
      for (const [lx, lz, r] of T.LAGOS) w = Math.max(w, 1 - sm(r, r + 6, Math.hypot(x - lx, z - lz))); b = -dep(x, z) / 1.6;
      for (const [lx, lz, r] of T.LAVA) l = Math.max(l, 1 - sm(r, r + 11, Math.hypot(x - lx, z - lz)));
      im.data[k] = w * 255; im.data[k + 1] = l * 255; im.data[k + 2] = b * 255; im.data[k + 3] = 255;
    }
    x2.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.flipY = false; U.tW.value = t;
  }
  const N = 2048, sc = document.createElement('canvas'); sc.width = sc.height = N; const sx = sc.getContext('2d'), k = N / (HALF * 2), px = v => (v + HALF) * k; // R concreto, G queimado, B sombra de contato
  sx.fillStyle = '#000'; sx.fillRect(0, 0, N, N); sx.globalCompositeOperation = 'lighter';
  const blob = (x, z, r, c, a = 1, i = .35) => { const g = sx.createRadialGradient(px(x), px(z), r * k * i, px(x), px(z), r * k); g.addColorStop(0, `rgba(${c},${a})`); g.addColorStop(1, `rgba(${c},0)`); sx.globalCompositeOperation = 'lighter'; sx.fillStyle = g; sx.fillRect(px(x) - r * k, px(z) - r * k, 2 * r * k, 2 * r * k); splat.needsUpdate = true; };
  const splat = new THREE.CanvasTexture(sc); splat.flipY = false; splat.anisotropy = 8; U.tS.value = splat;
  for (const [x, z, r] of ROCKS) blob(x, z, r * 1.55, '0,0,255', .95, .6); for (const n of NODES) blob(n[0], n[1], 3, '0,0,255', .6);
  const pads = new Set(), pad = (id, x, z, r) => { if (pads.has(id)) return; pads.add(id); sx.globalCompositeOperation = 'lighter'; sx.fillStyle = 'rgb(255,0,0)'; const q = r * 1.28 * k; sx.beginPath(); for (let i = 0; i < 8; i++) { const a = i * PI / 4 + PI / 8; sx[i ? 'lineTo' : 'moveTo'](px(x) + Math.cos(a) * q, px(z) + Math.sin(a) * q); } sx.fill(); blob(x, z, r * 1.35, '0,0,255', .75, .7); };
  { const [bx, bz] = BASE[0]; sx.globalCompositeOperation = 'lighter'; sx.fillStyle = 'rgb(255,0,0)'; for (let i = 0; i < 10; i++) { const a = i * .68 + rnd() * .3 + 2.1, d = 8.5 + rnd() * 9, w = (2.5 + rnd() * 4) * k, h = (2 + rnd() * 3) * k; sx.save(); sx.translate(px(bx + Math.cos(a) * d), px(bz + Math.sin(a) * d)); sx.rotate(a); sx.fillRect(-w / 2, -h / 2, w, h); sx.restore(); } } // placas de concreto em volta da base da Colônia
  const S = 780, seg = 330, g = new THREE.PlaneGeometry(S, S, seg, seg); g.rotateX(-X); const a = g.attributes.position;
  for (let i = 0; i < a.count; i++) { let x = a.getX(i), z = a.getZ(i); const f = t => { const u = t / (S / 2); return Math.sign(u) * (Math.abs(u) * .6 + Math.pow(Math.abs(u), 3) * .4) * S / 2; }; x = f(x); z = f(z); const o = Math.max(Math.abs(x), Math.abs(z)) - HALF - 3; let h = o > 0 ? Math.min(1, o / 45) * (fbm(x * .02 + 50, z * .02 + 50) * 22 - 5) : 0;
    if (o > 0 && Math.abs(z - x) * .7072 < 60) h *= sm(12, 40, T.rioPerto(x, z)[0]); /* o rio abre um vale nas montanhas */ a.setXYZ(i, x, Math.max(h, -1) + dep(x, z), z); } g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }); m.customProgramCacheKey = () => 'fvchao';
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;uniform float uT;uniform sampler2D tN,tP,tS,tW,aC,aN,dC,dN,rC,rN,fC,fN;').replace('void main() {', `float gH(vec2 w,float ar,float rk){vec3 b=texture2D(tN,w*.047+ar*.12).rgb,e=texture2D(tN,w*.31).rgb;float rip=sin((w.x*.8+w.y*1.7)+ar*26.+b.r*5.)*.5+.5;return mix(rip*.07+e.r*.16,smoothstep(0.,.3,b.b)*.15+e.r*.3,rk)+e.g*.025;}
      void main() {`)
      .replace('#include <color_fragment>', `vec2 w=vW.xz;float D=length(vViewPosition);vec3 a=texture2D(tN,w*.011).rgb,b=texture2D(tN,w*.047+a.r*.12).rgb;
        vec2 su=(w+${HALF.toFixed(1)})/${(HALF * 2).toFixed(1)};vec3 sp=(su.x<0.||su.y<0.||su.x>1.||su.y>1.)?vec3(0.):texture2D(tS,su).rgb;vec3 tw=(su.x<0.||su.y<0.||su.x>1.||su.y>1.)?vec3(0.):texture2D(tW,su).rgb;
        vec2 u1=w*.21,u2=mat2(.8,.6,-.6,.8)*w*.061+.37;float mx1=smoothstep(.35,.65,b.r)*.5+.25+.25*smoothstep(20.,80.,D);
        vec3 sc=mix(texture2D(aC,u1).rgb,texture2D(aC,u2).rgb,mx1),dc=mix(texture2D(dC,u1*.9).rgb,texture2D(dC,u2).rgb,mx1),rc=mix(texture2D(rC,w*.12).rgb,texture2D(rC,u2*.7).rgb,mx1),fc=texture2D(fC,w*.22).rgb;
        vec3 sn=mix(texture2D(aN,u1).rgb,texture2D(aN,u2).rgb,mx1),dn=mix(texture2D(dN,u1*.9).rgb,texture2D(dN,u2).rgb,mx1),rn=mix(texture2D(rN,w*.12).rgb,texture2D(rN,u2*.7).rgb,mx1),fn=texture2D(fN,w*.22).rgb;
        float kd=smoothstep(-.10,.12,(a.r*.6+b.r*.5-.52)+(dot(dc,vec3(.33))-.42)*.6),kr=smoothstep(.0,.16,(a.r*.75+b.g*.1+sp.b*.35-.66)+(dot(rc,vec3(.33))-.3)*.9);
        sc*=sc;dc*=dc;rc*=rc;fc*=fc;vec3 col=mix(sc*vec3(.92,.66,.46),dc*vec3(1.2,.83,.6),kd);col=mix(col,dot(rc,vec3(.33))*vec3(2.5,1.75,1.3),kr);vec3 nt=mix(mix(sn,dn,kd),rn,kr);col*=.78+.44*a.r;
        vec3 pn=texture2D(tP,w*.085).rgb;float pe=smoothstep(.35,.65,sp.r),dust=smoothstep(.42,.72,b.r)*.75;vec3 pc=fc*(.6+.5*pn.g)*(.45+.6*smoothstep(.1,.5,pn.r))*vec3(.8,.78,.76);float hz=step(.1,sp.r)*pe*(1.-smoothstep(.8,.97,sp.r));pc=mix(pc,mix(vec3(.34,.21,.045),vec3(.03),step(.5,fract((w.x+w.y)*.7))),hz*.6);
        pc=mix(pc,col,dust);col=mix(col,pc,pe);nt=mix(nt,fn,pe*(1.-dust));col*=1.-.68*sp.b;col=mix(col,vec3(.014,.012,.011),sp.g*.85*(.4+.8*nt.b));
        col=mix(col,col*vec3(.40,.37,.33),tw.r*.75);float lama=smoothstep(.02,.22,tw.b)*(1.-tw.g);col=mix(col,vec3(.075,.06,.05),lama*.85);
        float lvM=max(1.-smoothstep(9.,30.,length(w-vec2(${BASE[1][0].toFixed(1)},${BASE[1][1].toFixed(1)}))),tw.g),lvC=(1.-smoothstep(.012,.06,texture2D(tN,w*.026+.17+(b.rg-.5)*.09).b))*(.55+.45*smoothstep(.3,.6,a.g))*lvM*(1.-pe);col=mix(col,col*vec3(.38,.27,.23),lvM*.55);col*=1.-lvC*.85;
        float fvCl=smoothstep(.42,.72,texture2D(tN,w*.0045+vec2(uT*.0035,uT*.002)).r);col*=1.-fvCl*.3;diffuseColor.rgb=col;float fvRo=mix(clamp(nt.b*.5+.48,.35,1.),.28,max(tw.r*.6,lama));
        vec2 gd=(nt.xy*2.-1.)*vec2(-1.,1.)*1.15*(1.-.6*smoothstep(50.,180.,D));float ep=.05+D*.0016,rkk=kr;float h0=gH(w,a.r,rkk);gd+=vec2(gH(w+vec2(ep,0.),a.r,rkk)-h0,gH(w+vec2(0.,ep),a.r,rkk)-h0)/ep*.35*(1.-pe)*(1.-smoothstep(40.,120.,D));`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(2.4,.5,.06)*lvC*(.75+.25*sin(uT*1.7+w.x*.4+w.y*.3));').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=fvRo;').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(normal+mat3(viewMatrix)*vec3(-gd.x,0.,-gd.y));'); };
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; return { mesh, pad, scorch: (x, z, r) => { blob(x, z, r, '0,255,0', .55, .05); } };
}
// Rocha esculpida por ruído, com normais suavizadas
function boulder(r, h, det, q, box = 3) {
  const g = new THREE.IcosahedronGeometry(1, det), a = g.attributes.position;
  for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), l = Math.hypot(x, z) || 1, R = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(y), box)), 1 / box); const nx = x / l, nz = z / l, yy = Math.sign(y) * Math.pow(Math.abs(y), .9); const led = Math.sin(yy * 9 + noise(nx * 2 + q, nz * 2, 3) * 5) * .055, big = (fbm(nx * 1.4 + q + 20, yy * .8 + 20, nz * 1.4 + 20) - .5) * .75, rid = -Math.pow(1 - Math.abs(noise(nx * 3.2 + q + 40, 5, nz * 3.2 + 40) * 2 - 1), 4) * .22; const rr = r * R * (1.02 - yy * .22 + led + big * .55 + rid); a.setXYZ(i, nx * rr, yy * h * (1 + big * .25) + (yy > .7 ? (noise(x * 3 + q, z * 3) - .5) * h * .14 : 0), nz * rr); }
  g.computeVertexNormals(); const n = g.attributes.normal, M = new Map(), key = i => `${a.getX(i).toFixed(2)},${a.getY(i).toFixed(2)},${a.getZ(i).toFixed(2)}`; for (let i = 0; i < a.count; i++) { const K = key(i), v = M.get(K) || [0, 0, 0]; v[0] += n.getX(i); v[1] += n.getY(i); v[2] += n.getZ(i); M.set(K, v); } for (let i = 0; i < a.count; i++) { const v = M.get(key(i)), l = Math.hypot(...v) || 1; n.setXYZ(i, v[0] / l, v[1] / l, v[2] / l); } return g;
}
function scenery(HALF, ROCKS, NODES, BASE, T) {
  const molhado = (x, z, m = 0) => (Math.abs(z - x) * .7072 < 40 && T.rioPerto(x, z)[0] < 7 + m) || T.LAGOS.some(l => Math.hypot(l[0] - x, l[1] - z) < l[2] + 1.5 + m) || T.LAVA.some(l => Math.hypot(l[0] - x, l[1] - z) < l[2] + 2 + m);
  const parts = [], far = [], tint = ['#8a6350', '#7a5546', '#946c56'], group = new THREE.Group();
  ROCKS.forEach(([x, z, r], i) => { parts.push([boulder(r, r * 1.12, 10, i * 3.1), tint[i % 3], x, 0, z]); for (let j = 0; j < 5; j++) { const a = rnd() * 6.3, s = r * (.1 + rnd() * .16); parts.push([boulder(s, s * .8, 2, j + i * 7), tint[j % 3], x + Math.cos(a) * (r + s * .4), 0, z + Math.sin(a) * (r + s * .4)]); } });
  for (let i = 0; i < 44; i++) { const a = i / 44 * 6.283 + rnd() * .12, d = HALF + 44 + rnd() * 90, s = 12 + rnd() * 22, g = boulder(s, s * (.8 + rnd() * 1.5), 7, i * 5.7, 4); far.push([g, tint[i % 3], Math.cos(a) * d, 0, Math.sin(a) * d]); }
  const m = new THREE.Mesh(merge(parts, 0), mats.rocha); m.castShadow = m.receiveShadow = true; group.add(m, new THREE.Mesh(merge(far, 0), mats.rocha)); // as montanhas não projetam sombra para não cobrir as bases
  // Destroços de naves encostados nas rochas grandes (dentro da área de colisão da rocha, para ninguém atravessar)
  const wreck = s => [[P.b(3.2 * s, .7 * s, 1.5 * s, .12, .8, .7), '#3a3d3c', 0, .25 * s, 0, .12, 0, .18], [P.b(1.6 * s, .5 * s, 1.1 * s, .1), '#2b2d2c', -.6 * s, .7 * s, .1 * s, .3, .4, -.2], [P.w(1.4 * s, .5 * s, 1.6 * s, -.6 * s), '#454846', .8 * s, .35 * s, .3 * s, .4, 0, .5], [P.c(.22 * s, .26 * s, 1.8 * s, 10), 'MT', .2 * s, .3 * s, .9 * s, X, .3, 0], [P.c(.3 * s, .34 * s, .4 * s, 12), 'DK', 1.5 * s, .2 * s, -.2 * s, 0, 0, X], [P.b(.5 * s, .06 * s, .9 * s, .02), 'WL', -1.2 * s, .45 * s, -.5 * s, .2], [P.b(1.1 * s, .05 * s, .1 * s, .01), 'TG', .3 * s, .62 * s, -.74 * s, .12, 0, .18]];
  ROCKS.filter(r => r[2] >= 4.5).forEach(([x, z, r], i) => { const a = rnd() * 6.283, s = .8 + rnd() * .5, w = new THREE.Mesh(merge(wreck(s)), mats.metal); w.position.set(x + Math.cos(a) * r * .95, -.15, z + Math.sin(a) * r * .95); w.rotation.y = -a + PI / 2 + (rnd() - .5) * .6; w.castShadow = w.receiveShadow = true; group.add(w); });
  // Esqueletos de criaturas gigantes além da borda do mapa
  const bone = '#cfc3ad', ribs = [[P.c(.32, .26, 15, 10), bone, 0, 5.6, 0, X]]; for (let i = 0; i < 11; i++) { const z = -6.5 + i * 1.3, R = 5.6 * Math.sin((i + 1.2) / 12.4 * PI); ribs.push([P.t(R, .24, 14, PI), bone, 0, 5.6 - R, z, 0, 0, 0]); } ribs.push([P.s(1.6, 1), bone, 0, 5.2, 8.6], [P.k(.5, 2.6, 6), bone, .9, 5.6, 9.6, 1.2, 0, -.5], [P.k(.5, 2.6, 6), bone, -.9, 5.6, 9.6, 1.2, 0, .5]);
  const sk = merge(ribs); for (const [x, z, ry, s] of [[-HALF - 16, 18, .4, 1.1], [HALF + 14, -30, 2.2, .9], [34, HALF + 18, 1.3, 1.25]]) { const m = new THREE.Mesh(sk, mats.metal); m.position.set(x, -1.2 * s, z); m.rotation.set(.08, ry, .12); m.scale.setScalar(s); m.castShadow = true; group.add(m); }
  // Pilhas de caixas e barris junto às bordas
  const junk = []; for (let c = 0; c < 18; c++) { const side = c % 4, t = (rnd() - .5) * (HALF * 2 - 20), o = HALF - 2.5 + rnd() * 7, cx = side < 2 ? (side ? o : -o) : t, cz = side < 2 ? t : (side === 2 ? o : -o); if (ROCKS.some(r => Math.hypot(r[0] - cx, r[1] - cz) < r[2] + 3) || molhado(cx, cz, 6)) continue;
    for (let i = 0; i < 3 + rnd() * 4; i++) { const x = cx + (rnd() - .5) * 3, z = cz + (rnd() - .5) * 3, ry = rnd() * 3; if (rnd() < .55) { const s = .55 + rnd() * .35; junk.push([P.b(s, s, s, .05), rnd() < .5 ? 'YL' : '#4c5a4f', x, s / 2, z, 0, ry]); if (rnd() < .4) junk.push([P.b(s * .8, s * .8, s * .8, .05), '#4c5a4f', x + .1, s + s * .4, z, 0, ry + .5]); } else junk.push(rnd() < .3 ? [P.c(.28, .28, .8, 12), '#7a3a26', x, .28, z, X, ry] : [P.c(.28, .28, .8, 12), rnd() < .5 ? 'DK' : '#7a3a26', x, .4, z]); } }
  if (junk.length) { const j = new THREE.Mesh(merge(junk, 0), mats.metal); j.castShadow = j.receiveShadow = true; group.add(j); }
  // pedrinhas e vegetação instanciadas
  const inst = (geo, mat, n, f, onde) => { const I = new THREE.InstancedMesh(geo, mat, n); for (let i = 0; i < n; i++) { let x, z; do { [x, z] = onde ? onde() : [(rnd() - .5) * 2 * (HALF + 12), (rnd() - .5) * 2 * (HALF + 12)]; } while ([...ROCKS, ...NODES].some(r => Math.hypot(r[0] - x, r[1] - z) < r[2] + .5) || (!onde && molhado(x, z))); const s = f(i); I.setMatrixAt(i, M4.compose(V(x, 0, z), Q.setFromEuler(E3.set(0, rnd() * 6, 0)), V(s, s * (.7 + rnd() * .6), s))); } I.receiveShadow = true; group.add(I); };
  inst(merge([[boulder(1, .7, 1, 4), '#5d372b']]), mats.rocha, 1300, () => .07 + Math.pow(rnd(), 4) * .55);
  const reed = []; for (let i = 0; i < 9; i++) { const a = i * 2.4, r = .1 + i * .035, h = .5 + rnd() * .7; reed.push([P.k(.035, h, 4), '#3c4a2c', Math.cos(a) * r, h / 2, Math.sin(a) * r, Math.sin(a) * .3, 0, -Math.cos(a) * .3], [P.s(.035, 0), 'GS', Math.cos(a) * (r + h * .28), h * .95, Math.sin(a) * (r + h * .28)]); } inst(merge(reed), mats.metal, 260, () => .6 + rnd() * .7);
  const margem = () => { if (rnd() < .3) { const l = T.LAGOS[rnd() * T.LAGOS.length | 0], a = rnd() * 6.283, d = l[2] + 1.2 + rnd() * 3; return [l[0] + Math.cos(a) * d, l[1] + Math.sin(a) * d]; } const p = T.RIO[1 + (rnd() * (T.RIO.length - 2) | 0)], a = rnd() * 6.283, d = 6 + rnd() * 6; return [p[0] + Math.cos(a) * d, p[1] + Math.sin(a) * d]; };
  inst(merge(reed), mats.metal, 700, () => .7 + rnd() * .9, () => { let p; do p = margem(); while (molhado(p[0], p[1], -1.5) || T.naPonte(p[0], p[1]) || Math.max(Math.abs(p[0]), Math.abs(p[1])) > HALF + 8); return p; }); // juncos nas margens
  return group;
}
// ── Água, lava e pontes ──
// A superfície do rio é uma fita ao longo do leito; a largura e a altura vêm do nível (uL) e mudam no próprio shader.
function aguaMat(lago) {
  const m = new THREE.MeshStandardMaterial({ roughness: .08, metalness: 0, transparent: true }); m.customProgramCacheKey = () => lago ? 'fvlago' : 'fvrio'; m.uL = { value: 0 };
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U, { uL: m.uL });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aU,aS;attribute vec2 aN;uniform float uL;varying float vU,vY;varying vec2 vF,vP;')
      .replace('#include <begin_vertex>', lago ? '#include <begin_vertex>\ntransformed.y=-.32-.13*pow(aU,10.);vU=aU;vF=transformed.xz;vP=transformed.xz;vY=transformed.y;'
        : `#include <begin_vertex>\nfloat Wd=${T0.RIO_CALMO.toFixed(1)}+${(T0.RIO_CHEIO - T0.RIO_CALMO).toFixed(1)}*uL+.9,Yw=-.32+1.42*uL;transformed.xz+=aN*aU*Wd;transformed.y=Yw-(Yw+.45)*pow(abs(aU),10.);vU=aU;vF=vec2(aU*Wd,aS);vP=transformed.xz;vY=transformed.y;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uT,uL;uniform sampler2D tN,tW;varying float vU,vY;varying vec2 vF,vP;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float fl=uT*(${lago ? '.02' : '.25+uL*1.4'}),au=abs(vU);
        float gy=-texture2D(tW,(vP+${T0.HALF.toFixed(1)})/${(2 * T0.HALF).toFixed(1)}).b*1.6,fd=smoothstep(.0,.16,vY-gy);
        float fo=(${lago ? '0.' : 'smoothstep(.8,.98,au)'}+(1.-smoothstep(.04,.3,vY-gy)))*(.35+.65*texture2D(tN,vF*.09-vec2(0.,fl*.5)).g)+uL*smoothstep(.62,.82,texture2D(tN,vF*vec2(.05,.022)-vec2(0.,fl*.3)).r)*.5;fo=clamp(fo,0.,.85);
        diffuseColor.rgb=mix(mix(vec3(.022,.07,.068),vec3(.075,.07,.045),uL*.8),vec3(.80,.78,.72),fo);diffuseColor.a=mix(.82,.95,max(uL,fo))*fd;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.05,.55,fo);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec2 q1=vF*.03-vec2(0.,fl*.05),q2=vF*.085+vec2(.31,.17)-vec2(fl*.01,fl*.15);float e=.004,h0=texture2D(tN,q1).r+texture2D(tN,q2).r*.6,hx=texture2D(tN,q1+vec2(e,0.)).r+texture2D(tN,q2+vec2(e,0.)).r*.6,hz=texture2D(tN,q1+vec2(0.,e)).r+texture2D(tN,q2+vec2(0.,e)).r*.6;
        vec2 rp=vec2(hx-h0,hz-h0)/e*(.016+uL*.02);
        normal=normalize(mat3(viewMatrix)*normalize(vec3(rp.x,1.,rp.y)));`); };
  return m;
}
let T0 = null;
function terreno(T) {
  T0 = T; const group = new THREE.Group(), dep = fundo(T);
  { // rio
    const us = [-1, -.98, -.95, -.9, -.82, -.68, -.45, -.2, 0, .2, .45, .68, .82, .9, .95, .98, 1], P = T.RIO, n = P.length, m = us.length, pos = [], aU = [], aN = [], aS = [], idx = [];
    for (let i = 0; i < n; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz); for (const u of us) { pos.push(P[i][0], 0, P[i][1]); aU.push(u); aN.push(-tz / l, tx / l); aS.push(i * 4); } }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < m - 1; j++) { const p = i * m + j; idx.push(p, p + 1, p + m, p + 1, p + m + 1, p + m); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(aU, 1)); g.setAttribute('aN', new THREE.Float32BufferAttribute(aN, 2)); g.setAttribute('aS', new THREE.Float32BufferAttribute(aS, 1));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((v, k) => k % 3 === 1 ? 1 : 0), 3)); g.setIndex(idx);
    const rio = new THREE.Mesh(g, aguaMat(false)); rio.frustumCulled = false; rio.receiveShadow = true; rio.renderOrder = 1; group.add(rio); group.rio = rio;
  }
  const lagoM = aguaMat(true);
  for (const [x, z, r] of T.LAGOS) { // lago: disco em anéis, aU vai de 0 no centro a 1 na margem
    const rs = [0, .3, .55, .75, .86, .93, .97, 1], k = 56, pos = [], aU = [], idx = [];
    for (const u of rs) for (let j = 0; j < k; j++) { const a = j / k * PI * 2; pos.push(x + Math.cos(a) * u * (r + .9), 0, z + Math.sin(a) * u * (r + .9)); aU.push(u); }
    for (let i = 0; i < rs.length - 1; i++) for (let j = 0; j < k; j++) { const p = i * k + j, q = i * k + (j + 1) % k; idx.push(p, q, p + k, q, q + k, p + k); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(aU, 1)); g.setAttribute('aN', new THREE.Float32BufferAttribute(new Array(aU.length * 2).fill(0), 2)); g.setAttribute('aS', new THREE.Float32BufferAttribute(new Array(aU.length).fill(0), 1));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((v, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(idx); const l = new THREE.Mesh(g, lagoM); l.receiveShadow = true; l.renderOrder = 1; group.add(l);
  }
  // lava: crosta escura que racha e brilha; valores acima de 1 acendem o brilho da tela
  const lavaM = new THREE.ShaderMaterial({ uniforms: { uT: U.uT, tN: U.tN, tW: U.tW }, fog: false, transparent: true,
    vertexShader: 'varying vec2 vW;varying float vR;attribute float aR;void main(){vR=aR;vec4 w=modelMatrix*vec4(position,1.);vW=w.xz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `uniform float uT;uniform sampler2D tN,tW;varying vec2 vW;varying float vR;
      void main(){vec2 fl=vec2(uT*.006,uT*.004);float a=texture2D(tN,vW*.045+fl).r,b=texture2D(tN,vW*.13-fl*1.7+a*.08).g,c=texture2D(tN,vW*.4+fl*3.).b;
        float crust=smoothstep(.46,.58,a*.75+b*.4+vR*vR*.35-.12),vein=1.-smoothstep(.0,.06,abs(b-.5)-.02);
        vec3 hot=mix(vec3(4.2,1.15,.12),vec3(2.4,.38,.03),c)*(.85+.25*sin(uT*1.6+a*9.));
        vec3 col=mix(hot,vec3(.045,.03,.026)+vec3(.9,.2,.02)*vein*(.4+.6*sin(uT*2.3+b*7.)),crust);
        float gy=-texture2D(tW,(vW+${T.HALF.toFixed(1)})/${(2 * T.HALF).toFixed(1)}).b*1.6;gl_FragColor=vec4(col,smoothstep(.0,.08,-.2-gy));}` });
  for (const [x, z, r] of T.LAVA) { const g = new THREE.CircleGeometry(r + .7, 48); g.rotateX(-X); const p = g.attributes.position, aR = []; for (let i = 0; i < p.count; i++) aR.push(Math.hypot(p.getX(i), p.getZ(i)) / (r + .7)); g.setAttribute('aR', new THREE.Float32BufferAttribute(aR, 1)); const m = new THREE.Mesh(g, lavaM); m.position.set(x, -.2, z); group.add(m); }
  // pontes: tabuleiro alto no meio, rampas nas pontas, guarda-corpo e pilares dentro do leito
  const br = [], H = 1.5, th = Math.atan(H / 5), rl = Math.hypot(5, H);
  br.push([P.b(18, .4, 6.4, .05), '#4a4f4d', 0, H - .2, 0], [P.b(18, .75, .32, .05), 'DK', 0, H - .55, 3.2], [P.b(18, .75, .32, .05), 'DK', 0, H - .55, -3.2]);
  for (const sx of [-1, 1]) { br.push([P.b(rl, .4, 6.4, .05), '#4a4f4d', sx * 11.5, H / 2 - .2, 0, 0, 0, -sx * th]); for (const z of [-3.15, 3.15]) br.push([P.b(rl, .1, .1, .01), 'YL', sx * 11.5, H / 2 + .9, z, 0, 0, -sx * th]); }
  for (const z of [-3.15, 3.15]) { br.push([P.b(18, .12, .12, .02), 'YL', 0, H + .9, z]); for (let x = -9; x <= 9; x += 3) br.push([P.b(.16, .9, .16, .02), 'MT', x, H + .45, z]); }
  for (let x = -6; x <= 6; x += 6) for (const z of [-2.3, 2.3]) br.push([P.c(.42, .55, 3.4, 10), 'MT', x, -.4, z], [P.c(.62, .62, .25, 10), 'DK', x, -.15, z]);
  for (let x = -8; x <= 8; x += 4) br.push([P.b(1.6, .02, .14, .005), 'YL', x, H + .01, 0]);
  const bg = merge(br);
  for (const p of T.PONTES) { const m = new THREE.Mesh(bg, mats.metal); m.position.set(p.x, 0, p.z); m.rotation.y = Math.atan2(-p.tx, -p.tz); /* o eixo x local vira o eixo da ponte, de margem a margem */ m.castShadow = m.receiveShadow = true; group.add(m); }
  // altura visual de quem anda no chão: sobe na ponte, afunda no leito e na lava (a simulação continua plana)
  const alt = (x, z) => { for (const p of T.PONTES) { const dx = x - p.x, dz = z - p.z, c = dx * p.tx + dz * p.tz, a = Math.abs(dz * p.tx - dx * p.tz); if (Math.abs(c) < p.W + .4 && a < p.L) return a < 9 ? H : H * (p.L - a) / 5; } return dep(x, z) * .92; };
  return { group, alt, nivel: v => { group.rio.material.uL.value = v; } };
}
function nodeMesh([x, z, r, gas], i) {
  const p = []; if (gas) { p.push([boulder(1.9, .75, 7, i * 2, 2), '#4a3a34', 0, 0, 0], [P.c(.75, .9, .2, 14), 'GS', 0, .68, 0], [P.t(.95, .17, 16), '#3a2c28', 0, .72, 0, X]); for (let j = 0; j < 5; j++) p.push([P.s(.12 + rnd() * .12, 1), 'GS', Math.cos(j * 1.3) * 1.4, .45, Math.sin(j * 1.3) * 1.4]); }
  else for (let j = 0; j < 9; j++) { const a = j * 2.4 + i, d = j ? .35 + j * .11 : 0, h = (j ? 1.1 : 2.4) + rnd() * .9, w = .2 + rnd() * .16; const t = j ? .25 + rnd() * .35 : .06; p.push([P.c(w * .85, w, h, 6), j % 3 ? 'OR' : 'OW', Math.cos(a) * d, h * .42, Math.sin(a) * d, Math.sin(a) * t, a, -Math.cos(a) * t], [P.k(w * .85, w * 1.8, 6), 'OW', Math.cos(a) * d + Math.cos(a) * Math.sin(t) * (h * .5 + w * .9), h * .42 + Math.cos(t) * (h * .5 + w * .9), Math.sin(a) * d + Math.sin(a) * Math.sin(t) * (h * .5 + w * .9), Math.sin(a) * t, a, -Math.cos(a) * t]); }
  const m = new THREE.Mesh(merge(p), gas ? mats.metal : mats.metal); m.position.set(x, 0, z); m.castShadow = m.receiveShadow = true; return m;
}

// ── Partículas: fogo aditivo e fumaça ──
class Particles {
  constructor(n, add) {
    this.n = n; this.i = 0; this.add = add; this.p = Array.from({ length: n }, () => ({ l: 0 })); const g = this.g = new THREE.BufferGeometry(); this.A = new Float32Array(n * 3); this.B = new Float32Array(n * 4); this.D = new Float32Array(n * 2);
    g.setAttribute('position', new THREE.BufferAttribute(this.A, 3)); g.setAttribute('aC', new THREE.BufferAttribute(this.B, 4)); g.setAttribute('aS', new THREE.BufferAttribute(this.D, 2));
    this.m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { t: { value: puffT }, h: { value: 800 } },
      vertexShader: 'attribute vec4 aC;attribute vec2 aS;varying vec4 c;varying float r;uniform float h;void main(){c=aC;r=aS.y;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(aS.x*h*projectionMatrix[1][1]*.5/max(.1,-m.z),h*.8);c.a*=smoothstep(.2,1.6,-m.z);}',
      fragmentShader: 'uniform sampler2D t;varying vec4 c;varying float r;void main(){if(c.a<.004)discard;vec2 p=gl_PointCoord-.5;float s=sin(r),k=cos(r);p=vec2(p.x*k-p.y*s,p.x*s+p.y*k)+.5;vec4 x=texture2D(t,clamp(p,0.,1.));gl_FragColor=vec4(c.rgb*x.rgb,c.a*x.a);}' })); this.m.frustumCulled = false; this.m.renderOrder = add ? 3 : 2;
  }
  // o: x y z, v velocidade, l vida, a e b tamanho inicial e final, c e d cores, o opacidade, g gravidade, f arrasto
  emit(o) { const p = this.p[this.i = (this.i + 1) % this.n]; Object.assign(p, { vx: 0, vy: 0, vz: 0, g: 0, f: 0, o: 1, r: Math.random() * 6, w: (Math.random() - .5) * 2 }, o); p.L = p.l; p.d = o.d || o.c; }
  step(dt) { let k = 0; for (const p of this.p) { if (p.l <= 0) continue; p.l -= dt; if (p.l <= 0) continue; const q = 1 - p.l / p.L, e = Math.exp(-p.f * dt); p.vx *= e; p.vz *= e; p.vy = p.vy * e - p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < .05 && p.g > 0) { p.y = .05; p.vy *= -.3; p.vx *= .6; p.vz *= .6; } p.r += p.w * dt; this.A.set([p.x, p.y, p.z], k * 3); this.B.set([p.c[0] + (p.d[0] - p.c[0]) * q, p.c[1] + (p.d[1] - p.c[1]) * q, p.c[2] + (p.d[2] - p.c[2]) * q, p.o * (this.add ? 1 - q : Math.min(1, q * 8) * (1 - q))], k * 4); this.D.set([p.a + (p.b - p.a) * Math.sqrt(q), p.r], k * 2); k++; } this.g.setDrawRange(0, k); for (const n in this.g.attributes) this.g.attributes[n].needsUpdate = true; }
}
// Etapa final: curva de tom, vinheta e conversão para a tela
const GradeShader = { uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, hurt: { value: 0 }, nv: { value: 0 } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse;uniform float uT,hurt,nv;varying vec2 v;vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
  void main(){vec3 c=texture2D(tDiffuse,v).rgb*1.18;c=mix(c,vec3(.22,1.,.38)*pow(dot(c,vec3(.3,.59,.11))*9.,.7)*.5,nv);vec2 p=v-.5;float d=dot(p,p);c*=1.-d*.75;c=aces(c);float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,1.02);c=mix(c*vec3(.96,1.01,1.04),c*vec3(1.02,1.,.97),smoothstep(.1,.7,l));c=pow(max(c,0.),vec3(1./2.2));c+=(fract(sin(dot(v+fract(uT),vec2(12.9898,78.233)))*43758.5)-.5)*(.022+nv*.13);c*=1.-nv*.07*step(.5,fract(v.y*220.));c=mix(c,vec3(.7,.06,.02),hurt*smoothstep(.12,.5,d));gl_FragColor=vec4(c,1.);}` };
// Pedaços que voam quando algo é destruído: três formas por facção
const CHUNK = [0, 1].map(k => [0, 1, 2].map(i => merge(k ? [[P.r(.5 - i * .08, .4, .45), i % 2 ? 'BS' : 'BD'], [P.s(.08, 1), 'LV', .1, .12, 0]] : [[P.b(.55 - i * .1, .18 + i * .06, .4, .04), i % 2 ? 'T' : 'T2'], [P.b(.22, .14, .2, .03), 'DK', .15, .1, .05], [P.b(.2, .02, .03, .01), 'TG', -.1, .1 + i * .03, -.2]])));
root.FVM = { CHUNK, GEO, VM, mats, U, loading, SUN, skyMat, ground, scenery, terreno, nodeMesh, Particles, GradeShader, lin, merge, P, matOf: t => t ? mats.pedra : mats.metal };
})(globalThis);
