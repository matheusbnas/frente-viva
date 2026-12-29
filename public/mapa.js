/* Frente Viva: cenário de cada mapa. O relevo vem de ferramentas/terreno.c (C compilado para WebAssembly, embutido em terreno.js):
   erosão, normais, sombra de contato e luz da lava. Aqui ficam os materiais do chão, da lava, da água e a decoração de cada bioma. */
(function (root) {
'use strict';
const { U, mats, lin, merge, P, skyMat, H } = FVM, { noise, fbm, rnd, clamp, V, boulder, foto, BUMP } = H, PI = Math.PI, X = PI / 2;
const ED = 140, EF = 390, N = 1024, F = 512, PF = 2.2, YL = -.42; // PF: profundidade que cabe na máscara; YL: altura da lava nas crateras
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const perfil = (d, fim) => -2 + .95 * sm(2.2, 5, d) + 1.05 * clamp((d - 5) / (fim - 5), 0, 1); // o mesmo corte do leito usado em terreno.c

// ── Biomas ── a, d, r: [foto, cor] do chão macio, do chão batido e da rocha. fx: sulcos, brasa na base inimiga, neve ou musgo em cima das pedras, umidade
const TEMA = {
  vale: { rel: [44, .42, .5], a: ['areia', [.92, .66, .46]], d: ['terra', [1.2, .83, .6]], r: ['rocha', [2.5, 1.75, 1.3]], fx: [.5, 1, 0, 0], topo: [.30, .195, .12, .8], pedra: ['#8a6350', '#7a5546', '#946c56'],
    sol: ['#ffdcb4', 2.7], hemi: ['#9dbfca', '#7d5a44', .4], neb: '#a07d63', longe: 420, ceu: [[.60, .34, .19], [.21, .23, .23], [.018, .055, .075], [1, .45, .16], [.75, .42, .26]], mini: ['#8a5638', '#3f2721'] },
  caldeira: { rel: [50, .5, .7], cone: 95, a: ['terra', [.135, .155, .19]], d: ['areia', [.046, .053, .068]], r: ['rocha', [.46, .42, .42]], fx: [.7, 1, 0, 0], topo: [.055, .045, .042, .6], pedra: ['#4a4242', '#3b3536', '#544946'],
    sol: ['#ffcfa6', 2.5], hemi: ['#8f8fa6', '#7a3218', .5], neb: '#4c302a', longe: 360, ceu: [[.46, .15, .055], [.13, .075, .07], [.022, .022, .032], [1.1, .30, .07], [.42, .14, .07]], mini: ['#4a3630', '#1d1614'] },
  geleira: { rel: [56, .5, .9], a: ['neve', [.86, .93, 1.02]], d: ['neve', [.52, .62, .74]], r: ['rocha', [1.5, 1.72, 1.95]], fx: [.25, 0, 1, 0], topo: [.72, .79, .88, 1], pedra: ['#6d7782', '#5d6873', '#7b858e'],
    sol: ['#ffe9d2', 2.3], hemi: ['#a9cdf0', '#8fa3b8', .55], neb: '#a9b9c8', longe: 380, ceu: [[.62, .60, .60], [.34, .46, .58], [.06, .15, .28], [1, .62, .36], [.86, .84, .86]], mini: ['#c3d2de', '#5a6672'] },
  pantano: { rel: [36, .45, .5], a: ['musgo', [.44, .86, .42]], d: ['lama', [.30, .29, .22]], r: ['rocha', [.62, .70, .50]], fx: [.6, 0, 1, .8], topo: [.05, .11, .025, 1], pedra: ['#6b6a58', '#5c5e4d', '#767462'],
    sol: ['#fff0cf', 2.3], hemi: ['#a6cdc0', '#4a5f35', .6], neb: '#7c9a8c', longe: 320, ceu: [[.52, .50, .32], [.26, .36, .33], [.05, .13, .15], [1, .72, .30], [.70, .68, .54]], mini: ['#4f5f34', '#2b3022'] } };

// ── Relevo: roda o WebAssembly fora da linha principal, para a tela não travar ──
async function roda(b64, p, e) {
  const w = (await WebAssembly.instantiate(Uint8Array.from(atob(b64), c => c.charCodeAt(0)))).instance.exports, M = w.memory.buffer;
  new Float32Array(M, w.param(), 32).set(p); new Float32Array(M, w.entrada(), 8192).set(e); w.fora(); w.dentro(); w.leito();
  return { h: new Float32Array(M, w.altDentro(), 1048576).slice(), f: new Float32Array(M, w.altFora(), 262144).slice(), a: new Uint8Array(M, w.pixA(), 4194304).slice(), b: new Uint8Array(M, w.pixB(), 4194304).slice() };
}
const feitos = {};
function gera(i) {
  if (feitos[i]) return feitos[i]; const T = FV.MAPAS[i], t = TEMA[T.id];
  const p = [i + 1, t.rel[0], t.rel[1], T.rioLava ? 1 : 0, FV.RIO_CHEIO, t.cone || 0, T.ROCKS.length, T.LAGOS.length, T.LAVA.length, T.RIO.length, ...T.BASE[0], t.rel[2]], e = [...T.ROCKS, ...T.LAGOS, ...T.LAVA].flatMap(o => o.slice(0, 3)).concat(T.RIO.flat());
  return feitos[i] = new Promise(ok => {
    const aqui = () => ok(roda(FVW, p, e)); let w; try { w = new Worker(URL.createObjectURL(new Blob([roda + ';onmessage=async e=>{const d=await roda(...e.data);postMessage(d,[d.h.buffer,d.f.buffer,d.a.buffer,d.b.buffer])}'], { type: 'text/javascript' }))); } catch (_) { return aqui(); }
    w.onmessage = ev => { ok(ev.data); w.terminate(); }; w.onerror = () => { w.terminate(); aqui(); }; w.postMessage([FVW, p, e]);
  });
}

// ── Chão ──
Object.assign(U, { tH: { value: null }, kA: { value: V() }, kD: { value: V() }, kR: { value: V() }, uFx: { value: new THREE.Vector4() }, uB1: { value: new THREE.Vector2() } });
const LUZ = 'vec3(1.,.26,.045)*(.86+.14*sin(uT*1.9+w.x*.13)*sin(uT*1.3+w.y*.17))'; // cor e tremor da luz que a lava joga em volta
const chaoM = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }); chaoM.customProgramCacheKey = () => 'fvchao2';
chaoM.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW,vNw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;vNw=normal;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW,vNw;uniform float uT,uAg,uMo;uniform vec3 kA,kD,kR;uniform vec4 uFx;uniform vec2 uB1;uniform sampler2D tN,tP,tS,tW,tH,aC,aN,dC,dN,rC,rN,fC,fN;').replace('void main() {', `float gH(vec2 w,float ar,float rk){vec3 b=texture2D(tN,w*.047+ar*.12).rgb,e=texture2D(tN,w*.31).rgb;float rip=sin((w.x*.8+w.y*1.7)+ar*26.+b.r*5.)*.5+.5;return mix(rip*.07*(1.-uFx.w)+e.r*.16,smoothstep(0.,.3,b.b)*.15+e.r*.3,rk)+e.g*.025;}
    float lu(vec3 c){return dot(c,vec3(.33));}
    void main() {`)
    .replace('#include <lights_fragment_begin>', FVM.NUVEM('vW.xz')).replace('#include <color_fragment>', `vec2 w=vW.xz;float D=length(vViewPosition);vec3 a=texture2D(tN,w*.011).rgb,b=texture2D(tN,w*.047+a.r*.12).rgb;
      vec2 su=(w+130.)/260.,st=(w+140.)/280.;vec2 e1=step(vec2(0.),st)*step(st,vec2(1.)),e2=step(vec2(0.),su)*step(su,vec2(1.));float den=e1.x*e1.y;
      vec3 sp=texture2D(tS,su).rgb*e2.x*e2.y;vec4 tw=texture2D(tW,st)*den,th=mix(vec4(.5,.5,1.,0.),texture2D(tH,st),den);
      vec3 gN=normalize(vNw);{vec2 g=th.xy*2.-1.;gN=normalize(mix(gN,vec3(g.x,sqrt(max(.04,1.-dot(g,g))),g.y),den));}
      float sl=1.-gN.y,cav=1.-th.z;
      vec2 u1=w*.21,u2=mat2(.8,.6,-.6,.8)*w*.061+.37;float mx1=smoothstep(.35,.65,b.r)*.5+.25+.25*smoothstep(20.,80.,D);
      vec3 sc=mix(texture2D(aC,u1).rgb,texture2D(aC,u2).rgb,mx1),dc=mix(texture2D(dC,u1*.9).rgb,texture2D(dC,u2).rgb,mx1),rc=mix(texture2D(rC,w*.12).rgb,texture2D(rC,u2*.7).rgb,mx1),fc=texture2D(fC,w*.22).rgb;
      vec3 sn=mix(texture2D(aN,u1).rgb,texture2D(aN,u2).rgb,mx1),dn=mix(texture2D(dN,u1*.9).rgb,texture2D(dN,u2).rgb,mx1),rn=mix(texture2D(rN,w*.12).rgb,texture2D(rN,u2*.7).rgb,mx1),fn=texture2D(fN,w*.22).rgb;
      vec3 rx=texture2D(rC,vW.zy*.05).rgb,rz=texture2D(rC,vW.xy*.05).rgb;rc=mix(rc,mix(rx,rz,smoothstep(-.15,.15,abs(gN.z)-abs(gN.x))),smoothstep(.12,.34,sl)); /* encosta íngreme: a rocha é projetada de lado para não esticar */
      float mud=tw.a*uFx.x,kd=smoothstep(-.10,.12,(a.r*.6+b.r*.5-.56)+(lu(dc)-.42)*.6+mud*.55+cav*.45),kr=smoothstep(.0,.16,(a.r*.75+b.g*.1+sp.b*.35-.70)+(lu(rc)-.3)*.9+sl*2.6);kr*=1.-.9*smoothstep(.0,.08,tw.b-.02)*(1.-tw.g); /* barranco do rio é terra, não pedra */
      sc*=sc;dc*=dc;rc*=rc;fc*=fc;vec3 col=mix(sc*kA,dc*kD,kd);col=mix(col,lu(rc)*kR*mix(1.,.62+.7*texture2D(tN,vec2(w.x*.006,vW.y*.045+a.r*.2)).r,smoothstep(.1,.3,sl)),kr);vec3 nt=mix(mix(sn,dn,kd),rn,kr);col*=.78+.44*a.r;
      float nv=uFx.z*smoothstep(.34,.12,sl+(b.r-.5)*.16)*smoothstep(-.1,.25,vW.y-2.+a.r*3.);col=mix(col,sc*kA,nv*kr); /* neve e musgo cobrem a rocha onde ela é plana */
      col*=mix(vec3(1.),vec3(.40,.42,.47),smoothstep(.02,.55,cav));col*=1.+.35*smoothstep(.03,.0,cav)*(1.-uFx.z*.8)*smoothstep(.02,.10,sl);
      vec3 pn=texture2D(tP,w*.085).rgb;float pe=smoothstep(.35,.65,sp.r),dust=smoothstep(.42,.72,b.r)*.75;vec3 pc=fc*(.6+.5*pn.g)*(.45+.6*smoothstep(.1,.5,pn.r))*vec3(.8,.78,.76);float hz=step(.1,sp.r)*pe*(1.-smoothstep(.8,.97,sp.r));pc=mix(pc,mix(vec3(.34,.21,.045),vec3(.03),step(.5,fract((w.x+w.y)*.7))),hz*.6);
      pc=mix(pc,col,dust);col=mix(col,pc,pe);nt=mix(nt,fn,pe*(1.-dust));col*=1.-.68*sp.b;col=mix(col,vec3(.014,.012,.011),sp.g*.85*(.4+.8*nt.b));
      float qt=tw.g,mol=max(tw.r,uFx.w*.6*smoothstep(.35,.8,mud+cav*.5)*(1.-kr));col=mix(col,col*vec3(.40,.37,.33),mol*.75);float vz=smoothstep(.0,.1,tw.b-.04)*(1.-qt)*(1.-tw.r*.6)*(1.-uFx.z*(1.-uFx.w)),lama=max(smoothstep(.44,.62,tw.b),smoothstep(.12,.3,tw.b)*tw.r)*(1.-qt);col=mix(col,col*vec3(.78,.80,.72),vz*.7);col=mix(col,mix(vec3(.085,.066,.05),vec3(.10,.17,.21),uFx.z*(1.-uFx.w))*(.6+.8*b.r),lama*.8);
      float mo=vz*smoothstep(.3,-.05,vW.y-uMo-(b.r-.5)*.3);col*=1.-.52*mo;float sub=uAg-vW.y;if(sub>0.&&vz>.0){vec2 cw=w*.13;float ca=texture2D(tN,cw+vec2(uT*.012,uT*.017)).b+texture2D(tN,cw*1.31-vec2(uT*.015,uT*.009)).b;col*=1.+1.1*(1.-smoothstep(.0,.34,ca))*exp(-sub*2.2);}
      float bs=smoothstep(.30,.55,qt+(b.r-.5)*.55+(lu(rc)-.3)*.8);col=mix(col,vec3(.004)+lu(rc)*vec3(.135,.115,.11),bs);nt=mix(nt,rn,bs); /* perto da lava o chão é basalto escuro */
      float lvM=max((1.-smoothstep(9.,30.,length(w-uB1)))*uFx.y,smoothstep(.55,1.,qt)),lvC=(1.-smoothstep(.010,.05,texture2D(tN,w*.031+.17+(b.rg-.5)*.09).b))*smoothstep(.25,.55,a.g+b.r*.3)*lvM*(1.-pe);col=mix(col,col*vec3(.38,.27,.23),lvM*.45);col*=1.-lvC*.85;
      diffuseColor.rgb=col;float fvRo=mix(clamp(nt.b*.5+.48-uFx.z*(1.-uFx.w)*(1.-kr)*.12,.35,1.),mix(.58,.92,smoothstep(.04,.2,sl)),max(max(mol*.22,lama*.35),mo*.85));
      vec2 gd=(nt.xy*2.-1.)*vec2(-1.,1.)*1.15*(1.-.6*smoothstep(50.,180.,D));float ep=.05+D*.0016;float h0=gH(w,a.r,kr);gd+=vec2(gH(w+vec2(ep,0.),a.r,kr)-h0,gH(w+vec2(0.,ep),a.r,kr)-h0)/ep*.35*(1.-pe)*(1.-smoothstep(40.,120.,D));float irr=th.a*th.a*4.;`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(2.6,.5,.05)*lvC*(.75+.25*sin(uT*1.7+w.x*.4+w.y*.3))+(col*3.2+.012)*irr*${LUZ}*(1.-gd.x*.12);`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=fvRo;')
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(mat3(viewMatrix)*vec3(gN.x-gd.x,gN.y,gN.z-gd.y));')
    .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse*=mix(.35,1.,th.z);reflectedLight.indirectSpecular*=th.z;'); };

// Marcas no chão: R concreto, G queimado, B sombra de contato
const NS = 2048, sc = document.createElement('canvas'); sc.width = sc.height = NS; const sx = sc.getContext('2d'), ks = NS / 260, px = v => (v + 130) * ks, splat = new THREE.CanvasTexture(sc); splat.flipY = false; splat.anisotropy = 8; U.tS.value = splat;
const blob = (x, z, r, c, a = 1, i = .35) => { const g = sx.createRadialGradient(px(x), px(z), r * ks * i, px(x), px(z), r * ks); g.addColorStop(0, `rgba(${c},${a})`); g.addColorStop(1, `rgba(${c},0)`); sx.globalCompositeOperation = 'lighter'; sx.fillStyle = g; sx.fillRect(px(x) - r * ks, px(z) - r * ks, 2 * r * ks, 2 * r * ks); splat.needsUpdate = true; };
let pads = new Set();
const pad = (id, x, z, r) => { if (pads.has(id)) return; pads.add(id); sx.globalCompositeOperation = 'lighter'; sx.fillStyle = 'rgb(255,0,0)'; const q = r * 1.28 * ks; sx.beginPath(); for (let i = 0; i < 8; i++) { const a = i * PI / 4 + PI / 8; sx[i ? 'lineTo' : 'moveTo'](px(x) + Math.cos(a) * q, px(z) + Math.sin(a) * q); } sx.fill(); blob(x, z, r * 1.35, '0,0,255', .75, .7); };
const scorch = (x, z, r) => blob(x, z, r, '0,255,0', .55, .05);
function limpa(T) { // recomeça as marcas: sombra das pedras e minas, e placas de concreto em volta da base 0
  pads = new Set(); sx.globalCompositeOperation = 'source-over'; sx.fillStyle = '#000'; sx.fillRect(0, 0, NS, NS); for (const [x, z, r] of T.ROCKS) blob(x, z, r * 1.55, '0,0,255', .95, .6); for (const n of T.NODES) blob(n[0], n[1], 3, '0,0,255', .6);
  const [bx, bz] = T.BASE[0]; sx.globalCompositeOperation = 'lighter'; sx.fillStyle = 'rgb(255,0,0)'; for (let i = 0; i < 10; i++) { const a = i * .68 + rnd() * .3 + 2.1, d = 8.5 + rnd() * 9, w = (2.5 + rnd() * 4) * ks, h = (2 + rnd() * 3) * ks; sx.save(); sx.translate(px(bx + Math.cos(a) * d), px(bz + Math.sin(a) * d)); sx.rotate(a); sx.fillRect(-w / 2, -h / 2, w, h); sx.restore(); } splat.needsUpdate = true;
}
const le = (h, n, e, x, z) => { const c = 2 * e / n, u = clamp((x + e) / c - .5, 0, n - 1.001), v = clamp((z + e) / c - .5, 0, n - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * n + i; return (h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + n] * (1 - a) + h[k + n + 1] * a) * b; };
// Grade em blocos: só desenha o que a câmera vê. fino: malha completa no gráfico alto, metade nos outros
function grade(n, cel, alt, fora, blocos) {
  const m = n + 1, p = new Float32Array(m * m * 3), q = new Float32Array(m * m * 3), o = n * cel / 2, g = [], e = cel;
  for (let j = 0, k = 0; j < m; j++) for (let i = 0; i < m; i++, k += 3) { const x = i * cel - o, z = j * cel - o, gx = (alt(x + e, z) - alt(x - e, z)) / (2 * e), gz = (alt(x, z + e) - alt(x, z - e)) / (2 * e), l = 1 / Math.hypot(gx, 1, gz); p[k] = x; p[k + 1] = alt(x, z) - (fora && Math.max(Math.abs(x), Math.abs(z)) < ED ? .6 : 0); p[k + 2] = z; q[k] = -gx * l; q[k + 1] = l; q[k + 2] = -gz * l; }
  const A = new THREE.BufferAttribute(p, 3), B = new THREE.BufferAttribute(q, 3), t = n / blocos;
  for (let bj = 0; bj < blocos; bj++) for (let bi = 0; bi < blocos; bi++) {
    const ix = d => { const r = []; for (let j = bj * t; j < (bj + 1) * t; j += d) for (let i = bi * t; i < (bi + 1) * t; i += d) { if (fora && Math.max(Math.abs((i + .5) * cel - o), Math.abs((j + .5) * cel - o)) < ED - 2) continue; const a = j * m + i, b = a + d, c = a + d * m, f = c + d; (i / d + j / d) & 1 ? r.push(a, c, b, b, c, f) : r.push(a, c, f, a, f, b); } return r; };
    const i1 = ix(1); if (!i1.length) continue; const G = new THREE.BufferGeometry(); G.setAttribute('position', A); G.setAttribute('normal', B); const lod = [new THREE.BufferAttribute(new Uint32Array(fora ? i1 : ix(2)), 1), new THREE.BufferAttribute(new Uint32Array(i1), 1)]; G.setIndex(lod[1]);
    G.boundingSphere = new THREE.Sphere(V((bi + .5) * t * cel - o, 8, (bj + .5) * t * cel - o), t * cel * .72 + (fora ? 60 : 6)); const M = new THREE.Mesh(G, chaoM); M.receiveShadow = true; M.lod = lod; g.push(M);
  } return g;
}

// ── Lava ── crosta rachada que anda com a correnteza; as frestas mostram o miolo derretido. Valores acima de 1 acendem o brilho da tela.
function lavaMat(rio, uL) {
  const m = new THREE.MeshStandardMaterial({ roughness: .8, metalness: 0, transparent: true, envMapIntensity: .7 }); m.customProgramCacheKey = () => rio ? 'fvlavar' : 'fvlavap';
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U, { uL, lC: { value: foto('lava_c') }, lN: { value: foto('lava_n') } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aU,aS;attribute vec2 aN;uniform float uL,uLv,uCr;varying float vU,vY;varying vec2 vF,vP;')
      .replace('#include <begin_vertex>', rio ? `#include <begin_vertex>\nfloat Wd=${(FV.RIO_CHEIO + 5).toFixed(1)};transformed.xz+=aN*aU*Wd;transformed.y=uLv+uCr*(1.-smoothstep(11.,21.,abs(aU*Wd)));vU=aU*Wd;vF=vec2(aU*Wd,aS);vP=transformed.xz;vY=transformed.y;` : '#include <begin_vertex>\nvU=0.;vP=(modelMatrix*vec4(position,1.)).xz;vF=vP;vY=' + YL.toFixed(2) + ';');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uT,uL;uniform sampler2D tN,tW,lC,lN;varying float vU,vY;varying vec2 vF,vP;')
      .replace('void main() {', BUMP + `
      vec3 brasa(float t){t=clamp(t,0.,1.15);return vec3(4.2*smoothstep(.02,.8,t)*(.2+.8*t),1.15*t*t*t*(.3+.7*t),.12*t*t*t*t*t);}
      /* x: temperatura, y: altura da crosta, z: brilho da foto */
      vec3 crosta(vec2 p,float ab,out vec3 cor,out vec2 nn){vec2 g1=mat2(.8,.6,-.6,.8)*p,g2=mat2(.28,.96,-.96,.28)*p;vec2 n=vec2(texture2D(tN,g1*.021).r,texture2D(tN,g2*.021+.4).r)-.5,n2=vec2(texture2D(tN,g2*.07).r,texture2D(tN,g1*.07+.7).r)-.5;float g=texture2D(tN,g1*.013+.6).r;
        vec2 q=g1*.021+n*.10+n2*.018;float f1=texture2D(tN,q).b,f2=texture2D(tN,mat2(.6,.8,-.8,.6)*q*2.7+.31).b,f3=texture2D(tN,q*6.3+.7).b;
        float larg=mix(.13,.8,ab)*(.6+.8*g),pl=smoothstep(larg*.35,larg,f1),pq=smoothstep(.015,mix(.10,.55,ab),f2);
        vec2 r=g1*.10+n*.22;vec4 c=texture2D(lC,r);vec3 l=texture2D(lN,r).rgb;cor=c.rgb*c.rgb;nn=l.xy*2.-1.;
        float t=(1.-pl)*(.60+.34*g)+pl*(1.-pq)*(.36+.34*ab)+l.z*mix(.05,.55,ab*ab)*(.4+g);t+=pl*(1.-smoothstep(.0,.05,f3))*.14*(.2+ab);
        return vec3(t,pl*(.6+.4*pq)+(l.x+l.y-1.)*.10-(1.-smoothstep(0.,.10,f3))*.10*pl,l.z);}
      void main() {`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 st=(vP+140.)/280.;float gy=-texture2D(tW,st).b*${PF.toFixed(2)};${rio ? `float dd=abs(vU);if(st.x<0.||st.y<0.||st.x>1.||st.y>1.)gy=-2.+.95*smoothstep(2.2,5.,dd)+1.05*clamp((dd-5.)/${(FV.RIO_CHEIO - 4).toFixed(1)},0.,1.);` : ''}
        float dp=vY-gy;if(dp<=0.)discard;float D=length(vViewPosition);vec3 gr=texture2D(tN,vP*.013+uT*.0011).rgb;
        ${rio ? `float ve=(1.6+uL*3.)*(1.-.72*smoothstep(0.,${'mix(4.4,17.,uL)'},dd));vec2 vel=vec2((gr.r-.5)*.8,ve);` : 'vec2 vel=vec2(gr.r-.5,gr.g-.5)*1.3+vec2(.12,.08);'}
        float ab=clamp(smoothstep(.50,.70,gr.r)*.8+${rio ? 'smoothstep(3.2,.4,dd)*.35+uL*.42' : '.05'},0.,1.)*smoothstep(.1,.8,dp),ph=uT*.085,a0=fract(ph),a1=fract(ph+.5),wb=abs(a0*2.-1.);
        vec3 c0,c1;vec2 n0,n1;vec3 k0=crosta(vF-vel*a0*5.,ab,c0,n0),k1=crosta(vF+vec2(3.7,9.1)-vel*a1*5.,ab,c1,n1),K=mix(k0,k1,wb);vec3 fo=mix(c0,c1,wb);vec2 nn=mix(n0,n1,wb);
        float bd=smoothstep(.0,.42,dp+(gr.g-.5)*.12),fi=smoothstep(.015,.05,dp)*(1.-smoothstep(.06,.17,dp))*smoothstep(.35,.6,texture2D(tN,vP*.09+uT*.004).r); /* margem: crosta fria e um fio aceso rente à rocha */
        float tp=K.x*mix(.22,1.,bd)*(.93+.07*sin(uT*1.7+gr.r*30.));tp=max(tp,fi*.72);${rio ? 'tp+=uL*.10*K.y*(.4+gr.g)*bd;' : ''}float hL=K.y*bd;
        diffuseColor.rgb=(vec3(.010,.009,.010)+dot(fo,vec3(.33))*vec3(.052,.047,.048))*(.5+.6*K.y);diffuseColor.a=smoothstep(.0,.03,dp);vec3 lv=brasa(tp);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.42,.86,smoothstep(.2,.9,K.y));')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(mat3(viewMatrix)*normalize(vec3(-nn.x*.55,1.,nn.y*.55)));{float ob=clamp(dot(normal,normalize(vViewPosition))*2.4-.25,0.,1.);normal=fvB(normal,hL*.16,ob*(1.-smoothstep(40.,120.,D)));}')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=lv;'); };
  return m;
}
// ── Água ── a superfície do rio é uma fita ao longo do leito; largura e altura vêm do nível (uL). A cor vem da profundidade; na cheia fica barrenta e rápida.
function aguaMat(lago, uL) {
  const m = new THREE.MeshStandardMaterial({ roughness: .1, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 1.6 }); m.customProgramCacheKey = () => lago ? 'fvlago' : 'fvrio';
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U, { uL });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aU,aS;attribute vec2 aN;uniform float uL,uAg,uCr;varying float vU,vY;varying vec2 vF,vP;')
      .replace('#include <begin_vertex>', lago ? '#include <begin_vertex>\nvU=0.;vP=(modelMatrix*vec4(position,1.)).xz;vF=vP;vY=-.32;'
        : `#include <begin_vertex>\nfloat Wd=${(FV.RIO_CHEIO + 5).toFixed(1)};transformed.xz+=aN*aU*Wd;transformed.y=uAg+uCr*(1.-smoothstep(11.,21.,abs(aU*Wd)));vU=aU*Wd;vF=vec2(aU*Wd,aS);vP=transformed.xz;vY=transformed.y;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uT,uL;uniform sampler2D tN,tW;varying float vU,vY;varying vec2 vF,vP;float oH(vec2 p,float t){return texture2D(tN,p*.028-vec2(0.,t*.028)).r*1.1+texture2D(tN,p*.083+vec2(.31,.17)-vec2(t*.012,t*.083)).r*.5+texture2D(tN,mat2(.8,.6,-.6,.8)*p*.21-vec2(-t*.03,t*.16)).r*.17;}')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float fl=uT*(${lago ? '.12' : '.7+uL*2.6'});vec2 su=(vP+140.)/280.;float dd=abs(vU);
        float gy=-texture2D(tW,su).b*${PF.toFixed(2)};${lago ? '' : `if(su.x<0.||su.y<0.||su.x>1.||su.y>1.)gy=-2.+.95*smoothstep(2.2,5.,dd)+1.05*clamp((dd-5.)/${(FV.RIO_CHEIO - 4).toFixed(1)},0.,1.);`}
        float dp=vY-gy;if(dp<=0.)discard;float D=length(vViewPosition);
        float n1=texture2D(tN,vF*.19-vec2(0.,fl*.19)).g,n2=texture2D(tN,vF*vec2(.10,.026)-vec2(0.,fl*.026)).r,n3=texture2D(tN,vF*.052-vec2(0.,fl*.052)).r;
        float onda=.05+.035*sin(uT*1.3+n3*14.),fo=smoothstep(onda+.07,onda-.03,dp)*smoothstep(.42,.62,n1)*(.35+.45*uL);
        fo+=uL*smoothstep(.54,.74,n2*.62+n3*.2+n1*.22)*smoothstep(.40,.66,n1)*.34;fo=clamp(fo,0.,.8);
        float bar=${lago ? '0.' : 'smoothstep(.1,.7,uL)'};diffuseColor.rgb=mix(mix(vec3(.020,.042,.036),vec3(.005,.018,.020),smoothstep(.3,1.4,dp)),mix(vec3(.115,.080,.048),vec3(.058,.042,.027),smoothstep(.1,1.2,dp))*(.7+.6*n3),bar);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.50,.44,.36),fo);float cob=max(1.-exp(-dp*mix(1.9,5.5,bar)),fo);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(.09,.2,smoothstep(20.,110.,D)),.7,fo);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float e=.12+D*.002;float h0=oH(vF,fl);vec2 rp=vec2(oH(vF+vec2(e,0.),fl)-h0,oH(vF+vec2(0.,e),fl)-h0)/e*(${lago ? '.35' : '.5+uL*.25'})*(1.-.45*smoothstep(40.,140.,D));
        normal=normalize(mat3(viewMatrix)*normalize(vec3(-rp.x,1.,-rp.y)));float fr=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),5.);
        diffuseColor.a=clamp(max(cob,.05+.9*fr),0.,.97)*smoothstep(0.,.05,dp);`); };
  return m;
}
// Lago congelado: gelo escuro e rachado que reflete o céu, com neve soprada na margem
function geloMat() {
  const m = new THREE.MeshStandardMaterial({ roughness: .1, metalness: 0, transparent: true, envMapIntensity: .8 }); m.customProgramCacheKey = () => 'fvgelo';
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U, { gC: { value: foto('gelo_c') }, gN: { value: foto('gelo_n') } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=(modelMatrix*vec4(position,1.)).xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tN,tW,gC,gN;varying vec2 vP;')
      .replace('#include <color_fragment>', `float dp=-.32+texture2D(tW,(vP+140.)/280.).b*${PF.toFixed(2)};if(dp<=0.)discard;vec3 n=texture2D(tN,vP*.05).rgb;vec3 g=texture2D(gC,vP*.10).rgb,g2=texture2D(gC,vP*.043+.3+normalize(vViewPosition).xy*.012).rgb,q=texture2D(gN,vP*.10).rgb;
        vec3 c=g*g*vec3(.95,1.1,1.15)+g2*g2*vec3(.25,.42,.5);float ne=max(smoothstep(.34,.05,dp+(n.r-.5)*.5),smoothstep(.64,.80,n.r+n.g*.12)*.6);c=c*vec3(.55,.85,1.)+vec3(.006,.022,.034);diffuseColor.rgb=mix(c,vec3(.66,.74,.84),ne);diffuseColor.a=smoothstep(0.,.04,dp);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.16+q.b*.4,.8,ne);').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nvec2 k=(q.xy*2.-1.)*.5*(1.-ne);normal=normalize(mat3(viewMatrix)*normalize(vec3(-k.x,1.,k.y)));'); };
  return m;
}

// ── Vegetação ── folhas finas de verdade, que balançam com o vento
const capimM = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .85, metalness: 0 }); capimM.customProgramCacheKey = () => 'fvcapim';
capimM.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', `#include <begin_vertex>
  #ifdef USE_INSTANCING
  vec2 cw=instanceMatrix[3].xz;float cv=sin(uT*1.7+cw.x*.21+cw.y*.13)*.6+sin(uT*4.3+cw.x*1.7+position.x*3.)*.25;transformed.xz+=vec2(.8,.35)*(cv+.35)*min(position.y*position.y*.28,.22);
  #endif`); };
const pinta = (p, c, n) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g; };
function capim(n, alt, larg, base, ponta) {
  const p = [], c = [], q0 = [], a = lin(base), b = lin(ponta);
  for (let i = 0; i < n; i++) { const t = i * 2.4 + rnd(), r = Math.sqrt(rnd()) * .28, x = Math.cos(t) * r, z = Math.sin(t) * r, h = alt * (.55 + rnd() * .6), k = .15 + rnd() * .45, dx = Math.cos(t) * k * h, dz = Math.sin(t) * k * h, wx = -Math.sin(t + .6) * larg, wz = Math.cos(t + .6) * larg, q = [[x - wx, 0, z - wz, 0], [x + wx, 0, z + wz, 0], [x + dx * .35 - wx * .7, h * .6, z + dz * .35 - wz * .7, .5], [x + dx * .35 + wx * .7, h * .6, z + dz * .35 + wz * .7, .5], [x + dx, h, z + dz, 1]], f = .75 + rnd() * .5;
    for (const j of [0, 1, 2, 1, 3, 2, 2, 3, 4]) { const v = q[j]; p.push(v[0], v[1], v[2]); q0.push(Math.cos(t) * .35, .9, Math.sin(t) * .35); for (const e of ['r', 'g', 'b']) c.push((a[e] + (b[e] - a[e]) * v[3]) * f); } }
  return pinta(p, c, q0);
}
// Fronde: folha comprida com folíolos dos dois lados, que nasce em (x, y, z) e cai com o próprio peso
function frondes(lista, base, ponta) {
  const p = [], c = [], n = [], a = lin(base), b = lin(ponta);
  for (const [x, y, z, t, comp, sobe] of lista) { const K = 9, ca = Math.cos(t), sa = Math.sin(t), f = .7 + rnd() * .5, em = s => [x + ca * comp * s * (1 - .18 * s), y + sobe * s * comp - comp * .95 * s * s, z + sa * comp * s * (1 - .18 * s)];
    for (let k = 1; k <= K; k++) for (const l of [-1, 1]) { const s = k / K, A = em(s - .5 / K), B = em(s + .35 / K), w = comp * .30 * Math.sin(PI * (.12 + .8 * s)), ox = -sa * l * w + ca * w * .55, oz = ca * l * w + sa * w * .55, q = [[...A, 0], [...B, 0], [(A[0] + B[0]) / 2 + ox, A[1] - w * .42, (A[2] + B[2]) / 2 + oz, 1]]; for (const v of q) { p.push(v[0], v[1], v[2]); n.push(ca * .3, .9, sa * .3); for (const e of ['r', 'g', 'b']) c.push((a[e] + (b[e] - a[e]) * (v[3] * .6 + s * .4)) * f); } } }
  return pinta(p, c, n);
}
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E3 = new THREE.Euler();

// ── Decoração ──
function decora(T, tema, alt, group) {
  const { ROCKS, NODES, BASE } = T, HALF = 130, id = T.id, parts = [], tint = tema.pedra;
  const molhado = (x, z, m = 0) => T.rioPerto(x, z)[0] < 5.5 + m + (T.rioLava ? 3 : 0) || T.LAGOS.some(l => Math.hypot(l[0] - x, l[1] - z) < l[2] + 1.5 + m) || T.LAVA.some(l => Math.hypot(l[0] - x, l[1] - z) < l[2] + 3.5 + m)
    || T.PONTES.some(p => { const dx = x - p.x, dz = z - p.z; return Math.abs(dx * p.tx + dz * p.tz) < p.W + 2 && Math.abs(dz * p.tx - dx * p.tz) < p.L + 3; }); // nada cresce através da ponte
  const solido = (g, m, s = true) => { const o = new THREE.Mesh(g, m); o.castShadow = s; o.receiveShadow = true; group.add(o); return o; };
  ROCKS.forEach(([x, z, r], i) => {
    const alta = id === 'geleira' ? 1.35 : id === 'pantano' ? .8 : 1.12; parts.push([boulder(r, r * alta, r > 3.4 ? 17 : 12, i * 3.1), tint[i % 3], x, -.1, z]);
    if (id === 'caldeira') { const n = r * 3.4 | 0; for (let j = 0; j < n; j++) { const a = j * 2.4 + i, d = Math.sqrt((j + .4) / n) * r * .86, w = r * (.15 + rnd() * .05), h = r * (2.1 - d / r * 1.45) * (.75 + rnd() * .5); parts.push([P.c(w * .96, w, h, 6), tint[(i + j) % 3], x + Math.cos(a) * d, h / 2 - .4, z + Math.sin(a) * d, (rnd() - .5) * .10, rnd(), (rnd() - .5) * .10]); } } // colunas de basalto
    for (let j = 0; j < 7; j++) { const a = rnd() * 6.3, s = r * (.08 + rnd() * .17), qx = x + Math.cos(a) * (r + s * .3), qz = z + Math.sin(a) * (r + s * .3); parts.push([boulder(s, s * .8, 4, j + i * 7), tint[j % 3], qx, alt(qx, qz) - s * .15, qz]); }
  });
  solido(merge(parts, 0), mats.rocha);
  const gr = ROCKS.filter(r => r[2] >= 4);
  const inst = (geo, mat, n, f, onde, sombra, dy = 0) => { const I = new THREE.InstancedMesh(geo, mat, n); for (let i = 0; i < n; i++) { let x, z, k = 0; do { [x, z] = onde ? onde(i) : [(rnd() - .5) * 2 * (HALF + 12), (rnd() - .5) * 2 * (HALF + 12)]; } while (k++ < 60 && !(onde && onde.livre) && (ROCKS.some(r => Math.hypot(r[0] - x, r[1] - z) < r[2] + .5) || NODES.some(r => Math.hypot(r[0] - x, r[1] - z) < r[2] + .5) || (!onde && molhado(x, z)))); const s = f(i); I.setMatrixAt(i, M4.compose(V(x, alt(x, z) + dy * s, z), Q.setFromEuler(E3.set(0, rnd() * 6, 0)), V(s, s * (.8 + rnd() * .4), s))); } I.receiveShadow = true; I.castShadow = sombra ?? mat === mats.rocha; I.frustumCulled = false; group.add(I); return I; };
  const livre = f => { f.livre = 1; return f; }, volta = (d0, d1) => livre(() => { for (;;) { const x = (rnd() - .5) * 2 * (HALF + d1), z = (rnd() - .5) * 2 * (HALF + d1); if (Math.max(Math.abs(x), Math.abs(z)) > HALF + d0 && T.rioPerto(x, z)[0] > 22) return [x, z]; } }), naPedra = livre(i => { const r = gr[i % gr.length], a = i * 2.4, d = r[2] * .35 * (i >= gr.length); return [r[0] + Math.cos(a) * d, r[1] + Math.sin(a) * d]; });
  inst(merge([[boulder(1, .7, 2, 4), tint[1]]]), mats.rocha, 2600, () => .05 + Math.pow(rnd(), 5) * .6);
  inst(merge([[boulder(1, 1.1, 9, 31, 4), tint[0]]], 0), mats.rocha, 90, () => 3 + rnd() * rnd() * 11, volta(8, 130), false, -.1); // blocos nas encostas
  // Capim: moitas no campo, longe das bases, e juncos na várzea
  const campo = (lim, m) => () => { let x, z, k = 0; do { x = (rnd() - .5) * 2 * (HALF + 10); z = (rnd() - .5) * 2 * (HALF + 10); } while (k++ < 80 && (fbm(x * .045 + 30, z * .045 + 30) + rnd() * .16 < lim || BASE.some(b => Math.hypot(b[0] - x, b[1] - z) < 24) || molhado(x, z, m))); return [x, z]; };
  const margem = () => { let x, z, k = 0; do { if (rnd() < (T.rio ? .3 : 1) && T.LAGOS.length) { const l = T.LAGOS[rnd() * T.LAGOS.length | 0], a = rnd() * 6.283, d = l[2] + 1.4 + rnd() * rnd() * 5; x = l[0] + Math.cos(a) * d; z = l[1] + Math.sin(a) * d; } else { const p = T.RIO[1 + (rnd() * (T.RIO.length - 2) | 0)], a = rnd() * 6.283, d = 5.5 + rnd() * rnd() * 16; x = p[0] + Math.cos(a) * d; z = p[1] + Math.sin(a) * d; } } while (k++ < 60 && (molhado(x, z) || T.naPonte(x, z) || Math.max(Math.abs(x), Math.abs(z)) > HALF + 10 || noise(x * .16 + 5, z * .16 + 5) + rnd() * .25 < .5)); return [x, z]; };
  if (id === 'vale' || id === 'caldeira') { // destroços encostados nas rochas grandes, esqueletos além da borda
    const wreck = s => [[P.b(3.2 * s, .7 * s, 1.5 * s, .12, .8, .7), '#3a3d3c', 0, .25 * s, 0, .12, 0, .18], [P.b(1.6 * s, .5 * s, 1.1 * s, .1), '#2b2d2c', -.6 * s, .7 * s, .1 * s, .3, .4, -.2], [P.w(1.4 * s, .5 * s, 1.6 * s, -.6 * s), '#454846', .8 * s, .35 * s, .3 * s, .4, 0, .5], [P.c(.22 * s, .26 * s, 1.8 * s, 10), 'MT', .2 * s, .3 * s, .9 * s, X, .3, 0], [P.c(.3 * s, .34 * s, .4 * s, 12), 'DK', 1.5 * s, .2 * s, -.2 * s, 0, 0, X], [P.b(.5 * s, .06 * s, .9 * s, .02), 'WL', -1.2 * s, .45 * s, -.5 * s, .2], [P.b(1.1 * s, .05 * s, .1 * s, .01), 'TG', .3 * s, .62 * s, -.74 * s, .12, 0, .18]];
    ROCKS.filter(r => r[2] >= 4.5).forEach(([x, z, r]) => { const a = rnd() * 6.283, s = .8 + rnd() * .5, w = solido(merge(wreck(s)), mats.metal); w.position.set(x + Math.cos(a) * r * .95, .1, z + Math.sin(a) * r * .95); w.rotation.y = -a + PI / 2 + (rnd() - .5) * .6; });
    const bone = '#cfc3ad', ribs = [[P.c(.32, .26, 15, 10), bone, 0, 5.6, 0, X]]; for (let i = 0; i < 11; i++) { const z = -6.5 + i * 1.3, R = 5.6 * Math.sin((i + 1.2) / 12.4 * PI); ribs.push([P.t(R, .24, 14, PI), bone, 0, 5.6 - R, z, 0, 0, 0]); } ribs.push([P.s(1.6, 1), bone, 0, 5.2, 8.6], [P.k(.5, 2.6, 6), bone, .9, 5.6, 9.6, 1.2, 0, -.5], [P.k(.5, 2.6, 6), bone, -.9, 5.6, 9.6, 1.2, 0, .5]);
    const sk = merge(ribs); for (const [x, z, ry, s] of [[-HALF - 16, 18, .4, 1.1], [HALF + 14, -30, 2.2, .9], [34, HALF + 18, 1.3, 1.25]]) { const m = solido(sk, mats.metal); m.position.set(x, alt(x, z) - 1.2 * s, z); m.rotation.set(.08, ry, .12); m.scale.setScalar(s); }
  }
  // Caixas e barris junto às bordas
  const junk = []; for (let c = 0; c < 18; c++) { const side = c % 4, t = (rnd() - .5) * (HALF * 2 - 20), o = HALF - 2.5 + rnd() * 5, cx = side < 2 ? (side ? o : -o) : t, cz = side < 2 ? t : (side === 2 ? o : -o); if (ROCKS.some(r => Math.hypot(r[0] - cx, r[1] - cz) < r[2] + 3) || molhado(cx, cz, 6)) continue;
    for (let i = 0; i < 3 + rnd() * 4; i++) { const x = cx + (rnd() - .5) * 3, z = cz + (rnd() - .5) * 3, ry = rnd() * 3, y = alt(x, z) - .04; if (rnd() < .55) { const s = .55 + rnd() * .35; junk.push([P.b(s, s, s, .05), rnd() < .5 ? 'YL' : '#4c5a4f', x, y + s / 2, z, 0, ry]); if (rnd() < .4) junk.push([P.b(s * .8, s * .8, s * .8, .05), '#4c5a4f', x + .1, y + s + s * .4, z, 0, ry + .5]); } else junk.push(rnd() < .3 ? [P.c(.28, .28, .8, 12), '#7a3a26', x, y + .28, z, X, ry] : [P.c(.28, .28, .8, 12), rnd() < .5 ? 'DK' : '#7a3a26', x, y + .4, z]); } }
  if (junk.length) solido(merge(junk, 0), mats.metal);
  // Tronco torto: segmentos que vão afinando. Devolve as peças e a ponta
  const tronco = (h, r, q, cor, n = 7, curva = .5) => { const o = []; let x = 0, y = -.3, z = 0, a = q, t = .08; for (let i = 0; i < n; i++) { const l = h / n, r0 = r * (1 - i / n * .62) * (i ? 1 : 1.35), r1 = r * (1 - (i + 1) / n * .62), dx = Math.sin(t) * Math.cos(a) * l, dz = Math.sin(t) * Math.sin(a) * l, dy = Math.cos(t) * l; const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(dx, dy, dz).normalize())); o.push([P.c(r1, r0, l * 1.12, 9), cor, x + dx / 2, y + dy / 2, z + dz / 2, e.x, e.y, e.z]); x += dx; y += dy; z += dz; a += (rnd() - .5) * 1.2; t = clamp(t + (rnd() - .4) * curva, 0, .7); } return [o, x, y, z]; };
  if (id === 'vale') { inst(capim(13, .55, .022, '#4a3d22', '#b59a5e'), capimM, 3800, () => .6 + rnd() * .9, campo(.55)); inst(capim(15, .85, .024, '#2f3a1c', '#8b8a4a'), capimM, 2000, () => .55 + rnd() * .9, margem); }
  if (id === 'caldeira') { // árvores carbonizadas e cacos de obsidiana
    for (let k = 0; k < 3; k++) { const [t, x, y, z] = tronco(4.6, .24, k * 2, '#171313', 7, .6); for (let j = 0; j < 5; j++) { const a = j * 2.4 + k, s = .35 + j * .13, l = 1.7 - j * .22; t.push([P.c(.02, .07, l, 5), '#171313', x * s + Math.cos(a) * l * .34, y * s + l * .3, z * s + Math.sin(a) * l * .34, Math.sin(a) * .9, 0, -Math.cos(a) * .9]); } inst(merge(t), mats.rocha, 26, () => .7 + rnd() * .7, k ? campo(.5, 2) : volta(2, 40)); }
    const ob = []; for (let j = 0; j < 7; j++) { const a = j * 2.4, h = .5 + rnd() * .9; ob.push([P.k(.12 + rnd() * .1, h, 5), 'OB', Math.cos(a) * .3, h * .4, Math.sin(a) * .3, Math.sin(a) * .5, a, -Math.cos(a) * .5]); } inst(merge(ob), mats.metal, 260, () => .5 + rnd() * rnd() * 1.5, campo(.48, 0), true);
  }
  if (id === 'geleira') { // lanças de gelo nas pedras grandes e na borda, tufos secos furando a neve
    for (let k = 0; k < 3; k++) { const g = []; for (let j = 0; j < 9; j++) { const a = j * 2.4 + k, d = j ? .5 + j * .13 : 0, h = (j ? 2.4 - j * .14 : 4.4) * (.7 + rnd() * .5), w = .24 + rnd() * .22, t = j ? .2 + d * .28 : .06, e = [Math.sin(a) * t, a, -Math.cos(a) * t]; g.push([P.c(w * .8, w, h, 6), 'GE', Math.cos(a) * d, h * .42, Math.sin(a) * d, ...e], [P.k(w * .8, w * 2.6, 6), 'GE', Math.cos(a) * (d + Math.sin(t) * (h * .5 + w * 1.3)), h * .42 + Math.cos(t) * (h * .5 + w * 1.3), Math.sin(a) * (d + Math.sin(t) * (h * .5 + w * 1.3)), ...e]); } const G = merge(g);
      inst(G, mats.metal, gr.length, i => i % 3 === k ? gr[i][2] * .42 : .001, naPedra, true); inst(G, mats.metal, 34, () => 1 + rnd() * 3.4, volta(3, 60), false); }
    inst(capim(9, .5, .02, '#4d4636', '#9a9078'), capimM, 1500, () => .5 + rnd() * .7, campo(.58));
  }
  if (id === 'pantano') { // árvores de fronde nas pedras e na mata em volta, samambaias, capim alto e vitórias-régias
    for (let k = 0; k < 3; k++) { const [t, x, y, z] = tronco(6.4, .42, k * 2.1, '#5b4a34', 9, .34); for (let j = 0; j < 6; j++) { const a = j * 1.05 + k; t.push([P.c(.05, .2, 1.7, 6), '#54452f', Math.cos(a) * .55, .1, Math.sin(a) * .55, Math.sin(a) * 1.0, 0, -Math.cos(a) * 1.0]); } const f = []; for (let j = 0; j < 22; j++) f.push([x, y, z, j * 2.4, 2.6 + rnd() * 1.3, .25 + (j % 4) * .26]);
      const A = merge(t), B = frondes(f, '#2c4a16', '#7f9c3a'), sem = Array.from({ length: 95 }, () => volta(1, 46)()), onde = livre(i => i < gr.length ? naPedra(i) : sem[i - gr.length]), esc = Array.from({ length: gr.length + 95 }, (_, i) => i < gr.length ? (i % 3 === k ? .75 + gr[i][2] * .08 : .001) : .9 + rnd() * .9), I = inst(A, mats.rocha, esc.length, i => esc[i], onde, true), J = new THREE.InstancedMesh(B, capimM, esc.length); J.instanceMatrix = I.instanceMatrix; J.castShadow = J.receiveShadow = true; J.frustumCulled = false; group.add(J); }
    const sf = []; for (let j = 0; j < 11; j++) sf.push([0, .05, 0, j * 2.4, .8 + rnd() * .4, .75 + rnd() * .5]); inst(frondes(sf, '#28451a', '#86a544'), capimM, 900, () => .6 + rnd() * .8, campo(.5));
    inst(capim(15, .6, .022, '#1c3314', '#6f9a3c'), capimM, 11000, () => .5 + rnd() * .9, campo(.40)); inst(capim(15, 1.05, .026, '#2a3b18', '#93a04e'), capimM, 2600, () => .6 + rnd() * .9, margem);
    const vr = []; for (let j = 0; j < 5; j++) { const a = j * 2.4, d = .35 + j * .3, r = .28 + rnd() * .26; vr.push([P.c(r, r * .94, .035, 14), j % 2 ? '#4f7a2c' : '#3f6a28', Math.cos(a) * d, 0, Math.sin(a) * d]); } vr.push([P.k(.12, .2, 7), '#e8b7d2', .2, .1, .1]);
    const I = inst(merge(vr, 0), mats.pele, 110, () => .7 + rnd() * .6, livre(i => { const l = T.LAGOS[i % T.LAGOS.length], a = rnd() * 6.283, d = Math.sqrt(rnd()) * (l[2] - 2.2); return [l[0] + Math.cos(a) * d, l[1] + Math.sin(a) * d]; }), true), o = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Vector3(); for (let i = 0; i < 110; i++) { I.getMatrixAt(i, M4); M4.decompose(o, q, e); o.y = -.31; I.setMatrixAt(i, M4.compose(o, q, e)); }
  }
}
// ── Clima ── neve, cinza com brasas ou pólen: pontos que dão a volta em torno da câmera
function clima(id) {
  const k = { geleira: [2600, [.9, .95, 1], [1.6, -1.5, .7], .055, .8], caldeira: [1100, [.10, .085, .08], [1.1, -.55, .4], .06, .75], pantano: [420, [.75, .85, .35], [.25, .06, .12], .045, .55] }[id]; if (!k) return null;
  const g = new THREE.BufferGeometry(), a = new Float32Array(k[0] * 3); for (let i = 0; i < a.length; i++) a[i] = rnd(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: U.uT, h: { value: 800 }, cor: { value: V(...k[1]) }, vel: { value: V(...k[2]) }, t: { value: k[3] }, o: { value: k[4] }, br: { value: id === 'caldeira' ? 1 : 0 } },
    vertexShader: 'uniform float uT,h,t;uniform vec3 vel;varying float a,q;void main(){vec3 B=vec3(56.,30.,56.);vec3 p=position*B+vel*uT+vec3(sin(uT*.9+position.y*40.),0.,cos(uT*.7+position.x*40.))*.5;vec3 c=cameraPosition+vec3(0.,-6.,0.)-vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2])*22.;p=mod(p-c+B*.5,B)-B*.5+c;vec4 m=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;a=smoothstep(.6,2.5,-m.z)*smoothstep(48.,26.,-m.z)*smoothstep(-.2,.6,p.y);q=fract(position.x*91.7+position.z*37.);gl_PointSize=clamp(t*(.6+q)*h*projectionMatrix[1][1]*.5/max(.5,-m.z),1.2,14.);}',
    fragmentShader: 'uniform vec3 cor;uniform float o,br,uT;varying float a,q;void main(){float d=length(gl_PointCoord-.5);float e=step(.86,q)*br;gl_FragColor=vec4(mix(cor,vec3(5.,1.3,.15)*(.6+.4*sin(uT*5.+q*90.)),e),a*o*smoothstep(.5,.1,d));}' });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 4; return p;
}

