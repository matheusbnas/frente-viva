/* Frente Viva: materiais, formas básicas, céu, partículas e acabamento da imagem.
   Os modelos das unidades são esculpidos antes, por ferramentas/assa.js, a partir dos arquivos da pasta modelos/.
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
const loading = new THREE.LoadingManager(), TL = new THREE.TextureLoader(loading), FOTOS = {}, photo = n => { if (FOTOS[n]) return FOTOS[n]; const t = FOTOS[n] = TL.load('a/' + n + '.jpg'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
// Névoa com espalhamento do sol: o horizonte clareia na direção da luz
THREE.ShaderChunk.fog_pars_vertex += '\n#ifdef USE_FOG\nvarying vec3 vFogW;\n#endif'; THREE.ShaderChunk.fog_vertex += '\n#ifdef USE_FOG\nvFogW=(vec4(mvPosition.xyz,0.)*viewMatrix).xyz;\n#endif';
THREE.ShaderChunk.fog_pars_fragment += '\n#ifdef USE_FOG\nvarying vec3 vFogW;\n#endif';
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
 float fogFactor=smoothstep(fogNear,fogFar,fogDepth);fogFactor=1.-pow(1.-fogFactor,1.6);float fvS=pow(max(dot(normalize(vFogW),vec3(-.6508,.6074,-.4555)),0.),6.);
 gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor*(1.+vec3(1.1,.75,.45)*fvS),fogFactor);
#endif`;

// ── Materiais ──
// Sombra das nuvens: tapa o sol, não pinta o chão. Passa igual por cima do terreno, das rochas, dos prédios e da tropa.
const NUVEM = w => THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalDirectLightIrradiance( directionalLight, geometry, directLight );', m => m + '\n\t\tdirectLight.color*=1.-.52*smoothstep(.44,.7,texture2D(tN,' + w + '*.0045+vec2(uT*.0035,uT*.002)).r);');
const U = { uT: { value: 0 }, tN: { value: noiseT }, tP: { value: panelT }, tS: { value: null }, tW: { value: null }, tM: { value: photo('metal') }, uAg: { value: -9 }, uMo: { value: -9 }, uLv: { value: -9 }, uCr: { value: 0 }, uTp: { value: new THREE.Vector4(.30, .195, .12, .8) }, aC: { value: null }, aN: { value: null }, dC: { value: null }, dN: { value: null }, rC: { value: photo('rocha_c') }, rN: { value: photo('rocha_n') }, fC: { value: photo('piso_c') }, fN: { value: photo('piso_n') } };
const BUMP = `vec3 fvB(vec3 n,float h,float k){vec3 p=-vViewPosition;vec3 dx=dFdx(p),dy=dFdy(p);vec3 a=cross(dy,n),b=cross(n,dx);float d=dot(dx,a);d*=gl_FrontFacing?1.:-1.;vec3 g=sign(d)*(dFdx(h)*a+dFdy(h)*b)*k;return normalize(abs(d)*n-g);}
vec3 fvT(sampler2D t,vec3 p,vec3 n){vec3 w=pow(abs(n),vec3(5.));w/=w.x+w.y+w.z;return texture2D(t,p.zy).rgb*w.x+texture2D(t,p.xz).rgb*w.y+texture2D(t,p.xy).rgb*w.z;}`;
// O contorno (fvRim) pinta a borda das unidades com a cor da facção para destacar a silhueta vista de cima
function makeMat(kind, fotos) { // 'metal', 'pedra' (Basalto), 'rocha' (cenário) e 'foto' (modelo importado, com imagens próprias)
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 1 }), foto = kind === 'foto', metal = !foto && kind !== 'pedra' && kind !== 'rocha', rocha = kind === 'rocha', GIRA = rocha ? '#ifdef USE_SKINNING' : '#if defined(USE_SKINNING)||defined(USE_INSTANCING)', S = rocha ? '.11' : '.42';
  m.customProgramCacheKey = () => 'fv' + kind;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, fotos);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + (foto ? 'varying vec2 vFo;\n' : '') + 'attribute vec4 aMat;attribute vec3 aDet;varying vec4 vMat;varying vec3 vOP,vON,vDe,vWp;\n' + GIRA + '\nvarying mat3 vSk;\n#endif').replace('#include <begin_vertex>', `#include <begin_vertex>\n${foto ? 'vFo=uv;' : ''}\n#ifdef USE_SKINNING\nvSk=mat3(skinMatrix);\n#endif${rocha ? '' : '\n#ifdef USE_INSTANCING\nvSk=mat3(instanceMatrix);\n#endif'}\nvMat=aMat;vOP=position;vON=normal;vDe=aDet;vec4 wq=vec4(position,1.);\n#ifdef USE_INSTANCING\nwq=instanceMatrix*wq;\n#endif\nvWp=(modelMatrix*wq).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vMat;varying vec3 vOP,vON,vDe,vWp;
${GIRA}
varying mat3 vSk;
#endif
uniform mat3 normalMatrix;uniform float uT;uniform vec4 uTp;uniform sampler2D tN,tH,${foto ? 'iC,iN,iM,iL;uniform vec3 iB;varying vec2 vFo' : metal ? 'tP,tM' : 'rC,rN'};`)
      .replace('void main() {', BUMP + `
vec3 fvN(sampler2D t,vec3 p,vec3 n,float k,out float ro){vec3 w=pow(abs(n),vec3(5.));w/=w.x+w.y+w.z;vec3 x=texture2D(t,p.zy).rgb,y=texture2D(t,p.xz).rgb,z=texture2D(t,p.xy).rgb;ro=x.b*w.x+y.b*w.y+z.b*w.z;x=x*2.-1.;y=y*2.-1.;z=z*2.-1.;return normalize(n+k*(w.x*vec3(0.,x.y,x.x)+w.y*vec3(y.x,0.,-y.y)+w.z*vec3(z.x,z.y,0.)));}
void main() {`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 oN=normalize(vON);float lit=step(.5,vMat.z),ao=vMat.w;vec3 dp=vOP*${rocha ? '1.' : 'vDe.y'};vec3 nz=fvT(tN,dp*${rocha ? '.085' : '.22'},oN);float fvM=vMat.x,fvPo=0.;float fvH=0.,fvR=0.,far=1.-smoothstep(30.,90.,length(vViewPosition));vec3 nObj=oN;
        // Camadas da pintura, de baixo para cima: metal, tinta com chapas, camuflagem do tecido, lascas nas quinas, sujeira nos cantos e poeira por cima
        ${foto ? `vec3 fo=texture2D(iC,vFo).rgb,fm=texture2D(iM,vFo).rgb,fl=texture2D(iL,vFo).rgb;diffuseColor.rgb*=pow(fo,vec3(2.2));ao=fm.r;fvM=fm.b;fvR=fm.g-vMat.y;nObj=normalize(texture2D(iN,vFo).rgb*2.-1.);` : metal ? `float cl=floor(vDe.x+.5),pin=1.-step(.5,cl),tec=step(.5,cl)*step(cl,1.5),bor=step(1.5,cl)*step(cl,2.5),cru=step(2.5,cl)*step(cl,3.5),vid=step(3.5,cl),gra=1.-step(1.5,vDe.y),ed=vDe.z,nl=1.-lit;
          vec3 mt=fvT(tM,dp*.35,oN),m2=fvT(tM,dp*1.3,oN),pn=mix(vec3(.78,.5,0.),fvT(tP,vOP*.24,oN),gra*(pin+cru*.4));fvH=pn.r*.011*far;
          diffuseColor.rgb*=mix(1.,mix(1.,(.75+.3*pn.g)*(.55+.5*smoothstep(.1,.55,pn.r)),pin)*(.8+.4*mt.r),nl*(1.-vid));
          if(tec>.5){vec3 q=vOP*vec3(1.,.8,1.)*mix(3.2,1.,step(8.,vDe.y));float a=fvT(tN,q*.55+.3,oN).r,b=fvT(tN,q*.8+.7,oN).r;vec3 cam=vec3(.92,.88,.78);cam=mix(cam,vec3(.50,.56,.44),smoothstep(.47,.49,a));cam=mix(cam,vec3(.26,.24,.20),smoothstep(.56,.58,b));diffuseColor.rgb*=cam*1.5;float tr=fvT(tN,vOP*7.,oN).g;fvH+=tr*.0011*far;diffuseColor.rgb*=.72+.5*tr;}
          fvH+=bor*fvT(tN,vOP*16.,oN).g*.00035*far;if(cru>.5)fvR+=(texture2D(tN,vec2(dp.z*.12,(dp.x+dp.y)*2.6)).g-.5)*.5;
          float las=pin*nl*mix(1.,.55,step(8.,vDe.y))*smoothstep(.62,mix(.70,.80,step(8.,vDe.y)),max(ed,0.)*.34+m2.g*.42+nz.r*.24);float scr=pin*smoothstep(.70,.84,nz.r*.8+m2.g*.28)*.6;las=max(las,scr*gra);
          float bri=(bor+cru)*max(ed,0.)*nl;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.195,.19),las);diffuseColor.rgb+=bri*vec3(.022);fvM=mix(fvM,.9,las);fvR+=-las*.12-bri*.18;fvH-=las*.0006;
          float suj=(max(-ed,0.)*.55+(1.-ao)*.5+smoothstep(2.,.0,vOP.y)*gra*.55*(.3+nz.r))*nl*(1.-vid)*mix(1.,.4,step(8.,vDe.y))*(1.-.5*bor);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.085,.06,.045)*clamp(dot(diffuseColor.rgb,vec3(.33))*9.,.15,1.),clamp(suj*.75,0.,.8));
          fvPo=smoothstep(.35,.95,oN.y)*smoothstep(.35,.7,nz.r+m2.g*.2)*(1.-step(8.,vDe.y))*(1.-vid)*nl*.4;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.33,.22,.14),fvPo);fvM*=1.-fvPo*.8;fvR+=(mt.r-.5)*.5*(1.-vid)+(m2.g-.5)*.22*(1.-vid)+suj*.3+fvPo*.3;
          if(cl>7.5&&cl<8.5){float po=fvT(tN,vOP*24.,oN).r,p2=fvT(tN,vOP*62.,oN).g,pt=1.-smoothstep(2.5,9.,length(vViewPosition));fvH+=(po*.0009+p2*.0006)*pt;diffuseColor.rgb*=mix(1.,.84+.32*po,pt);fvR+=(po-.5)*.22;} /* pele de gente: poros e oleosidade */
          if(cl>5.5&&cl<7.5){float pf=fvT(tN,vOP*4.3,oN).g,pg=fvT(tN,vOP*15.,oN).r,pt=1.-smoothstep(7.,22.,length(vViewPosition));diffuseColor.rgb*=(.5+.85*nz.r)*(.75+.5*m2.g)*(.55+.45*ao)*mix(1.,.62+.42*pf+.36*pg,pt);fvH+=nz.g*.005*far*(1.-pt)+(pf*.0013+pg*.00022)*pt*(1.-.75*step(6.,vDe.y));fvR+=(nz.r-.5)*.5+(pg-.5)*.35*pt;} /* pele: manchas e brilho úmido */`
        : `vec3 rw=fvT(rC,dp*${S},oN);rw*=rw;vec3 rb=fvT(rC,dp*${S}*.27+.3,oN);float L=dot(rw,vec3(.33))*7.5,L2=dot(rb,vec3(.33))*2.9,ro1,ro2;nObj=fvN(rN,dp*${S},oN,${rocha ? '1.25' : '.9'},ro1);${rocha ? 'nObj=fvN(rN,vOP*.027+.3,nObj,.7,ro2);' : ''}
          diffuseColor.rgb*=mix(1.,(.25+.85*L)*(.5+.5*L2)*(1.+${rocha ? '.0' : '.9*max(vDe.z,0.)-.5*max(-vDe.z,0.)'}),1.-lit);fvR=(ro1-.6)*.5;
          ${rocha ? 'float band=fvT(tN,vec3(vOP.x*.008,vOP.y*.13+nz.r*.12,vOP.z*.008),vec3(1.,0.,0.)).r;diffuseColor.rgb*=.68+band*.65;diffuseColor.rgb=mix(diffuseColor.rgb,uTp.rgb*(.5+.6*min(L,1.1)),smoothstep(.95-.55*uTp.a,.95,nObj.y+(nz.r-.5)*.3)*min(1.,uTp.a*1.1));' : ''}`}
        diffuseColor.rgb*=mix(1.,.35+.65*ao,1.-lit);
#ifdef MORTO
diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.33))),diffuseColor.rgb,.6)*(.55+.6*nz.r);
#endif
`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(vMat.y+fvR,.1,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=fvM;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${metal ? 'normal=fvB(normal,fvH,1.-lit);' : '\n' + GIRA + '\nnObj=vSk*nObj;\n#endif\nnormal=normalize(normalMatrix*nObj)*(gl_FrontFacing?1.:-1.);'}`)
      .replace('#include <lights_fragment_begin>', NUVEM('vWp.xz')).replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse*=ao;reflectedLight.indirectSpecular*=ao*ao;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { /* luz da lava próxima, calculada em terreno.c: vem de baixo e some com a altura */ float lz=texture2D(tH,(vWp.xz+140.)/280.).a;vec3 nw=normalize((vec4(normal,0.)*viewMatrix).xyz);totalEmissiveRadiance+=(diffuseColor.rgb*2.6+.02)*lz*lz*4.*vec3(1.,.26,.045)*(.55-.45*nw.y)*exp(-max(vWp.y,0.)*.22)*ao*step(max(abs(vWp.x),abs(vWp.z)),139.);}
        
#ifndef MORTO
${foto ? 'totalEmissiveRadiance+=pow(fl,vec3(2.2))*4.;' : ''}totalEmissiveRadiance+=diffuseColor.rgb*vMat.z*(.92+.08*sin(uT*3.+vOP.y*2.));
        ${metal ? 'if(vDe.x>7.5&&vDe.x<8.5){float a=dot(normal,normalize((viewMatrix*vec4(.55,.45,.62,0.)).xyz));totalEmissiveRadiance+=diffuseColor.rgb*vec3(.30,.075,.035)*(clamp(a*.5+.5,0.,1.)-clamp(a,0.,1.))*ao;} /* a luz atravessa a pele e volta vermelha */' : ''}
        ${kind === 'pele' ? 'if(vDe.x>5.5&&vDe.x<7.5){float a=dot(normal,normalize((viewMatrix*vec4(.55,.45,.62,0.)).xyz)),b=1.-clamp(dot(normalize(vViewPosition),normal),0.,1.);totalEmissiveRadiance+=diffuseColor.rgb*vec3(.34,.24,.07)*(clamp(a*.5+.5,0.,1.)-clamp(a,0.,1.)*.8+b*b*.5)*ao;} /* carne de fungo: translúcida nas beiradas */' : ''}
        ${kind === 'louca' ? 'if(vDe.x>3.5&&vMat.z<.5){float b=1.-clamp(dot(normalize(vViewPosition),normal),0.,1.);totalEmissiveRadiance+=(.5+.5*cos(6.28*(b*1.3+vec3(.0,.33,.62))))*b*b*.16*ao;} /* madrepérola: a cor muda com o ângulo */' : ''}
        ${metal ? 'float fvNV=1.-clamp(dot(normalize(vViewPosition),normal),0.,1.);totalEmissiveRadiance+=diffuseColor.rgb*tec*fvNV*fvNV*fvNV*.35*ao;' : ''}
        ${kind !== 'rocha' ? `float fvLuz=clamp(dot(normal,normalize((viewMatrix*vec4(.55,.45,.62,0.)).xyz))*1.4,0.,1.);totalEmissiveRadiance+=mix(vec3(.10,.16,.22),diffuseColor.rgb,.5)*fvLuz*pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),2.)*.9*ao; /* contraluz fria: separa a figura do fundo */float fvRim=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),3.);totalEmissiveRadiance+=${{ metal: 'vec3(.10,.42,.40)', pedra: 'vec3(.60,.17,.03)', pele: 'vec3(.34,.44,.06)', louca: 'vec3(.55,.16,.48)', foto: 'iB' }[kind]}*fvRim*(.3+.7*ao)*smoothstep(6.,38.,length(vViewPosition));` : ''}
        ${kind === 'pedra' ? 'float vein=(1.-smoothstep(.0,.05,nz.b))*smoothstep(.45,.62,nz.r)*(1.-lit);totalEmissiveRadiance+=vec3(1.9,.30,.03)*vein*(.7+.3*sin(uT*2.+vOP.x*3.+vOP.y*2.));' : ''}
#endif`);
  }; return m;
}
const mats = { metal: makeMat('metal'), pedra: makeMat('pedra'), rocha: makeMat('rocha'), pele: makeMat('pele'), louca: makeMat('louca') };
// S: com ossos; MORTO: sem luzes nem contorno, e com a cor lavada; Q: máquina queimada; SM: criatura caída, com as luzes apagadas; M: a mesma, já imóvel no chão
for (const n of ['metal', 'pedra', 'pele', 'louca']) { mats[n + 'S'] = makeMat(n); mats[n + 'S'].skinning = true; mats[n + 'Q'] = makeMat(n); mats[n + 'Q'].color.setScalar(.16); mats[n + 'SM'] = makeMat(n); mats[n + 'SM'].skinning = true; mats[n + 'SM'].color.setScalar(.42); mats[n + 'M'] = makeMat(n); mats[n + 'M'].color.setScalar(.42); for (const q of ['Q', 'SM', 'M']) mats[n + q].defines.MORTO = 1; }