// ── Montagem ──
function monta(i, d) {
  const T = FV.MAPAS[i], tema = TEMA[T.id], group = new THREE.Group(), proprios = [], alt0 = (x, z) => Math.max(Math.abs(x), Math.abs(z)) < ED ? le(d.h, N, ED, x, z) : le(d.f, F, EF, x, z);
  const tx = a => { const t = new THREE.DataTexture(a, N, N, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; proprios.push(t); return t; };
  U.tW.value = tx(d.a); U.tH.value = tx(d.b); for (const [k, q] of [['a', 'a'], ['d', 'd'], ['r', 'r']]) { U[k + 'C'].value = foto(tema[q][0] + '_c'); U[k + 'N'].value = foto(tema[q][0] + '_n'); }
  U.kA.value.set(...tema.a[1]); U.kD.value.set(...tema.d[1]); U.kR.value.set(...tema.r[1]); U.uFx.value.set(...tema.fx); U.uTp.value.set(...tema.topo); U.uB1.value.set(...T.BASE[1]); skyMat.uniforms.cH.value.set(...tema.ceu[0]); skyMat.uniforms.cM.value.set(...tema.ceu[1]); skyMat.uniforms.cZ.value.set(...tema.ceu[2]); skyMat.uniforms.cS.value.set(...tema.ceu[3]); skyMat.uniforms.cN.value.set(...tema.ceu[4]);
  limpa(T); const chao = [...grade(512, 2 * ED / 512, alt0, 0, 8), ...grade(260, 3, alt0, 1, 10)]; group.add(...chao);
  // Altura do chão como ele é desenhado: o mesmo triângulo da malha, no detalhe do gráfico atual. Com a altura do relevo puro sobrava um vão sob os pés.
  let passoM = 1; const malha = chao[0].geometry.attributes.position.array, naMalha = (x, z) => {
    if (Math.max(Math.abs(x), Math.abs(z)) >= ED - .01) return alt0(x, z); const c = 2 * ED / 512 * passoM, u = (x + ED) / c, v = (z + ED) / c, i = u | 0, j = v | 0, s = u - i, t = v - j, h = (a, b) => malha[((j + b) * 513 + i + a) * passoM * 3 + 1], b = h(1, 0), q = h(0, 1);
    if ((i + j) & 1) { if (s + t <= 1) { const a = h(0, 0); return a + (b - a) * s + (q - a) * t; } const f = h(1, 1); return f + (q - f) * (1 - s) + (b - f) * (1 - t); }
    const a = h(0, 0), f = h(1, 1); return t > s ? a + (q - a) * t + (f - q) * s : a + (b - a) * s + (f - b) * t; };
  const uL = { value: 0 }, fita = mat => { // fita do rio
    const us = [-1, -.98, -.95, -.9, -.82, -.68, -.45, -.2, 0, .2, .45, .68, .82, .9, .95, .98, 1], R = T.RIO, n = R.length, m = us.length, pos = [], aU = [], aN = [], aS = [], idx = [];
    for (let i = 0; i < n; i++) { const a = R[Math.max(0, i - 1)], b = R[Math.min(n - 1, i + 1)], x = b[0] - a[0], z = b[1] - a[1], l = Math.hypot(x, z); for (const u of us) { pos.push(R[i][0], 0, R[i][1]); aU.push(u); aN.push(-z / l, x / l); aS.push(i * 4); } }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < m - 1; j++) { const p = i * m + j; idx.push(p, p + 1, p + m, p + 1, p + m + 1, p + m); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(aU, 1)); g.setAttribute('aN', new THREE.Float32BufferAttribute(aN, 2)); g.setAttribute('aS', new THREE.Float32BufferAttribute(aS, 1)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((v, k) => k % 3 === 1 ? 1 : 0), 3)); g.setIndex(idx);
    const o = new THREE.Mesh(g, mat); o.frustumCulled = false; o.receiveShadow = true; o.renderOrder = 1; group.add(o); proprios.push(mat); };
  if (T.rio) fita(T.rioLava ? lavaMat(true, uL) : aguaMat(false, uL));
  const poca = (lista, mat, y) => { if (!lista.length) return; proprios.push(mat); for (const [x, z, r] of lista) { const g = new THREE.PlaneGeometry(2 * r + 5, 2 * r + 5); g.rotateX(-X); const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.receiveShadow = true; m.renderOrder = 1; group.add(m); } };
  poca(T.LAGOS, T.id === 'geleira' ? geloMat() : aguaMat(true, uL), -.32); poca(T.LAVA, lavaMat(false, uL), YL);
  if (tema.cone) { const c = new THREE.Mesh(new THREE.CircleGeometry(24, 30), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 1.1, .1) })); c.rotation.x = -X; c.position.set(-235, tema.cone * .62, -235); group.add(c); } // o fundo da cratera do vulcão fica aceso
  // pontes baixas, que a cheia cobre: tabuleiro no meio, rampas longas nas pontas, guarda-corpo e pilares dentro do leito
  const br = [], Hp = .55, Rp = 11, Dk = 22 - Rp, th = Math.atan(Hp / Rp), rl = Math.hypot(Rp, Hp), hp = a => a < Dk ? Hp : Hp * (22 - a) / Rp;
  br.push([P.b(2 * Dk, .4, 6.4, .05), '#4a4f4d', 0, Hp - .2, 0]); for (const z of [-3.2, 3.2]) br.push([P.b(2 * Dk + 8, .7, .32, .05), 'DK', 0, Hp - .62, z]);
  for (const s of [-1, 1]) { br.push([P.b(rl, .4, 6.4, .05), '#4a4f4d', s * (Dk + Rp / 2), Hp / 2 - .2, 0, 0, 0, -s * th]); for (const z of [-3.15, 3.15]) br.push([P.b(rl, .1, .1, .01), 'YL', s * (Dk + Rp / 2), Hp / 2 + .9, z, 0, 0, -s * th]); }
  for (const z of [-3.15, 3.15]) { br.push([P.b(2 * Dk, .12, .12, .02), 'YL', 0, Hp + .9, z]); for (let x = -20.4; x < 21; x += 3.4) br.push([P.b(.16, .9, .16, .02), 'MT', x, hp(Math.abs(x)) + .45, z]); }
  for (let x = -14; x <= 14; x += 7) for (const z of [-2.3, 2.3]) br.push([P.c(.42, .55, 3.8, 10), 'MT', x, -1.65, z], [P.c(.85, 1.1, .5, 10), '#5b5a55', x, x ? -1.05 : -1.9, z]);
  for (let x = -8; x <= 8; x += 4) br.push([P.b(1.6, .02, .14, .005), 'YL', x, Hp + .01, 0]);
  if (T.PONTES.length) { const bg = merge(br); for (const p of T.PONTES) { const m = new THREE.Mesh(bg, mats.metal); m.position.set(p.x, 0, p.z); m.rotation.y = Math.atan2(-p.tx, -p.tz); /* o eixo x local vira o eixo da ponte, de margem a margem */ m.castShadow = m.receiveShadow = true; group.add(m); } }
  // altura visual de quem anda no chão: sobe na ponte, afunda no leito e na lava (a simulação continua plana)
  const alt = (x, z) => { for (const p of T.PONTES) { const dx = x - p.x, dz = z - p.z, c = dx * p.tx + dz * p.tz, a = Math.abs(dz * p.tx - dx * p.tz); if (Math.abs(c) < p.W + .4 && a < p.L) return Math.max(naMalha(x, z), hp(a)); } return naMalha(x, z); };
  decora(T, tema, alt0, group); const cl = clima(T.id); if (cl) { group.add(cl); proprios.push(cl.material); }
  const nos = T.NODES.map((n, i) => { const m = FVM.nodeMesh(n, i); m.position.y = alt0(n[0], n[1]) - .05; group.add(m); return m; });
  // Troncos e galhos arrastados pela enxurrada
  const agua = T.rio && !T.rioLava, NT = 34, tq = new THREE.Quaternion(), te = new THREE.Euler(), tm = new THREE.Matrix4(); let tr = null, corr = 0, molhado = -9;
  if (agua) { tr = new THREE.InstancedMesh(merge([[P.c(.16, .22, 3.2, 8), '#4b3524', 0, 0, 0, X], [P.c(.05, .08, 1.1, 5), '#4b3524', .3, .15, .5, .5, 0, -1], [P.c(.04, .07, .9, 5), '#3d2b1e', -.25, .1, -.7, -.4, 0, 1]], 0), mats.rocha, NT); tr.frustumCulled = false; tr.castShadow = true; tr.visible = false; group.add(tr); }
  const tk = Array.from({ length: NT }, (_, i) => ({ s: i / NT, l: (rnd() - .5) * 22, v: .8 + rnd() * .5, g: rnd() * 6, k: .35 + rnd() * .8 })), comp = T.RIO.length - 2;
  const altura = v => T.rio ? perfil(FV.rioLargura(v), FV.RIO_CHEIO + 1) : -9; U.uAg.value = U.uMo.value = -9; U.uCr.value = 0;
  // na cheia a correnteza fica mais alta no meio do rio e desce até a margem: é essa onda que passa por cima da ponte
  const crista = v => 1.35 * sm(.5, 1, v), agua3 = (v, x, z) => T.rio ? altura(v) + crista(v) * (1 - sm(11, 21, T.rioPerto(x, z)[0])) : -9;
  const nivel = (v, dt = 0) => { if (!T.rio) return; const y = altura(v); const cr = crista(v); uL.value = v; U.uLv.value = y; U.uCr.value = cr; if (!agua) return; U.uAg.value = y; molhado = Math.max(y, molhado - dt * .022); U.uMo.value = molhado; // o chão seca aos poucos depois que a água baixa
    tr.visible = v > .35; if (!tr.visible) return; corr += dt * (1 + v * 5) / 4;
    tk.forEach((o, i) => { const f = (o.s * comp + corr * o.v) % comp, a = f | 0, t = f - a, p = T.RIO[a], q = T.RIO[a + 1], dx = q[0] - p[0], dz = q[1] - p[1], L = Math.hypot(dx, dz), lat = o.l * (.3 + .7 * v) + Math.sin(f * .5 + o.g) * 1.2, k = o.k * sm(.35, .7, v); tq.setFromEuler(te.set(Math.sin(corr * 3 + o.g) * .07, Math.atan2(dx, dz) + Math.sin(f * .35 + o.g) * .7, 0)); tr.setMatrixAt(i, tm.compose(V(p[0] + dx * t - dz / L * lat, y + cr * (1 - sm(11, 21, Math.abs(lat))) + .02 + Math.sin(corr * 4 + o.g) * .05, p[1] + dz * t + dx / L * lat), tq, V(k, k, k))); }); tr.instanceMatrix.needsUpdate = true; };
  const detalhe = q => { passoM = q > 1 ? 1 : 2; for (const m of chao) m.geometry.setIndex(m.lod[q > 1 ? 1 : 0]); chaoM.needsUpdate = true; if (cl) cl.visible = q > 0; };
  const fim = () => { group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); for (const p of proprios) p.dispose(); };
  return { i, T, tema, group, alt, nivel, tona: agua3, nos, detalhe, fim, clima: cl };
}
root.FVM.mapa = { gera, monta, pad, scorch, TEMA };
})(globalThis);