// Modelo importado: um par de materiais, vivo e destruído, guardado na própria geometria. pinta() escolhe entre ele e o material da facção.
const BORDA = [[.10, .42, .40], [.60, .17, .03], [.34, .44, .06], [.55, .16, .48]];
function matFoto(nome, k, t, dupla) { const u = { iB: { value: V(...BORDA[k]) } }; for (const n in t) u[n] = { value: t[n] }; const [vivo, morto] = ['', 'Q'].map(q => { const m = mats[nome + q] = makeMat('foto', u); if (dupla) m.side = THREE.DoubleSide; return m; }); morto.color.setScalar(.16); morto.defines.MORTO = 1; return { vivo, morto }; }
const pinta = (g, m) => g.foto ? m.defines.MORTO ? g.foto.morto : g.foto.vivo : m;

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
};
// nome: [cor, metal, aspereza, brilho, camada]. A camada escolhe o acabamento no shader: 0 pintura, 1 tecido, 2 borracha e polímero, 3 metal cru, 4 vidro
const C = { T: ['#2d6361', .3, .58, 0], T2: ['#223f41', .35, .6, 0], TG: ['#3fe0d4', 0, .4, 2.2], HU: ['#8d887a', .3, .62, 0], DK: ['#2a2c2d', .55, .55, 0], MT: ['#6d7072', .95, .42, 0, 3], PL: ['#16191c', .0, .55, 0, 2], GV: ['#34322c', 0, .85, 0, 2], FB: ['#4b4a3d', 0, .95, 0, 1], RB: ['#171716', 0, .92, 0, 2], GL: ['#0c1d20', .6, .08, 0, 4], WL: ['#ffc07a', 0, .5, 1.9], YL: ['#a87a26', .25, .6, 0], RD: ['#ff3a20', 0, .5, 4], CU: ['#a8643a', .9, .38, 0, 3],
  BS: ['#5c5553', 0, .72, 0], BD: ['#383334', 0, .62, 0], BR: ['#6e3426', 0, .65, 0], LV: ['#ff4a0c', 0, .5, 1.7], LH: ['#ff9a3c', 0, .5, 2.6], GS: ['#7dff7a', 0, .4, 1.6], OR: ['#5ee8ff', .1, .18, .75, 4], OW: ['#d4fbff', .1, .12, 1, 4], GD: ['#c8953c', .95, .3, 0, 3],
  // tropa: malha tática, correame, capa clara do médico, aço escuro, vidro de visor e verde de cura
  TC: ['#55564a', 0, .94, 0, 1], CR: ['#3d392d', 0, .9, 0, 1], BC: ['#b9bdb6', .1, .5, 0, 0], AC: ['#3b3e41', .9, .36, 0, 3], VS: ['#0a2a30', .75, .06, 0, 4], PE: ['#b98668', 0, .5, 0, 8], OL: ['#ffffff', 0, .07, 0, 9], CV: ['#3fdc7c', 0, .5, 1.3, 0], AB: ['#ffb52e', .1, .16, .9, 4],
  // Micélio: pele, chapéu, lamelas, seiva acesa e raiz. Auréola: porcelana, ouro velho, luz, espelho e núcleo escuro
  ML: ['#a8987a', 0, .55, 0, 6], MC: ['#b5762a', 0, .38, 0, 6], MG: ['#d8cfae', 0, .7, 0, 6], ME: ['#a9e62a', 0, .4, 1.5, 0], MK: ['#4a4030', 0, .7, 0, 6], AP: ['#dcd8e2', .05, .2, 0, 4], AO: ['#b08a5c', .95, .28, 0, 4], AL: ['#ff5fd6', 0, .4, 1.9, 0], AM: ['#c4c8d4', 1, .08, 0, 4], AD: ['#2a2338', .4, .3, 0, 4],
  // cenário: gelo e obsidiana
  GE: ['#8fc6de', .05, .1, .10, 4], OB: ['#0d0b10', .3, .08, 0, 4] };
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E3 = new THREE.Euler();
function merge(parts, bake = 1, esc = 1, res = 34) { // esc: quantas vezes o detalhe da pintura é mais fino (1 = veículo, 5 = pessoa, 14 = arma na mão)
  const pos = [], nor = [], col = [], mt = [], dt = [], wear = lin('#77746e');
  for (const [g0, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sy = 1] of parts) {
    const g = g0.index ? g0.toNonIndexed() : g0.clone(); g.applyMatrix4(M4.compose(V(x, y, z), Q.setFromEuler(E3.set(rx, ry, rz)), V(1, sy, 1)));
    const a = g.attributes.position.array, n = g.attributes.normal.array, ed = g.attributes.ed, [h, m, r, e, cl = 0] = C[c] || [c, 0, .85, 0], k = lin(h), kw = k.clone().lerp(wear, .2), metal = e < .5 && (c === 'T' || c === 'T2' || c === 'HU' || c === 'DK' || c === 'YL' || c === 'PL');
    for (let i = 0; i < a.length; i += 3) { const w = metal && g0.edge && g0.edge[i / 3], q = w ? kw : k; pos.push(a[i], a[i + 1], a[i + 2]); nor.push(n[i], n[i + 1], n[i + 2]); col.push(q.r, q.g, q.b); mt.push(m, r, e, 1); dt.push(cl, esc, ed ? ed.array[i / 3] : g0.edge && g0.edge[i / 3] ? .8 : 0); }
  }
  if (bake) occlude(pos, nor, mt, res);
  const g = new THREE.BufferGeometry(), A = (n, v, s = 3) => g.setAttribute(n, new THREE.Float32BufferAttribute(v, s)); A('position', pos); A('normal', nor); A('color', col); A('aMat', mt, 4); A('aDet', dt); g.computeBoundingSphere(); return g;
}
// Oclusão de ambiente calculada ao montar o modelo: marca os voxels ocupados e conta raios bloqueados por vértice
const DIRS = Array.from({ length: 18 }, (_, i) => { const y = 1 - (i + .5) / 9, r = Math.sqrt(1 - y * y), a = i * 2.4; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
function occlude(pos, nor, mt, res) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < pos.length; i++) { lo[i % 3] = Math.min(lo[i % 3], pos[i]); hi[i % 3] = Math.max(hi[i % 3], pos[i]); }
  const c = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / res, occ = new Uint8Array(262144), K = (x, y, z) => ((x - lo[0]) / c | 0) + ((y - lo[1]) / c | 0) * 64 + ((z - lo[2]) / c | 0) * 4096;
  for (let i = 0; i < pos.length; i += 9) { const p = pos, l = Math.max(Math.hypot(p[i] - p[i + 3], p[i + 1] - p[i + 4], p[i + 2] - p[i + 5]), Math.hypot(p[i] - p[i + 6], p[i + 1] - p[i + 7], p[i + 2] - p[i + 8])), n = Math.min(24, Math.ceil(l / c) + 1); for (let a = 0; a <= n; a++) for (let b = 0; b <= n - a; b++) { const u = a / n, v = b / n, w = 1 - u - v; occ[K(p[i] * w + p[i + 3] * u + p[i + 6] * v, p[i + 1] * w + p[i + 4] * u + p[i + 7] * v, p[i + 2] * w + p[i + 5] * u + p[i + 8] * v)] = 1; } }
  for (let i = 0, q = 3; i < pos.length; i += 3, q += 4) { let o; { let hit = 0, n = 0; for (const d of DIRS) { const dt = d[0] * nor[i] + d[1] * nor[i + 1] + d[2] * nor[i + 2]; if (dt < .15) continue; n += dt; for (let s = 2; s < 8; s += 1.2) { const x = pos[i] + (nor[i] * 1.2 + d[0] * s) * c, y = pos[i + 1] + (nor[i + 1] * 1.2 + d[1] * s) * c, z = pos[i + 2] + (nor[i + 2] * 1.2 + d[2] * s) * c; if (x < lo[0] || y < lo[1] || z < lo[2] || x > hi[0] || y > hi[1] || z > hi[2]) break; if (occ[K(x, y, z)]) { hit += dt * (1 - s / 11); break; } } } o = clamp(1 - hit / (n || 1) * 1.25, .12, 1); } mt[q] = o; }
}
const mx = l => l.flatMap(p => [p, [p[0], p[1], -(p[2] || 0), p[3], p[4], p[5] || 0, -(p[6] || 0), -(p[7] || 0), p[8] || 1]]); // espelha no eixo x
const ringOf = (n, f) => Array.from({ length: n }, (_, i) => f(i / n * 2 * PI, i)).flat();
const X = PI / 2;

// ── Céu: entardecer com planeta anelado ──
const SUN = V(-.6, .56, -.42).normalize();
const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: SUN }, env: { value: 0 }, noite: { value: 0 }, tN: { value: noiseT }, cH: { value: V(.60, .34, .19) }, cM: { value: V(.21, .23, .23) }, cZ: { value: V(.018, .055, .075) }, cS: { value: V(1, .45, .16) }, cN: { value: V(.75, .42, .26) } },
  vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 d;uniform vec3 sun,cH,cM,cZ,cS,cN;uniform float env,noite;uniform sampler2D tN;
  float h(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
  void main(){vec3 v=normalize(d);float y=max(v.y,0.),s=max(dot(v,sun),0.);
   vec3 c=mix(cH,cM,smoothstep(0.,.22,y));c=mix(c,cZ,smoothstep(.12,.75,y));
   c+=cS*(pow(s,6.)*.35+pow(s,60.)*.8)+vec3(9.,6.,3.4)*smoothstep(.9988,.9994,s)*(1.-env);
   if(noite>.5){c=mix(vec3(.030,.034,.040),vec3(.004,.008,.016),smoothstep(0.,.5,y))+vec3(.10,.14,.2)*pow(s,24.)+vec3(1.6,1.8,2.1)*smoothstep(.9985,.999,s)*(1.-env);}
   if(env<.5){vec3 q=floor(v*260.);c+=(1.+noite*1.5)*vec3(.8,.9,1.)*step(.9972,h(q))*smoothstep(.25,.6,y)*h(q+3.)*.7;
    vec3 pd=normalize(vec3(.75,.42,-.72)),r=normalize(cross(pd,vec3(0.,1.,0.))),u=cross(r,pd);vec2 p=vec2(dot(v,r),dot(v,u));float f=dot(v,pd),R=.2,l=length(p)/R;
    if(f>0.){vec2 e=vec2(p.x*.94+p.y*.34,(-p.x*.34+p.y*.94)*3.9)/R;float el=length(e),bands=texture2D(tN,vec2(el*.55,.3)).r;float ring=smoothstep(1.35,1.42,el)*(1.-smoothstep(2.25,2.35,el))*(.25+bands);bool front=e.y<0.;
     if(l<1.){vec3 n=vec3(p/R,sqrt(1.-l*l));float li=clamp(dot(n,normalize(vec3(-.75,.35,.5))),0.,1.);float b=texture2D(tN,vec2(n.x*.06+.2,(n.y*.94-n.x*.3)*.55)).r;vec3 pc=mix(vec3(.42,.22,.13),vec3(.62,.47,.33),smoothstep(.35,.65,b))*(li*1.15+.02)*(1.-.72*noite);c=mix(c,pc+c*.35,smoothstep(1.,.985,l));}
     if(l>1.||front)c=mix(c,vec3(.62,.5,.38)*(1.-.75*noite),ring*.6);}
    float cl=texture2D(tN,v.xz/(y+.12)*.11).r*.65+texture2D(tN,v.xz/(y+.12)*.34).r*.35;c=mix(c,mix(cN,vec3(.03,.035,.045),noite)*(.5+pow(s,3.)),smoothstep(.52,.78,cl)*.5*smoothstep(.02,.2,y));}
   if(v.y<0.)c=mix(c,mix(cH*.19,vec3(.006),noite),smoothstep(0.,-.12,v.y)*step(.5,env));gl_FragColor=vec4(c,1.);
#include <encodings_fragment>
}` });

// Rocha esculpida por ruído, com normais suavizadas. Os cantos repetidos da esfera são achados uma vez por resolução; o ruído roda só nos únicos.
const ESF = {};
function esfera(det) {
  if (ESF[det]) return ESF[det]; const g = new THREE.IcosahedronGeometry(1, det), a = g.attributes.position.array, M = new Map(), id = new Uint32Array(a.length / 3), p = [];
  for (let i = 0; i < id.length; i++) { const k = Math.round(a[i * 3] * 4e3) * 1e8 + Math.round(a[i * 3 + 1] * 4e3) * 1e4 + Math.round(a[i * 3 + 2] * 4e3); let v = M.get(k); if (v === undefined) { v = p.length / 3; M.set(k, v); p.push(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]); } id[i] = v; } return ESF[det] = { g, id, p };
}
function boulder(r, h, det, q, box = 3) {
  const { g: g0, id, p } = esfera(det), g = g0.clone(), a = g.attributes.position.array, b = g.attributes.normal.array, v = new Float32Array(p.length), n = new Float32Array(p.length);
  for (let i = 0; i < p.length; i += 3) { const x = p[i], y = p[i + 1], z = p[i + 2], l = Math.hypot(x, z) || 1, R = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(y), box)), 1 / box); const nx = x / l, nz = z / l, yy = Math.sign(y) * Math.pow(Math.abs(y), .9); const led = Math.sin(yy * 9 + noise(nx * 2 + q, nz * 2, 3) * 5) * .055, big = (fbm(nx * 1.4 + q + 20, yy * .8 + 20, nz * 1.4 + 20) - .5) * .75, rid = -Math.pow(1 - Math.abs(noise(nx * 3.2 + q + 40, 5, nz * 3.2 + 40) * 2 - 1), 4) * .22; const rr = r * R * (1.02 - yy * .22 + led + big * .55 + rid); v[i] = nx * rr; v[i + 1] = yy * h * (1 + big * .25) + (yy > .7 ? (noise(x * 3 + q, z * 3) - .5) * h * .14 : 0); v[i + 2] = nz * rr; }
  for (let t = 0; t < id.length; t += 3) { const A = id[t] * 3, B = id[t + 1] * 3, D = id[t + 2] * 3, x = v[B] - v[A], y = v[B + 1] - v[A + 1], z = v[B + 2] - v[A + 2], X = v[D] - v[A], Y = v[D + 1] - v[A + 1], Z = v[D + 2] - v[A + 2], e = y * Z - z * Y, f = z * X - x * Z, k = x * Y - y * X, l = Math.sqrt(e * e + f * f + k * k) || 1; for (const c of [A, B, D]) { n[c] += e / l; n[c + 1] += f / l; n[c + 2] += k / l; } }
  for (let i = 0; i < id.length; i++) { const c = id[i] * 3, l = Math.hypot(n[c], n[c + 1], n[c + 2]) || 1; for (let e = 0; e < 3; e++) { a[i * 3 + e] = v[c + e]; b[i * 3 + e] = n[c + e] / l; } } return g;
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
// ── Bolas de fogo: cada partícula nasce em brasa, é roída pelo ruído, esfria e termina como fumaça iluminada pelo sol ──
class Bolas {
  constructor(n) {
    this.n = n; this.i = 0; this.p = Array.from({ length: n }, () => ({ l: 0 })); const g = this.g = new THREE.BufferGeometry(), a = (k, s) => { const A = new THREE.BufferAttribute(new Float32Array(n * s), s); A.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, A); return A.array; };
    this.A = a('position', 3); this.B = a('aB', 4); this.C = a('aC', 4); this.F = a('aF', 3);
    this.m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { tN: { value: noiseT }, h: { value: 800 }, sol: { value: V(0, 1, 0) }, cs: { value: V(2.4, 1.9, 1.4) }, ca: { value: V(.5, .5, .55) } },
      vertexShader: 'attribute vec4 aB,aC;attribute vec3 aF;varying vec4 b,c;varying vec3 f;varying float px;uniform float h;void main(){b=aB;c=aC;f=aF;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;px=min(aB.x*h*projectionMatrix[1][1]*.5/max(.1,-m.z),h*.9);gl_PointSize=px;c.a*=smoothstep(.3,2.2,-m.z);}',
      // b: tamanho, idade 0-1, semente, calor; c: cor da fumaça e opacidade; f: cor do fogo
      fragmentShader: `uniform sampler2D tN;uniform vec3 sol,cs,ca;varying vec4 b,c;varying vec3 f;
        void main(){vec2 p=gl_PointCoord*2.-1.;p.y=-p.y;float s=sin(b.z*7.),k=cos(b.z*7.);vec2 q=vec2(p.x*k-p.y*s,p.x*s+p.y*k)*.16+b.z*vec2(.37,.71);float d=length(p);if(d>1.)discard;
        float e=b.y*.05;vec3 a1=texture2D(tN,q+vec2(0.,-e)).rgb,a2=texture2D(tN,q*2.3+a1.rg*.09+vec2(.3,-e*2.2)).rgb;float n=a1.r*.62+a2.r*.38,r=(n-.5)*2.1;
        float den=smoothstep(.0,.42,(1.-d)*1.25+r*.75-.12-b.y*b.y*.55);if(den<.01)discard;
        vec2 gr=vec2(texture2D(tN,q+vec2(.013,-e)).r-a1.r,texture2D(tN,q+vec2(0.,.013-e)).r-a1.r);gr=vec2(gr.x*k+gr.y*s,-gr.x*s+gr.y*k);vec3 N=normalize(vec3(p-gr*9.,sqrt(max(.0,1.-d*d))*.9+.1));
        float lu=clamp(dot(N,sol)*.6+.4,0.,1.);vec3 fum=c.rgb*(ca+cs*lu*lu)*(.55+.6*n);
        float t=b.w*(1.25-d*.55)+r*.42*b.w-b.y*b.w*.35;t=clamp(t,0.,1.6);float qn=smoothstep(.2,.8,n+gr.y*1.5);vec3 fo=f*(t*t*(.18+.75*qn))+f.rgb*vec3(.5,.8,1.2)*smoothstep(.85,1.5,t)*qn;fo.gb*=mix(vec2(.4,.15),vec2(1.),smoothstep(.12,.8,t));
        float qf=smoothstep(.1,.6,t),A=den*mix(c.a,min(1.,c.a*1.7),qf);gl_FragColor=vec4((fum*(1.-qf*.85)+fo)*A,A);}` })); this.m.frustumCulled = false; this.m.renderOrder = 2;
  }
  // o: x y z, v velocidade, l vida, a e b tamanho, q calor inicial, e quanto o calor dura (fração da vida), c fumaça, f cor do fogo, o opacidade, s sobe, k arrasto
  emit(o) { const p = this.p[this.i = (this.i + 1) % this.n]; Object.assign(p, { vx: 0, vy: 0, vz: 0, q: 0, e: .4, s: 0, k: 1.2, o: .8, c: [.05, .045, .045], f: [5, 2, .5], r: Math.random() }, o); p.L = p.l; }
  step(dt) { let k = 0; const { A, B, C, F } = this; for (const p of this.p) { if (p.l <= 0) continue; p.l -= dt; if (p.l <= 0) continue; const q = 1 - p.l / p.L, e = Math.exp(-p.k * dt); p.vx *= e; p.vz *= e; p.vy = p.vy * e + p.s * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < .1) { p.y = .1; p.vy = Math.abs(p.vy) * .3; }
      A[k * 3] = p.x; A[k * 3 + 1] = p.y; A[k * 3 + 2] = p.z; B[k * 4] = p.a + (p.b - p.a) * (1 - (1 - q) ** 2.4); B[k * 4 + 1] = q; B[k * 4 + 2] = p.r; B[k * 4 + 3] = p.q * Math.max(0, 1 - q / p.e) ** .8; C[k * 4] = p.c[0]; C[k * 4 + 1] = p.c[1]; C[k * 4 + 2] = p.c[2]; C[k * 4 + 3] = p.o * Math.min(1, q * 14) * (1 - q) ** .7; F[k * 3] = p.f[0]; F[k * 3 + 1] = p.f[1]; F[k * 3 + 2] = p.f[2]; k++; }
    this.g.setDrawRange(0, k); this.m.visible = k > 0; for (const n in this.g.attributes) this.g.attributes[n].needsUpdate = true; }
}
// ── Faíscas riscadas: tiras finas esticadas na direção do voo, que quicam no chão ──
class Riscos {
  constructor(n) {
    this.n = n; this.i = 0; this.p = Array.from({ length: n }, () => ({ l: 0 })); const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const a = (k, s) => { const A = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s); A.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, A); return A.array; }; this.A = a('iP', 3); this.B = a('iV', 4); this.C = a('iC', 3);
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec3 iP,iC;attribute vec4 iV;varying vec3 c;varying vec2 u;void main(){c=iC;u=position.xy;vec3 a=(viewMatrix*vec4(iP,1.)).xyz,b=(viewMatrix*vec4(iP-iV.xyz,1.)).xyz;vec3 d=b-a;vec2 s=normalize(vec2(-d.y,d.x)+1e-5);vec3 p=mix(a,b,position.y);p.xy+=s*position.x*max(iV.w,-p.z*.0011);gl_Position=projectionMatrix*vec4(p,1.);}', fragmentShader: 'varying vec3 c;varying vec2 u;void main(){gl_FragColor=vec4(c*(1.-u.y)*(1.-u.x*u.x),1.);}' })); this.m.frustumCulled = false; this.m.renderOrder = 3;
  }
  emit(x, y, z, vx, vy, vz, l, w, c) { const p = this.p[this.i = (this.i + 1) % this.n]; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.l = p.L = l; p.w = w; p.c = c; }
  step(dt) { let k = 0; const { A, B, C } = this; for (const p of this.p) { if (p.l <= 0) continue; p.l -= dt; if (p.l <= 0) continue; const e = Math.exp(-.9 * dt); p.vx *= e; p.vz *= e; p.vy = p.vy * e - 15 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < .06 && p.vy < 0) { p.y = .06; p.vy *= -.38; p.vx *= .6; p.vz *= .6; } const q = p.l / p.L; A[k * 3] = p.x; A[k * 3 + 1] = p.y; A[k * 3 + 2] = p.z; B[k * 4] = p.vx * .045; B[k * 4 + 1] = p.vy * .045; B[k * 4 + 2] = p.vz * .045; B[k * 4 + 3] = p.w; const f = q * (2 - q); C[k * 3] = p.c[0] * f; C[k * 3 + 1] = p.c[1] * f * (.35 + .65 * q); C[k * 3 + 2] = p.c[2] * f * q; k++; }
    this.g.instanceCount = k; this.m.visible = k > 0; for (const n of ['iP', 'iV', 'iC']) this.g.attributes[n].needsUpdate = true; }
}
// Raios de sol: o brilho do céu escorre para longe do sol e é cortado por rochas, prédios e tropa
const RaiosShader = { uniforms: { tDiffuse: { value: null }, sol: { value: new THREE.Vector3() }, forca: { value: 0 }, cor: { value: V(1, .72, .42) } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `varying vec2 v;uniform sampler2D tDiffuse;uniform vec3 sol,cor;uniform float forca;
  void main(){vec4 c=texture2D(tDiffuse,v);vec2 d=(sol.xy-v)/26.;float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5),w=1.,s=0.;vec2 p=v+d*j;
   for(int i=0;i<26;i++){vec2 e=smoothstep(vec2(0.),vec2(.04),p)*smoothstep(vec2(1.),vec2(.96),p);float l=dot(texture2D(tDiffuse,p).rgb,vec3(.33));vec2 q=(p-sol.xy)*vec2(sol.z,1.);s+=smoothstep(.55,1.5,l)*e.x*e.y*w*exp(-dot(q,q)*5.);w*=.95;p+=d;}
   gl_FragColor=vec4(c.rgb+cor*s*forca/26.,c.a);}` };
// Etapa final: curva de tom, vinheta e conversão para a tela
const GradeShader = { uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, hurt: { value: 0 }, nv: { value: 0 }, px: { value: new THREE.Vector2(0, 0) } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse;uniform float uT,hurt,nv;uniform vec2 px;varying vec2 v;vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
  void main(){vec3 c=texture2D(tDiffuse,v).rgb*1.18;c=mix(c,vec3(.22,1.,.38)*pow(dot(c,vec3(.3,.59,.11))*9.,.7)*.5,nv);vec2 p=v-.5;float d=dot(p,p);c*=1.-d*.75;c=aces(c);if(px.x>0.){float vg=1.18*(1.-d*.75);vec3 m=aces(texture2D(tDiffuse,v+vec2(px.x,0.)).rgb*vg)+aces(texture2D(tDiffuse,v-vec2(px.x,0.)).rgb*vg)+aces(texture2D(tDiffuse,v+vec2(0.,px.y)).rgb*vg)+aces(texture2D(tDiffuse,v-vec2(0.,px.y)).rgb*vg);c=max(c+clamp((c-m*.25)*.6,-.07,.07)*(1.-nv),0.);}float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,1.02);c=mix(c*vec3(.96,1.01,1.04),c*vec3(1.02,1.,.97),smoothstep(.1,.7,l));c=pow(max(c,0.),vec3(1./2.2));c+=(fract(sin(dot(v+fract(uT),vec2(12.9898,78.233)))*43758.5)-.5)*(.022+nv*.13);c*=1.-nv*.07*step(.5,fract(v.y*220.));c=mix(c,vec3(.7,.06,.02),hurt*smoothstep(.12,.5,d));gl_FragColor=vec4(c,1.);}` };
loading.onLoad = () => { loading.pronto = true; }; // as texturas podem acabar antes de game.js começar a escutar
root.FVM = { matFoto, pinta, C, mx, ringOf, GEO: {}, VM: {}, CHUNK: [], mats, U, loading, SUN, skyMat, nodeMesh, H: { noise, fbm, rnd, clamp, V, boulder, foto: photo, BUMP }, Particles, Bolas, Riscos, RaiosShader, NUVEM, GradeShader, lin, merge, P, matOf: t => [mats.metal, mats.pedra, mats.pele, mats.louca][t] };
})(globalThis);
