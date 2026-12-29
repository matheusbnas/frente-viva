/* Frente Viva: cliente. Desenha o estado recebido e envia comandos.
   A origem do estado é trocável: LocalNet (simulação no navegador) ou OnlineNet (servidor). */
{
'use strict';
const { salva, retoma, PODER, TOQUE, Sim, Bot, Missao, MISSOES, CAMPANHAS, ELENCO, ARMAS, RACAS, TAB, BOMBA, DEF, VIVOS, trata, TYPES, MAPAS, HALF, driveStep, clamp, RIO_CICLO, RIO_CHEIO, RIO_FECHA, RIO_COBRE, rioNivel, rioLargura } = FV;
let MAPA = MAPAS[0], { ROCKS, NODES, BASE, LAGOS, LAVA: POCAS, PONTES, RIO, rioPerto } = MAPA, TER = null, nodeMeshes = [], MENU = [0, 0]; // trocados por usaMapa
const $ = i => document.getElementById(i), ONLINE = document.documentElement.dataset.online === '1';
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
// Cores por facção: Colônia, Basalto, Micélio e Auréola
const COR = ['#19d3cd', '#ff5a2c', '#b4ee3c', '#ff7ad8'], CTIRO = ['#5ff5ee', '#ff6a20', '#b6f23a', '#ff7ad8'], CLUZ = ['#6ff0ee', '#ff7a30', '#b0e84a', '#ff8ad8'];
let raca = [0, 1]; const minha = () => raca[team], DM = t => TAB[raca[team]][t]; // facção de cada equipe e tabela da minha

// ───────── Fontes de estado ─────────
class LocalNet {
  constructor(level, demo, missao = -1, rc, mapa = missao >= 0 ? MISSOES[missao].mapa || 0 : MAPAS.indexOf(MAPA), salvo) { this.mapa = mapa; this.missao = missao; this.raca = missao >= 0 ? MISSOES[missao].raca || [0, 1] : rc || [0, 1]; this.S = salvo || new Sim(missao >= 0, this.raca, mapa); this.salvo = !!salvo; if (salvo) { /* já vem com bot ou missão */ } else if (missao >= 0) new Missao(this.S, missao); else this.S.bots = demo ? [new Bot(0, 1), new Bot(1, 1)] : [new Bot(1, level)]; this.demo = demo; this.team = 0; this.acc = 0; this.iv = .05; }
  send(c) { this.S.cmd(0, c); }
  update(dt) { this.acc = Math.min(this.acc + dt, .25); while (this.acc >= .05) { this.acc -= .05; this.S.step(.05); onSnap(this.S.snap(0, this.demo)); this.S.ev = []; } }
  close() {}
}
class OnlineNet {
  constructor(ws, team, mapa) { this.mapa = mapa; this.ws = ws; this.team = team; this.iv = .1; }
  send(c) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(c)); }
  update() {}
  close() { this.ws.onclose = null; this.ws.close(); }
}

// ───────── Cena ─────────
const { GEO, VM, mats, matOf, lin } = FVM, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), M4 = new THREE.Matrix4(), EU = new THREE.Euler();
const R = new THREE.WebGLRenderer({ canvas: $('gl'), powerPreference: 'high-performance' });
R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(50, 1, .08, 900);
scene.fog = new THREE.Fog(lin('#a07d63'), 120, 420); scene.add(cam);
const sky = new THREE.Mesh(new THREE.SphereGeometry(800, 32, 20), FVM.skyMat); scene.add(sky);
const ENV = {}, envDe = (id, n) => ENV[id + n] || (ENV[id + n] = (n => { const pm = new THREE.PMREMGenerator(R), s = new THREE.Scene(), k = FVM.skyMat.clone(); k.uniforms.env.value = 1; k.uniforms.noite.value = n; s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 16), k)); return pm.fromScene(s, .02).texture; })(n));
const hemi = new THREE.HemisphereLight(lin('#9dbfca'), lin('#7d5a44'), .4); scene.add(hemi);
const lamp = new THREE.SpotLight(lin('#fff3dc'), 0, 60, .42, .55, 1.6); lamp.position.set(.2, -.1, 0); lamp.target.position.set(0, 0, -10); cam.add(lamp, lamp.target); let lampOn = true, night = 0;
const sun = new THREE.DirectionalLight(lin('#ffdcb4'), 2.7); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0005; sun.shadow.normalBias = .05;
scene.add(sun, sun.target);
function mood(n) { // 0: entardecer, 1: noite
  const t = TER.tema; night = n; scene.environment = envDe(MAPA.id, n); FVM.skyMat.uniforms.noite.value = n; sun.color.copy(lin(n ? '#8fb0dc' : t.sol[0])); sun.intensity = n ? .75 : t.sol[1]; hemi.color.copy(lin(t.hemi[0])); hemi.groundColor.copy(lin(t.hemi[1])); hemi.intensity = n ? .12 : t.hemi[2]; scene.fog.color.copy(lin(n ? '#1b2128' : t.neb));
}
// Troca o cenário inteiro. d: relevo já calculado por FVM.mapa.gera(i)
function usaMapa(i, d) {
  if (TER && TER.i === i) return; if (TER) { scene.remove(TER.group); TER.fim(); }
  MAPA = MAPAS[i]; ({ ROCKS, NODES, BASE, LAGOS, LAVA: POCAS, PONTES, RIO, rioPerto } = MAPA); TER = FVM.mapa.monta(i, d); scene.add(TER.group); nodeMeshes = TER.nos; lvS = faseRio = 0;
  const m = PONTES[1] || { x: LAGOS[0][0] + 14, z: LAGOS[0][1] - 14 }; MENU = [m.x, m.z]; TER.detalhe(quality); PALCO.acha(); // o elenco do menu fica perto de uma ponte ou de um lago
}
// Marcas de esteira e pneu no chão: um anel de decalques que some aos poucos
const RAS = (() => {
  const N = 900, g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); const t = new THREE.InstancedBufferAttribute(new Float32Array(N).fill(-1e3), 1), k = new THREE.InstancedBufferAttribute(new Float32Array(N), 1); g.setAttribute('aT', t); g.setAttribute('aK', k); let i = 0, T = 0; const o = new THREE.Object3D(), u = { value: 0 };
  const m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uR: u, tN: FVM.U.tN }, vertexShader: 'attribute float aT,aK;uniform float uR;varying vec3 v;varying float k;varying vec2 w;void main(){k=aK;vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);w=p.xz;v=vec3(uv,clamp(1.-(uR-aT)/45.,0.,1.));gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader: 'varying vec3 v;varying float k;varying vec2 w;uniform sampler2D tN;void main(){float b=smoothstep(0.,.14,v.x)*smoothstep(1.,.86,v.x)*smoothstep(0.,.12,v.y)*smoothstep(1.,.88,v.y),g=k<.5?.45+.55*step(.45,fract(v.y*4.)):.5+.5*step(.5,fract(v.y*7.+abs(v.x-.5)*3.));float n=texture2D(tN,w*.35).r;gl_FragColor=vec4(k>1.5?vec3(.03,.012,.006):vec3(.075,.045,.028),b*g*v.z*(.25+.6*n)*.8);}' }), N);
  m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.position.y = -50; o.updateMatrix(); for (let j = 0; j < N; j++) m.setMatrixAt(j, o.matrix); scene.add(m);
  return { tempo(dt) { u.value = T += dt; }, poe(x, y, z, a, w, l, tipo) { o.position.set(x, y + .035, z); o.rotation.y = a; o.scale.set(w, 1, l); o.updateMatrix(); m.setMatrixAt(i, o.matrix); t.setX(i, T); k.setX(i, tipo); i = (i + 1) % N; m.instanceMatrix.needsUpdate = t.needsUpdate = k.needsUpdate = true; } };
})();
let lvS = 0, faseRio = 0, raios; const aguaY = (x, z) => TER.tona(lvS, x, z); // nível do rio suavizado e altura da superfície
const fire = new FVM.Particles(900, true), smoke = new FVM.Particles(1300, false); bolas = new FVM.Bolas(760), riscos = new FVM.Riscos(520); scene.add(smoke.m, bolas.m, fire.m, riscos.m);
// Luzes de clarão reaproveitadas: quantidade fixa para não recompilar os materiais
const flashes = [0, 1, 2].map(() => { const l = new THREE.PointLight('#fff', 0, 26, 2); l.q = 11; scene.add(l); return l; }); let flashI = 0;
const flash = (x, y, z, c, k, dist = 26, q = 11) => { let l = flashes[0]; for (const f of flashes) if (f.intensity < l.intensity) l = f; if (l.intensity > k * 1.5) return; l.distance = dist; l.q = q; l.position.set(x, y, z); l.color.copy(lin(c)); l.intensity = k; };
let comp, bloom, grade, aoP;
// Sombra de contato (só no gráfico alto): desenha a profundidade em meia resolução e escurece cantos e o pé de cada objeto
const AO = { on: false };
function montaAO() {
  const vs = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', near = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
  AO.prof = new THREE.WebGLRenderTarget(4, 4, near); AO.prof.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); AO.rt = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }); AO.mat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, fog: false }); AO.matS = AO.mat.clone(); AO.matS.skinning = true; cam.layers.enable(1); // as malhas com ossos ficam na camada 1
  AO.q = new THREE.FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tD: { value: AO.prof.depthTexture }, iP: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() }, esc: { value: new THREE.Vector2() }, rad: { value: 1.6 } }, vertexShader: vs,
    fragmentShader: `varying vec2 v;uniform sampler2D tD;uniform mat4 iP;uniform vec2 px,esc;uniform float rad;
      vec3 P(vec2 u){vec4 c=iP*vec4(vec3(u,texture2DLodEXT(tD,u,0.).x)*2.-1.,1.);return c.xyz/c.w;}
      void main(){vec3 p=P(v);float D=-p.z;if(D>260.){gl_FragColor=vec4(1.);return;}
        vec3 a=P(v+vec2(px.x,0.))-p,b=p-P(v-vec2(px.x,0.)),c=P(v+vec2(0.,px.y))-p,d=p-P(v-vec2(0.,px.y));vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));
        vec2 g=mod(gl_FragCoord.xy,4.);float r0=mod(g.x*5.+g.y*11.+g.x*g.y*3.,16.)/16.,o=0.;vec2 R=min(esc*rad/D,vec2(.12));
        for(int i=0;i<14;i++){float f=(float(i)+r0)/14.,t=float(i)*2.39996+r0*6.2832;vec3 q=P(v+vec2(cos(t),sin(t))*R*sqrt(f+.01))-p;float l=length(q);o+=max(0.,dot(n,q)/(l+.001)-.1-.0012*D)*max(0.,1.-l*l/(rad*rad*2.6));}
        gl_FragColor=vec4(vec3(mix(clamp(1.-o/14.*2.6,.12,1.),1.,smoothstep(120.,260.,D))),1.);}` }));
  const p = new THREE.ShaderPass({ uniforms: { tDiffuse: { value: null }, tA: { value: null }, px: { value: null } }, vertexShader: vs,
    fragmentShader: 'varying vec2 v;uniform sampler2D tDiffuse,tA;uniform vec2 px;void main(){float a=0.;for(int i=0;i<4;i++)for(int j=0;j<4;j++)a+=texture2D(tA,v+(vec2(float(i),float(j))-1.5)*px).r;a/=16.;vec4 c=texture2D(tDiffuse,v);gl_FragColor=vec4(c.rgb*mix(a,1.,smoothstep(.7,2.5,dot(c.rgb,vec3(.33)))),c.a);}' });
  p.uniforms.tA.value = AO.rt.texture; p.uniforms.px.value = AO.q.material.uniforms.px.value; return p; // o ShaderPass clona os uniforms, então a ligação é feita depois
}
function passaAO() {
  if (!aoP.enabled) return; const oc = []; scene.traverseVisible(o => { if (o.isPoints || (o.isMesh && o.material.transparent) || o === sky) oc.push(o); }); for (const o of oc) o.visible = false;
  const u = AO.q.material.uniforms, k = .5 / Math.tan(cam.fov * Math.PI / 360); u.iP.value.copy(cam.projectionMatrixInverse); u.esc.value.set(k / cam.aspect, k); u.rad.value = fp ? .9 : 1.8; R.shadowMap.autoUpdate = false; scene.overrideMaterial = AO.mat;
  R.setRenderTarget(AO.prof); R.clear(); cam.layers.set(0); R.render(scene, cam); scene.overrideMaterial = AO.matS; cam.layers.set(1); const ac = R.autoClear, au = scene.autoUpdate; R.autoClear = scene.autoUpdate = false; R.render(scene, cam); R.autoClear = ac; scene.autoUpdate = au; cam.layers.enable(0); scene.overrideMaterial = null; R.shadowMap.autoUpdate = true; for (const o of oc) o.visible = true; R.setRenderTarget(AO.rt); AO.q.render(R); R.setRenderTarget(null);
}
{ const rt = R.capabilities.isWebGL2 ? new THREE.WebGLMultisampleRenderTarget(4, 4, { format: THREE.RGBAFormat, type: THREE.HalfFloatType }) : undefined; if (rt) rt.samples = 4; comp = new THREE.EffectComposer(R, rt); comp.addPass(new THREE.RenderPass(scene, cam)); aoP = montaAO(); comp.addPass(aoP); bloom = new THREE.UnrealBloomPass(new THREE.Vector2(256, 256), .38, .5, 1); comp.addPass(bloom); raios = new THREE.ShaderPass(FVM.RaiosShader); raios.enabled = false; comp.addPass(raios); grade = new THREE.ShaderPass(FVM.GradeShader); comp.addPass(grade); }

// Névoa de guerra desenhada numa textura pequena
const FOGN = 192, fogC = document.createElement('canvas'); fogC.width = fogC.height = FOGN; const fogX = fogC.getContext('2d'), fogT = new THREE.CanvasTexture(fogC);
const fogM = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 6, HALF * 6), new THREE.MeshBasicMaterial({ map: fogT, transparent: true, depthWrite: false, depthTest: false, fog: false })); fogM.renderOrder = 9; { const u = fogM.geometry.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 3 - 1, u.getY(i) * 3 - 1); } /* passa da borda do mapa para não aparecer um corte reto */ fogM.rotation.x = -Math.PI / 2; fogM.position.y = .1; scene.add(fogM);

// Nomes por facção e retratos gerados a partir dos próprios modelos
const NM = [{}, { coletor: 'Cavador', soldado: 'Lasca', tanque: 'Aríete', caca: 'Cinza', central: 'Cratera', quartel: 'Arco', fabrica: 'Forja', hangar: 'Coroa', torre: 'Obelisco', cria: 'Estilha', bruto: 'Bruto', arma: 'Brasa', couraca: 'Crosta', moto: 'Rastro', medico: 'Âmbar', atirador: 'Agulhão', incendiario: 'Fornalha', guardiao: 'Muralha', granadeiro: 'Gêiser', silo: 'Chaminé', bomba: 'Meteoro' },
  { coletor: 'Colhedor', soldado: 'Esporo', medico: 'Seiva', cria: 'Larvim', moto: 'Saltador', tanque: 'Carapaça', caca: 'Revoada', bruto: 'Colosso', atirador: 'Ferrão', incendiario: 'Ácido', guardiao: 'Tronco', granadeiro: 'Trufa', central: 'Raiz-mãe', quartel: 'Casulo', fabrica: 'Bulbo', hangar: 'Viveiro', torre: 'Espinho', silo: 'Ventre', bomba: 'Esporo-mãe', arma: 'Toxina', couraca: 'Quitina' },
  { coletor: 'Servo', soldado: 'Vigília', medico: 'Graça', cria: 'Centelha', moto: 'Cometa', tanque: 'Pilar', caca: 'Véu', bruto: 'Juízo', atirador: 'Olhar', incendiario: 'Fulgor', guardiao: 'Égide', granadeiro: 'Nova', central: 'Trono', quartel: 'Claustro', fabrica: 'Coro', hangar: 'Cúpula', torre: 'Farol', silo: 'Zênite', bomba: 'Estrela', arma: 'Foco', couraca: 'Halo' }];
// Rodas por facção: [peça, x, y, z, raio]. A moto da Colônia tem duas; o Rastro do Basalto é um anel só.
const RODAS = { moto: [[['moto_roda', 0, .43, -.95, .43], ['moto_roda', 0, .43, .82, .43]], [['moto_roda', 0, .95, 0, .95]], [], [['moto_roda', 0, .95, 0, .95]]] }, rodas = (t, k) => (RODAS[t] || [])[k] || [];
const paira = e => e.k === 3 || (e.k && e.t === 'medico'); // flutua em vez de andar
const INF = t => !!DEF[t].inf;
// De perto usa o modelo detalhado; de longe, o leve. No máximo seis detalhados por vez.
let pertos = 0;
function detalhe(e, d, arma) { const lim = e.perto ? 11 : 9, p = (quality > 0 && d < lim && pertos < 6) || arma >= 0; if (p) pertos++; const n = arma > 0 && !e.k && e.t === 'soldado' ? e.t + '_g' + arma : e.t + (p ? '' : '_l'); if (e.geo === n || !GEO[n]) return; e.geo = n; e.perto = p; e.hull.geometry = GEO[n][e.k]; }
const nome = (t, tm) => NM[raca[tm]][t] || DEF[t].nome, ICON = {}, icone = (t, tm) => ICON[raca[tm] + t] || '';
function portraits(ks) {
  const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(28, 4 / 3, .1, 100), b = new THREE.Box3(), z = V(), q = V(); s.background = new THREE.Color('#123036'); s.environment = scene.environment; const l = new THREE.DirectionalLight(lin('#ffd9ae'), 3), l2 = new THREE.DirectionalLight(lin('#58d8e0'), 1.1); l.position.set(-3, 5, -4); l2.position.set(4, 1, 2); s.add(l, l2);
  const enc = R.outputEncoding, tm = R.toneMapping; R.outputEncoding = THREE.sRGBEncoding; R.toneMapping = THREE.ACESFilmicToneMapping; R.setPixelRatio(1); R.setSize(176, 132, false);
  for (const k of ks) for (const t of TYPES) { if (DEF[t].up === 1 || (t === 'alvo' && k > 1)) continue; const g = new THREE.Group(); for (const n of t === 'bomba' ? ['missil'] : [t, t + '2', t + '_gira']) if (GEO[n]) g.add(new THREE.Mesh(GEO[n][k], matOf(k))); for (const [n, x, y, z] of rodas(t, k)) { const m = new THREE.Mesh(GEO[n][k], matOf(k)); m.position.set(x, y, z); g.add(m); }
    s.add(g); b.setFromObject(g); b.getCenter(z); b.getSize(q); const r = q.length() * (INF(t) ? .8 : .98) + .4; if (INF(t)) z.y += .28; c.position.set(z.x - r * .75, z.y + r * .5, z.z - r * 1.1); c.lookAt(z); R.render(s, c); ICON[k + t] = $('gl').toDataURL('image/jpeg', .85); s.remove(g); }
  for (const k of ks) { ICON[k + 'arma'] = ICON[k + 'tanque']; ICON[k + 'couraca'] = ICON[k + 'soldado']; } R.outputEncoding = enc; R.toneMapping = tm;
}
// Modelos e retratos de uma facção nova só são montados quando ela entra em jogo
// e o terreno de um mapa novo é calculado na hora, fora da linha principal
let preparando = false;
async function prepara(rc, mapa, faz, aviso) {
  const f = rc.filter(k => !ICON[k + 'soldado']), troca = !TER || TER.i !== mapa; if (preparando) return; if (!f.length && !troca) return faz(); preparando = true;
  try { if (aviso) aviso.textContent = 'Preparando ' + [...f.map(k => RACAS[k].nome), ...(troca ? [MAPAS[mapa].nome] : [])].join(' e '); const d = troca && await FVM.mapa.gera(mapa); await new Promise(ok => setTimeout(ok, 60));
    await FVM.modelos(f); if (f.length) { portraits(f); resize(); } if (troca) usaMapa(mapa, d); } finally { preparando = false; }
  faz();
}

// ───────── Estado do cliente ─────────
let net, team = 0, mode = 'menu', S = null, E = new Map(), sel = new Set(), groups = {}, fx = [], solids = ROCKS.concat(LAGOS), W = 0, H = 0, quality = 2;
let C = { x: -50, z: 46, h: 46 }, fp = null, trans = null, place = null, amove = false, drag = null, mouse = { x: 0, y: 0, in: 0 }, keys = {}, yaw = 0, pitch = 0, firing = false, shake = 0, kick = 0, hurtV = 0, amb = 0, auto = 1, slow = 0, seen = 0, hitT = 0, ended = false, tipT = 0, step = 0, muted = false, level = 1, lockOk = false, third = false, lastDrive = 0, reload = 0, M = null, heroi = 0;
// Câmera atrás do ombro (V), visão noturna na luneta (N) e preferências do mouse, guardadas no navegador
let logado = '', prefT = 0; // conta em uso
let tpk = 0, tpv = false, nvOn = false, nvK = 0, dryT = 0, OPT = { sens: 1, inv: false, vol: 1, borda: true, graf: -1 }; // graf: -1 ajusta sozinho
// ───────── Teclas: [ação, tecla padrão, nome, onde vale]. Onde: 0 sempre, 1 no comando, 2 dentro da unidade ─────────
const ACOES = [['frente', 'KeyW', 'Frente', 0], ['tras', 'KeyS', 'Trás', 0], ['esq', 'KeyA', 'Esquerda', 0], ['dir', 'KeyD', 'Direita', 0], ['entrar', 'KeyE', 'Entrar na unidade e sair', 0], ['proxima', 'Tab', 'Próxima unidade', 0], ['pausa', 'KeyP', 'Pausar', 0], ['som', 'KeyM', 'Ligar e desligar o som', 0], ['poder', 'KeyG', 'Usar o poder', 0],
  ['atacar', 'KeyQ', 'Atacar uma área', 1], ['parar', 'KeyH', 'Parar', 1], ['curar', 'KeyR', 'Consertar ou curar', 1], ['socorro', 'KeyT', 'Chamar socorro', 1], ['base', 'KeyF', 'Voltar à base', 1], ...['KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN'].map((k, i) => ['op' + (i + 1), k, 'Construir ou treinar ' + (i + 1), 1]),
  ['correr', 'ShiftLeft', 'Correr e turbo', 2], ['subir', 'Space', 'Pular e subir', 2], ['descer', 'KeyC', 'Descer (voando)', 2], ['recarregar', 'KeyR', 'Recarregar', 2], ['tropa', 'KeyQ', 'Mandar a tropa atacar', 2], ['camera', 'KeyV', 'Trocar a câmera', 2], ['lanterna', 'KeyF', 'Lanterna', 2], ['noturna', 'KeyN', 'Visão noturna', 2]];
const T = {}, padrao = () => { for (const [a, k] of ACOES) T[a] = k; }, ondeDe = a => ACOES.find(q => q[0] === a)[3], junto = (a, b) => a === b || !a || !b; padrao();
const PROIBIDA = /^(Escape|Enter|NumpadEnter|F\d+|Digit\d|Arrow\w+|Control\w+|Alt\w+|Meta\w+|ContextMenu|CapsLock|NumLock|ScrollLock|PrintScreen|Pause)$/, limpaT = k => k === 'ShiftRight' ? 'ShiftLeft' : k; // os dois Shift valem o mesmo
function leTeclas(o) { padrao(); if (o && typeof o === 'object') for (const [a] of ACOES) if (typeof o[a] === 'string' && !PROIBIDA.test(o[a])) T[a] = o[a]; if (o && typeof o === 'object' && Object.keys(o).length) for (const [a, k, , w] of ACOES) if (typeof o[a] !== 'string' && ACOES.some(q => q[0] !== a && T[q[0]] === k && junto(q[3], w))) T[a] = ''; /* tecla nova do jogo não toma a que a pessoa já usa */ }
try { leTeclas(JSON.parse(localStorage.getItem('fv-teclas') || 'null')); } catch (e) {}
let LAYOUT = null; const TNOME = { Space: 'Espaço', ShiftLeft: 'Shift', Tab: 'Tab', Backspace: 'Backspace', Insert: 'Insert', Delete: 'Delete', Home: 'Home', End: 'End', PageUp: 'Page Up', PageDown: 'Page Down', Semicolon: 'Ç', Comma: ',', Period: '.', Slash: ';', Minus: '-', Equal: '=', Quote: '~', Backquote: "'", BracketLeft: '´', BracketRight: '[', Backslash: ']', IntlBackslash: '\\', IntlRo: '/' };
const tn = a => { const k = T[a]; if (!k) return '(sem tecla)'; const l = LAYOUT && /^(Key|Semi|Comma|Period|Slash|Minus|Equal|Quote|Back|Brack|Intl)/.test(k) && LAYOUT.get(k); return l && l.length === 1 ? l.toUpperCase() : TNOME[k] || k.replace(/^Key/, '').replace('Numpad', 'Num '); };
const tx = s => s.replace(/\{(\w+)\}/g, (_, a) => a === 'andar' ? ['frente', 'esq', 'tras', 'dir'].map(tn).join(T.frente + T.esq + T.tras + T.dir === 'KeyWKeyAKeySKeyD' ? '' : ', ') : tn(a)); // {ação} nos textos vira a tecla escolhida
const seg = a => !!keys[T[a]];
try { third = localStorage.getItem('fv-3p') === '1'; OPT = { ...OPT, ...JSON.parse(localStorage.getItem('fv-mouse') || '{}') }; } catch (e) {}

// ───────── Elenco do menu: personagens em 3D diante da câmera ─────────
const FILA = ['incendiario', 'atirador', 'soldado', 'guardiao', 'granadeiro'];
const PALCO = {
  L: [], key: '', p: [0, 0], giro: 0, desl: 0, dist: 9, alvo: 1.2, olha: [.72, -.69], // olha: para onde a câmera aponta (o planeta fica nessa direção)
  // Clareira plana perto do ponto do menu, com vista livre até a câmera
  acha() {
    const [lx, lz] = this.olha; let bk = 1e9; for (let r = 0; r < 60; r += 4) for (let i = 0; i < (r ? 14 : 1); i++) {
      const x = MENU[0] + Math.cos(i * .449) * r, z = MENU[1] + Math.sin(i * .449) * r; if (Math.max(Math.abs(x), Math.abs(z)) > HALF - 25) continue; let k = r * .05;
      for (const [d, f] of [[0, 8], [-9, 4], [7, 5]]) { const a = x + lx * d, b = z + lz * d; for (const o of [...ROCKS, ...LAGOS, ...POCAS, ...NODES]) k += Math.max(0, o[2] + f - Math.hypot(o[0] - a, o[1] - b)) * 3; k += Math.max(0, 9 + f - rioPerto(a, b)[0]) * 2 + Math.abs(TER.alt(a, b)) * 6; }
      if (k < bk) { bk = k; this.p = [x, z]; } }
    this.key = ''; this.pinta();
  },
  pede: ['fila', 0], n: 0, grupo() { return this.key.startsWith('fila') || this.key.startsWith('trio'); },
  tropa(k) { this.mostra(SEC && W > 980 ? 'trio' : 'fila', k); }, // com um painel aberto sobra uma faixa alta e estreita: três na frente e o tanque atrás
  // o que: 'fila' mostra a tropa da facção k; um tipo de unidade mostra só ela
  mostra(oque, k) { if (this.pede[0] === oque && this.pede[1] === k) return; this.pede = [oque, k]; const n = ++this.n; FVM.modelos([k]).then(() => n === this.n && this.pinta()).catch(() => {}); },
  pinta() {
    const [oque, k] = this.pede; if (!TER || !GEO.soldado || !GEO.soldado[k] || this.key === oque + k) return; this.key = oque + k; this.some(); const [lx, lz] = this.olha, solo = oque !== 'fila' && oque !== 'trio';
    const poe = (t, d, l, giro = 0) => { const D = TAB[k][t], x = this.p[0] + lx * d - lz * l, z = this.p[1] + lz * d + lx * l, e = { id: this.L.length + 3, t, k, D, m: new THREE.Group(), x, z, y: D.air ? (solo ? 1.6 : 4.6) : 0, aim: 0, yaw: Math.atan2(lx, lz) + giro, giro, mov: 0 }; e.aim = e.yaw; veste(e); if (GEO[t][k] && INF(t)) e.hull.geometry = GEO[t][k]; e.m.position.set(x, 0, z); scene.add(e.m); this.L.push(e); };
    if (solo) { poe(oque, 0, 0, .35); const b = new THREE.Box3().setFromObject(this.L[0].m), q = b.getSize(V()); this.dist = Math.max(q.y * 1.15, Math.hypot(q.x, q.z) * .8, 1.9) * 1.75; this.alvo = clamp(q.y * .46, .7, 2.4) + this.L[0].y; if (DEF[oque].air) this.alvo = 1.6; this.giro = 0; }
    else if (oque === 'trio') { poe('soldado', -.5, 0, 0); poe('guardiao', 1.1, -1.12, .2); poe('granadeiro', 1.1, 1.12, -.2); poe('tanque', 6.4, .4, -.6); this.dist = 8; this.alvo = 1.25; }
    else { FILA.forEach((t, i) => poe(t, Math.abs(i - 2) * .75, (i - 2) * 1.75, (i - 2) * -.12)); poe('tanque', 7, 4.6, -.5); poe('moto', 4.6, -4.4, .55); this.dist = 7.6; this.alvo = 1.55; }
  },
  some() { for (const e of this.L) drop(e); this.L = []; },
  passo(dt, now) {
    if (!this.L.length) this.pinta(); const solo = !this.grupo(); if (solo && !calm) this.giro += dt * .45; const cx = this.p[0], cz = this.p[1];
    for (const e of this.L) { e.yaw = e.aim = Math.atan2(this.olha[0], this.olha[1]) + e.giro + (solo ? this.giro : 0); assenta(e, dt); if (e.D.air) e.alt = TER.alt(e.x, e.z); e.hull.rotation.y = e.yaw; if (e.tur) e.tur.rotation.y = e.aim; e.m.position.set(e.x, e.y + e.alt + (paira(e) || e.D.air ? .12 + Math.sin(now / 520 + e.id) * .07 : 0), e.z); if (e.rig) { ANO.esc = 1; ANO.y = 0; FVM.rig.anima(e, dt, now, ANO); } if (e.t === 'caca' && Math.random() < .3) { const s = Math.sin(e.yaw), c = Math.cos(e.yaw); fire.emit({ x: e.x + s * 2, y: e.y + e.alt, z: e.z + c * 2, vx: s * 3, vz: c * 3, l: .25, a: .4, b: .1, c: PAL[e.k][0], d: PAL[e.k][1], o: .6 }); } }
    for (const e of E.values()) if (Math.hypot(e.x - cx, e.z - cz) < 14) e.m.visible = false; // a batalha do fundo não atravessa a cena
  },
  camera(dt) { // o painel aberto empurra o elenco para o espaço livre
    const [lx, lz] = this.olha, a = calm ? 0 : Math.sin(dem * .16) * .1, c = Math.cos(a), s = Math.sin(a), dx = lx * c - lz * s, dz = lx * s + lz * c, y0 = TER.alt(this.p[0], this.p[1]), k = this.quadro ? Math.min(1, dt * 5) : 1; this.quadro = 1; this.d = (this.d || this.dist) + (this.dist - (this.d || this.dist)) * k; this.h = (this.h || this.alvo) + (this.alvo - (this.h || this.alvo)) * k;
    const el = SEC && $('s-' + SEC), livre = W > 980 ? (el ? el.getBoundingClientRect().right : $('nav').getBoundingClientRect().right) : 0, alvo = Math.min(W * .4, livre / 2); this.desl += (alvo - this.desl) * k; const aperto = clamp((this.key.startsWith('fila') ? 1020 : this.key.startsWith('trio') ? 400 : 760) / Math.max(260, W - livre), 1, 2.8); this.ap = (this.ap || aperto) + (aperto - (this.ap || aperto)) * k;
    const D = this.d * (this.grupo() ? this.ap : clamp(this.ap * .8, 1, 1.7)), pos = V(this.p[0] - dx * D, y0 + this.h + .12 + D * .02, this.p[1] - dz * D); cam.setViewOffset(W, H, -this.desl, 0, W, H); return [pos, V(this.p[0], y0 + this.h + D * .035, this.p[1])];
  }
};
let SEC = '';
function start(n) {
  for (const e of E.values()) drop(e); E.clear(); for (const c of CORPOS) drop(c.e); CORPOS = []; limpaChao(); for (const c of CR.values()) scene.remove(c); CR.clear(); sel.clear(); ROTAS = []; groups = {}; fp = null; trans = null; place = null; S = null; ended = false; step = 0; firing = false; keys = {}; amove = false; cardKey = '';
  if (net) net.close(); net = n; team = n.team; raca = n.raca || [0, 1]; limpaBomba(); calaVoz(); calaIni(); iniAt = chefeB = 0; $('leg').hidden = true; vozSel = ''; const demo = n.demo; if (!demo) for (const t of TYPES) carregaVoz(minha() + t); mode = demo ? 'menu' : 'rts'; if (!demo) { PALCO.some(); PALCO.key = ''; cam.clearViewOffset(); } $('radio').hidden = true; radioT = 0; if (!demo) { const k = raca[1 - team]; for (const t of [...TYPES, 'chefe']) { carregaVoz('i' + k + t); carregaVoz(k + t); } if (!(n.missao >= 0) && !n.salvo) setTimeout(() => net === n && falaChefe('v'), 6000); }
  $('menu').hidden = !demo; $('hud').hidden = demo; $('end').hidden = true; $('fp').hidden = true; setFP(false); fogM.visible = !demo; view.visible = false; M = null; heroi = 0; document.body.classList.remove('solo'); $('obj').hidden = true; mood(0); 
  const b = BASE[team]; C = { x: b[0] + (team ? -6 : 6), z: b[1] + (team ? 8 : -6), h: 44 };
  despausa(); autoT = 0; if (!demo && !(n.missao >= 0) && !n.salvo) tip(tx('Selecione o soldado, o tanque ou o caça e aperte {entrar} para lutar em primeira pessoa.'), 12);
}
function drop(e) { scene.remove(e.m); if (e.rig) e.hull.skeleton.dispose(); }
// Quem cai não some: a tropa tomba, a máquina vira carcaça em chamas, o prédio desaba. CORPOS ainda se mexem; quando param,
// passam para CHAO e ficam até o fim da partida. Só somem os que o rio ou a lava levam e os mais antigos, acima do limite.
let quadroT = 0; // hora do último quadro desenhado
let CORPOS = [], CHAO = [], chaoT = 0; const FICA = 16, POSES = {}, ASSADO = {}, MONTES = new Map(), LIMITE = () => [120, 250, 400][quality], TINTA = ['metal', 'pedra', 'pele', 'louca'];
const M5 = new THREE.Matrix4(), Q5 = new THREE.Quaternion(), junta5 = (x, y, z, a, b, c, s = 1) => new THREE.Matrix4().compose(V(x, y, z), Q5.setFromEuler(EU.set(a, b, c, 'YXZ')), V(s, s, s));
// Congela o esqueleto caído numa malha comum. v: qual das quatro poses
function assa(n, t, k, v) {
  const id = n + k + v; if (ASSADO[id]) return ASSADO[id]; let P = POSES[t + k + v];
  if (!P) { const e = { id: v, t, k, D: TAB[k][t], x: 0, z: 0, yaw: 0, aim: 0 }, m = FVM.rig.novo(e); FVM.rig.anima(e, .05, 0, { esc: 1, y: 0, caido: 1.4 }); m.updateMatrixWorld(true); P = POSES[t + k + v] = m.skeleton.bones.map((b, i) => b.matrixWorld.clone().multiply(m.skeleton.boneInverses[i]).elements); m.skeleton.dispose(); }
  const g = GEO[n][k], A = g.attributes, N = A.position.count, p = new Float32Array(N * 3), q = new Int8Array(N * 4), I = A.skinIndex, J = A.skinWeight, o = new THREE.BufferGeometry();
  for (let i = 0; i < N; i++) { const x = A.position.getX(i), y = A.position.getY(i), z = A.position.getZ(i), a = A.normal.getX(i), b = A.normal.getY(i), c = A.normal.getZ(i), r = [0, 0, 0, 0, 0, 0]; for (const f of ['getX', 'getY', 'getZ', 'getW']) { const w = J[f](i); if (!w) continue; const m = P[I[f](i)]; for (let j = 0; j < 3; j++) { r[j] += w * (m[j] * x + m[4 + j] * y + m[8 + j] * z + m[12 + j]); r[3 + j] += w * (m[j] * a + m[4 + j] * b + m[8 + j] * c); } } const l = 127 / (Math.hypot(r[3], r[4], r[5]) || 1); for (let j = 0; j < 3; j++) { p[i * 3 + j] = r[j]; q[i * 4 + j] = r[3 + j] * l; } }
  o.setIndex(g.index); for (const a of ['color', 'aMat', 'aDet']) o.setAttribute(a, A[a]); o.setAttribute('position', new THREE.BufferAttribute(p, 3)); o.setAttribute('normal', new THREE.BufferAttribute(q, 4, true)); return ASSADO[id] = o;
}
const r3 = v => Math.round(v * 1e3) / 1e3;
// Tudo o que é preciso para redesenhar um caído, em números: serve também para o jogo salvo
function ficha5(c) { const { e } = c, h = e.hull, hum = c.tipo === 'bicho' && e.rig.d.hum, q = e.tur; return [e.t, e.k, e.id % 4, ...[e.x, e.m.position.y, e.z, hum ? (e.id % 4 ? 1.42 : -1.42) : h.rotation.x, h.rotation.y, h.rotation.z, h.position.y, h.scale.x, e.m.rotation.x, e.m.rotation.z, ...(q ? [q.position.x, c.tur ? Math.max(-.7, Math.min(q.position.y, c.tur.chao ? 9 : -.7)) : q.position.y, q.position.z, q.rotation.x, q.rotation.y] : [])].map(r3)]; }
function deita(f) {
  const [t, k, v, x, y, z, a, b, c, hy, s, ma, mc, ...q] = f, D = TAB[k][t], rig = !D.b && FVM.rig.tem(t, k), base = junta5(x, y, z, ma, 0, mc), casco = base.clone().multiply(junta5(0, hy, 0, a, b, c, s)), n = TINTA[k], P = [], poe = (nome, M, mat, r) => { if (GEO[nome]) P.push({ nome, M, mat, r }); };
  poe(t, casco, mats[n + (rig ? 'M' : 'Q')], rig); if (q.length) poe(t + '2', base.clone().multiply(junta5(...q, 0)), mats[n + 'Q']); if (t === 'central') poe('central_gira', base, mats[n + 'Q']); for (const [w, wx, wy, wz] of rodas(t, k)) poe(w, casco.clone().multiply(M5.makeTranslation(wx, wy, wz)), mats[n + 'Q']);
  CHAO.push({ f, t, k, v, x, y, z, r: D.r, P }); while (CHAO.length > LIMITE()) CHAO.shift(); chaoT = 0;
}
function limpaChao() { CHAO = []; for (const m of MONTES.values()) { scene.remove(m); m.dispose(); } MONTES.clear(); }
// Corpos iguais saem num desenho só. Refeito algumas vezes por segundo: entra quem está por perto, e os mais próximos usam o modelo completo.
function chao(dt) {
  if ((chaoT -= dt) > 0) return; chaoT = .25; if (!CHAO.length && !MONTES.size) return; const o = fp || C, R2 = (fp ? [55, 85, 120][quality] : C.h * 1.9 + 30) ** 2, L = new Map(); let finos = 0;
  for (const c of CHAO) { const dx = c.x - o.x, dz = c.z - o.z, d = dx * dx + dz * dz; if (d > R2) continue; const fino = fp && quality > 0 && d < 196 && finos < 8; if (fino) finos++;
    for (const p of c.P) { const n = !fino && GEO[p.nome + '_l'] && GEO[p.nome + '_l'][c.k] ? p.nome + '_l' : p.nome, g = p.r ? assa(n, c.t, c.k, c.v) : GEO[n][c.k] || GEO[n][0], id = g.uuid + p.mat.uuid; let l = L.get(id); if (!l) L.set(id, l = { g, mat: p.mat, M: [] }); l.M.push(p.M); } }
  for (const [id, m] of MONTES) if (!L.has(id)) m.visible = false;
  for (const [id, { g, mat, M }] of L) { let m = MONTES.get(id); if (!m || m.cabe < M.length) { if (m) { scene.remove(m); m.dispose(); } m = new THREE.InstancedMesh(g, mat, Math.max(8, M.length * 2)); m.cabe = Math.max(8, M.length * 2); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; scene.add(m); MONTES.set(id, m); } M.forEach((q, i) => m.setMatrixAt(i, q)); m.count = M.length; m.visible = true; m.instanceMatrix.needsUpdate = true; }
}
// ───────── Poderes ─────────
// Quem está com o poder ligado tem um anel no chão; quem está protegido, uma redoma. As partículas dizem o efeito.
const podM = {}, podMat = k => podM[k] || (podM[k] = new THREE.MeshBasicMaterial({ color: lin(COR[k]).multiplyScalar(1.8), transparent: true, opacity: .2, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })), domoG = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
function aura(e, now) {
  const on = e.pod < 0 && mode !== 'menu', P = PODER[e.k][e.t]; if (!on) { if (e.aura) e.aura.visible = false; return; }
  if (!e.aura) { e.aura = new THREE.Group(); const a = new THREE.Mesh(ringG, fm(COR[e.k], 1.7)); a.rotation.x = -Math.PI / 2; a.position.y = .16; a.scale.setScalar(e.D.r * 1.5 + .35); e.aura.add(a); if (P.d < .75) { const d = new THREE.Mesh(domoG, podMat(e.k)); d.scale.setScalar(e.D.r + 1.5); e.aura.add(d); } e.m.add(e.aura); }
  e.aura.visible = true; e.aura.position.y = e.D.air ? -1.2 : 0; e.aura.scale.setScalar(calm ? 1 : 1 + Math.sin(now / 130) * .06);
}
function ligaPoder(v) {
  const e = E.get(v[1]); if (!e) return; const P = PODER[e.k][e.t], y = v[4] + (e.D.air ? 0 : Math.max(0, TER.alt(v[3], v[5]))), p = V(v[3], y, v[5]), pal = PAL[e.k], R = P.raio || e.D.r + 1.2, n = calm ? 0 : P.raio ? 26 : 12;
  sound('poder', p, P.tremor ? 2 : 1); flash(p.x, y + 1.6, p.z, CLUZ[e.k], 3); const w = new THREE.Mesh(ringG, fm(COR[e.k], 1.7)); w.rotation.x = -Math.PI / 2; w.position.set(p.x, y + .22, p.z); scene.add(w); fx.push({ m: w, life: .45, t: 0, s: .4, grow: R / .45 });
  for (let i = 0; i < n; i++) { const a = i / n * 6.283; fire.emit({ x: p.x + Math.cos(a) * .6, y: y + .4, z: p.z + Math.sin(a) * .6, vx: Math.cos(a) * R * 1.4, vy: 1.4, vz: Math.sin(a) * R * 1.4, l: .6, a: .3, b: .05, c: pal[0], d: pal[1] }); }
  if (P.tremor) { for (let i = 0; i < 10; i++) { const a = Math.random() * 6.283, r = Math.random() * R; puff(p.x + Math.cos(a) * r, y + .3, p.z + Math.sin(a) * r, 1.4, DUST, 1.4, .5); } FVM.mapa.scorch(p.x, p.z, 3); if (fp && Math.hypot(fp.x - p.x, fp.z - p.z) < 20) shake = Math.max(shake, .6); }
}
// Quem, entre os escolhidos, já recarregou. O Médico e o Bruto só gastam o poder se houver em quem usar.
function usaPoder(t) {
  const ids = fp ? [fp.id] : units(), L = ids.map(i => E.get(i)).filter(e => e && PODER[e.k][e.t] && (!t || e.t === t)); if (!L.length) return tip('Selecione uma tropa para usar o poder', 2.5);
  const P0 = L.filter(e => !e.pod); if (!P0.length) return tip(L.some(e => e.pod < 0) ? 'O poder já está ligado' : 'Recarregando: ' + Math.min(...L.map(e => e.pod)) + ' s', 1.6);
  const util = e => { const P = PODER[e.k][e.t]; if (!P.raio) return true; for (const a of E.values()) if (Math.hypot(a.x - e.x, a.z - e.z) - a.D.r < P.raio && (P.cura ? a.team === team && VIVOS.includes(a.t) && a.hp < a.D.hp : a.team !== team && !a.D.air)) return true; return false; }, ok = P0.filter(util); if (!ok.length) return tip(P0[0].D.cura ? 'Ninguém ferido por perto' : 'Nenhum inimigo por perto', 2);
  net.send({ k: 'poder', ids: ok.map(e => e.id) }); if (fp) tip(PODER[ok[0].k][ok[0].t].nome, 1.5); else falaDe(ok.map(e => e.id), 'a');
}
// Os botões são criados uma vez; a contagem só troca o texto, para o clique não se perder
function pintaPoder(L) {
  for (const b of $('cmds').querySelectorAll('.pod')) { const G = L.filter(e => e.t === b.dataset.t), n = G.filter(e => !e.pod).length, on = G.filter(e => e.pod < 0), R = PODER[minha()][b.dataset.t].rec, falta = G.length ? Math.min(...G.map(e => Math.max(0, e.pod))) : 0, s = n ? (G.length > 1 ? n + (n > 1 ? ' prontos' : ' pronto') : 'pronto') : on.length ? 'ligado ' + Math.max(...on.map(e => -e.pod)) + ' s' : falta + ' s';
    const x = b.querySelector('small'); if (x.textContent !== s) x.textContent = s; b.classList.toggle('on', on.length > 0); b.setAttribute('aria-disabled', !n); b.lastElementChild.style.width = (n || on.length ? 0 : falta / R * 100) + '%'; }
}
function cai(e, v) {
  if (e.aura) e.aura.visible = false;
  const D = e.D, now = performance.now(); if (v[7] === 1 || document.hidden) return drop(e); if (CORPOS.length > 70) { const c = CORPOS.shift(); if (mode !== 'menu' && c.v7 !== 2) deita(ficha5(c)); drop(c.e); }
  const c = { e, t: 0, v7: v[7], vy: 0, fogo: 0, x: e.x, z: e.z }; e.m.visible = true; e.y = v[4]; if (e.cr) e.cr.visible = false; const n = ['metal', 'pedra', 'pele', 'louca'][e.k];
  if (e.rig && !D.air) c.tipo = 'bicho'; else if (D.b) c.tipo = 'predio'; else { c.tipo = D.air ? 'voa' : 'casco'; e.hull.material = e.rig ? FVM.rig.matS(e.k, 1) : mats[n + 'Q']; for (const m of [...(e.wheels || []), e.tur]) if (m) m.material = mats[n + 'Q']; c.gx = RN(1.6); c.gz = RN(3) || 1; }
  if (c.tipo === 'predio') for (const m of [e.hull, e.tur, e.spin]) if (m) m.material = mats[n + 'Q'];
  if (e.tur && !D.b) { c.tur = { vy: 7 + Math.random() * 3, vx: RN(4), vz: RN(4), g: RN(7), r: RN(5) }; } CORPOS.push(c);
}
function corpos(dt, now) {
  CORPOS = CORPOS.filter(c => {
    const { e } = c, D = e.D; c.t += dt; const t = c.t, vida = c.tipo === 'predio' ? 5 : FICA; if (mode !== 'menu' && c.v7 !== 2 && t > (c.tipo === 'bicho' ? 3 : vida)) { deita(ficha5(c)); drop(e); return false; } if (t > vida + 3) { drop(e); return false; } let y = e.alt || 0; const some = Math.max(0, t - vida);
    if (c.tipo === 'bicho') { if (t > .9 && !c.apagou) { c.apagou = 1; e.hull.material = FVM.rig.matS(e.k, 1); } ANO.esc = e.hull.scale.x; ANO.y = 0; ANO.caido = t; if (t < 1.4) FVM.rig.anima(e, dt, now, ANO); delete ANO.caido;
      if (e.gx !== undefined && !e.rig.d.voa) inclina(e, Math.min(1, t / .75)); /* o corpo deita na encosta */ if (e.rig.d.hum) { const k = Math.min(1, t / .75), q = k * k * (1 + .07 * Math.sin(Math.min(1, Math.max(0, t - .75) * 4) * Math.PI)); const frente = e.id % 4 === 0; e.hull.rotation.x = (frente ? -1.42 : 1.42) * q; y += .16 * q; if (!c.bateu && k >= 1) { c.bateu = 1; for (let i = 0; i < 5; i++) puff(e.x + RN(1.4), y + .1, e.z + RN(1.4), .5, DUST, 1, .4); } }
      else if (e.rig.d.voa) { const alt = e.rig.d.cy - .25; c.vy -= 11 * dt; c.h = Math.max(-alt, (c.h || 0) + c.vy * dt); if (c.h === -alt && c.vy < -1) { c.vy *= -.25; sparks(e.x, y + .2, e.z, 8, 5, PAL[e.k]); } y += c.h; e.hull.rotation.x = Math.min(1.1, t * 1.3) * (e.id % 2 ? 1 : -1); } }
    else if (c.tipo === 'predio') { const k = Math.min(1, t / 2.6); y -= k * k * D.r * 1.1; e.m.rotation.z = k * .16 * (e.id % 2 ? 1 : -1); e.m.rotation.x = k * .09; if (Math.random() < .5 && t < 4) puff(e.x + RN(D.r * 2), .6 + Math.random() * 2, e.z + RN(D.r * 2), 2.4, Math.random() < .5 ? DUST : SMK, 2.6, .6); }
    else if (c.tipo === 'voa') { if (!c.chao) { c.vy -= 9 * dt; e.y += c.vy * dt; const s = 9 * Math.exp(-t * .4); e.x -= Math.sin(e.yaw) * s * dt; e.z -= Math.cos(e.yaw) * s * dt; e.hull.rotation.z += c.gz * dt; e.hull.rotation.x -= .55 * dt; if (Math.random() < .8) { puff(e.x, e.y, e.z, .9, SMK, 2, .7); chama(e.x, e.y, e.z, .8, e.k); } const h = Math.max(0, TER.alt(e.x, e.z)); if (e.y < h + .4) { c.chao = 1; e.y = h + .35; boom(e.x, h + .5, e.z, 1.2, e.k ? PAL[e.k] : HOT); sound('die', V(e.x, h, e.z), 1.3); } } y = e.y; }
    else { e.hull.rotation.z += (.09 * (e.id % 2 ? 1 : -1) - e.hull.rotation.z) * Math.min(1, dt * 5); if (e.t === 'moto') { e.hull.rotation.z += (1.25 - e.hull.rotation.z) * Math.min(1, dt * 4); y += .15; } if (e.t === 'coletor' && e.k === 1) y -= .38 * Math.min(1, t * 1.5); /* o Cavador anda alto sobre as pernas */ const q = c.tur; if (q && !q.chao) { const p = e.tur.position; q.vy -= 16 * dt; p.x += q.vx * dt; p.z += q.vz * dt; p.y += q.vy * dt; e.tur.rotation.x += q.g * dt * .5; e.tur.rotation.y += q.r * dt; if (p.y < -.7 && q.vy < 0) { q.chao = 1; p.y = -.7; e.tur.rotation.x = .22; } } }
    if ((c.tipo === 'casco' || c.chao) && t < vida && (c.fogo -= dt) < 0) { c.fogo = .07; const k = 1 - t / vida, r = D.r * .7; if (Math.random() < .35 + k * .6) chama(e.x + RN(r), y + .7 + Math.random() * .5, e.z + RN(r), .5 + k * .7, e.k); if (Math.random() < .55) puff(e.x + RN(r), y + 1.6, e.z + RN(r), 1.1, SMK, 3, .55); }
    e.m.position.set(e.x, y - some * D.r * .5, e.z); return true;
  });
}
// Uma labareda curta, na cor da facção
const chama = (x, y, z, k, f) => { bolas.emit({ x, y, z, vx: RN(.5), vy: 1.2 + Math.random(), vz: RN(.5), l: .6 + Math.random() * .5, a: k * .55, b: k * 1.3, q: 1.1, e: .75, c: SMK, f: f > 1 ? PAL[f][1] : HOT[1], o: .5, s: 1.6 }); if (Math.random() < .12) flash(x, y + .6, z, f ? CLUZ[f] : '#ff9a48', 1.6 + k, 14, 5); };
function veste(e) {
  const { t, k, D } = e, mk = (n, p = e.m) => { const m = new THREE.Mesh(GEO[n][k] || GEO[n][0], matOf(k)); m.castShadow = m.receiveShadow = true; p.add(m); return m; }; e.hull = FVM.rig.novo(e); if (e.hull) e.m.add(e.hull); else e.hull = mk(t);
  e.hull.rotation.order = 'YXZ'; if (t === 'central') e.spin = mk('central_gira'); if (t === 'torre') e.tur = mk('torre2'); if (t === 'tanque') e.tur = mk('tanque2');
  if (RODAS[t]) e.wheels = rodas(t, k).map(([n, x, y, z, r]) => { const w = mk(n, e.hull); w.position.set(x, y, z); w.r = r; return w; });
}
const t9 = e => e.t === 'central' && e.team !== team;
function onSnap(s) {
  const now = performance.now(), novo = E.size > 0; S = s; if (s.raca) raca = s.raca; const alive = new Set();
  for (const r of s.e) {
    const id = r[0]; alive.add(id); let e = E.get(id);
    if (!e) {
      const t = TYPES[r[1]], k = raca[r[2]], D = TAB[k][t]; e = { id, t, D, k, team: r[2], x: r[3], y: r[4], z: r[5], yaw: r[6], aim: r[7], m: new THREE.Group(), a: 0 };
      veste(e); if (D.b && t !== 'alvo') { FVM.mapa.pad(id + ':' + r[3], r[3], r[5], D.r); CHAO = CHAO.filter(c => Math.hypot(c.x - r[3], c.z - r[5]) > D.r + 1); /* a obra limpa o terreno */ }
      if (t === 'coletor') { e.cr = new THREE.Mesh(crystal, mats.metal); e.cr.position.set(0, 2, .5); e.m.add(e.cr); }
      e.m.position.set(e.x, e.y, e.z); scene.add(e.m); E.set(id, e); if (novo && !D.b) e.team === team ? fala(t, 'p', e) : falaIni(e, 'v');
    }
    e.f = [e.x, e.y, e.z, e.yaw, e.aim]; e.to = [r[3], r[4], r[5], r[6], r[7]]; e.at = quadroT || now; /* conta desde o último quadro desenhado: contando de agora, todos paravam um quadro a cada estado recebido */ if (r[8] < e.hp) { e.hitAt = now; if (t9(e) && !chefeB && r[8] < e.D.hp * .6) { chefeB = 1; falaChefe('b'); } if (fp && fp.id === id) { if (hurtV < .6) sound('dano', cam.position); hurtV = 1; } } e.hp = r[8]; e.st = r[9]; e.mov = r[10]; e.pitch = r[11]; e.x2 = r[12]; e.drv = r[13]; e.esc = r[14] || 0; e.pod = r[15] || 0;
  }
  const mortos = new Map(); for (const v of s.ev) if (v[0] === 'd') mortos.set(v[1], v);
  for (const [id, e] of E) if (!alive.has(id)) { mortos.has(id) ? cai(e, mortos.get(id)) : drop(e); E.delete(id); sel.delete(id); }
  solids = ROCKS.concat(LAGOS); for (const e of E.values()) if (e.D.b) solids.push([e.to[0], e.to[2], e.D.r]); NODES.forEach((n, i) => { nodeMeshes[i].visible = s.n[i] > 0; if (s.n[i] > 0) solids.push([n[0], n[1], n[2]]); });
  for (const v of s.ev) event(v); crates(s.cx);
  if (fp && s.me === fp.id) fp.ok = 1; // só conta como perda depois que o servidor confirmou a posse
  if (fp && s.me !== fp.id && (fp.ok || now - fp.born > 3000)) { const solo = s.m && s.m.so; tip(E.has(fp.id) ? '' : solo ? 'Você caiu. A volta será num ponto seguro, longe do combate.' : 'Unidade perdida. Você voltou ao comando.', 4); leave(true); }
  if (s.m) missionSnap(s.m); if (fp && s.w && fp.ok) { if (fp.arma !== s.w[0]) setGun(s.w[0]); if (s.w[2] > 0 && !fp.rl) { fp.rl = 1; click(.25, 900); click(.31, 1500); click(ARMAS[fp.arma].rec * .55, 1100); click(ARMAS[fp.arma].rec * .82, 1700); click(ARMAS[fp.arma].rec * .88, 900); } else if (!s.w[2]) fp.rl = 0; fp.rt = s.w[2]; fp.mun = s.w[1]; }
  if (s.over && !ended) { ended = true; if (net.demo) setTimeout(() => net.demo && start(new LocalNet(1, true)), 3000); else finish(s.over.win === team, s.st); }
  if (mode !== 'menu') ui();
}
// Caixas de suprimento: amarela repõe munição, verde é kit médico
const CR = new Map(), crateG = new THREE.BoxGeometry(.9, .55, .62), crateM = new THREE.MeshStandardMaterial({ color: lin('#3b4345'), metalness: .7, roughness: .45 });
function crates(list) {
  const vivo = new Set();
  for (const [id, k, x, z] of list || []) { vivo.add(id); let c = CR.get(id); if (!c) { c = new THREE.Group(); c.k = k; c.n = id; const b = new THREE.Mesh(crateG, crateM); b.castShadow = true; const cor = fm(k ? '#ffd77a' : '#8dff8a', 2.4), f = new THREE.Mesh(boxG, cor); f.scale.set(.93, .09, .64); c.add(b, f); if (!k) for (const [w, d] of [[.42, .12], [.12, .42]]) { const p = new THREE.Mesh(boxG, cor); p.scale.set(w, .02, d); p.position.y = .285; c.add(p); } scene.add(c); CR.set(id, c); } c.position.x = x; c.position.z = z; }
  for (const [id, c] of CR) if (!vivo.has(id)) { scene.remove(c); CR.delete(id); }
}
const crystal = FVM.merge([[FVM.P.o(.4), 'OW', 0, 0, 0, 0, 0, 0, 1.4], [FVM.P.o(.26), 'OR', .3, -.1, .1]]), gasCan = FVM.merge([[FVM.P.s(.36, 2), 'GS', 0, 0, 0]]);

// ───────── Efeitos e som ─────────
const boxG = new THREE.BoxGeometry(1, 1, 1), FXM = {}, RN = k => (Math.random() - .5) * k;
const fm = (c, k = 1) => FXM[c + k] || (FXM[c + k] = new THREE.MeshBasicMaterial({ color: lin(c).multiplyScalar(k), fog: false }));
const HOT = [[6, 5.6, 4], [4, 1.5, .25]], TEAL = [[2, 6, 6], [.2, 2.2, 2.4]], LAVA = [[6, 3, .8], [3.5, .6, .05]], LIMA = [[3.6, 5.5, .9], [.9, 2, .1]], ROSA = [[6, 3.4, 5.6], [3, .5, 2.2]], PAL = [TEAL, LAVA, LIMA, ROSA], DUST = [.30, .17, .10], SMK = [.05, .045, .045];
function puff(x, y, z, k, c = SMK, l = 1.6, o = .6) { bolas.emit({ x: x + RN(k * .5), y, z: z + RN(k * .5), vx: RN(k), vy: .7 + Math.random() * k * .8, vz: RN(k), l: l * (.8 + Math.random() * .6), a: k * .55, b: k * 2.1, c: c === SMK ? SMK : c.map(v => v * .62), o: o * .9, k: 1 }); }
function sparks(x, y, z, n, v, pal) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, h = v * (.25 + Math.random() * .75) * .75; riscos.emit(x, y, z, Math.cos(a) * h, Math.random() * v * .7, Math.sin(a) * h, .25 + Math.random() * .55, .018 + Math.random() * .016, pal[0]); } }
// Explosão em camadas: clarão, bola de fogo, coluna que esfria, faíscas, onda de choque e terra levantada
function boom(x, y, z, k, pal = HOT) {
  const f = pal[1], chao = y < 3.5, h = Math.max(0, TER.alt(x, z)), longe = Math.hypot(x - cam.position.x, z - cam.position.z) > 130 ? .5 : 1;
  fire.emit({ x, y: y + k * .3, z, l: .08, a: k * 2, b: k * 3, c: pal[1], o: .5 });
  for (let i = 0; i < (5 + k * 6) * longe; i++) { const a = Math.random() * 6.283, e = Math.random() * 1.3, v = k * (2.4 + Math.random() * 3.2); bolas.emit({ x: x + RN(k * .5), y: y + RN(k * .3), z: z + RN(k * .5), vx: Math.cos(a) * Math.cos(e) * v, vy: Math.sin(e) * v * .8 + .6, vz: Math.sin(a) * Math.cos(e) * v, l: .75 + Math.random() * .7 + k * .12, a: k * .8, b: k * (1.9 + Math.random()), q: 1.15 + Math.random() * .3, e: .55 + Math.random() * .25, c: SMK, f, o: .85, s: 1.4, k: 3.4 }); }
  for (let i = 0; i < (2 + k * 3) * longe; i++) bolas.emit({ x: x + RN(k), y: y + Math.random() * k * .6, z: z + RN(k), vx: RN(1.2), vy: 1.3 + Math.random() * k, vz: RN(1.2), l: 2 + Math.random() * 1.4 + k * .4, a: k * .9, b: k * (2.4 + Math.random() * 1.2), q: .7, e: .2, c: [.075, .066, .062], f, o: .62, s: .5, k: .9 });
  if (chao) { for (let i = 0; i < (5 + k * 4) * longe; i++) { const a = Math.random() * 6.283, s = k * (4 + Math.random() * 3); bolas.emit({ x: x + Math.cos(a) * k * .4, y: h + .35, z: z + Math.sin(a) * k * .4, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: .5, l: 1 + Math.random() * .7, a: k * .5, b: k * (1.6 + Math.random() * .6), c: DUST.map(v => v * .62), o: .42, k: 2.6, s: .2 }); }
    for (let i = 0; i < 4 + k * 3; i++) { const a = Math.random() * 6.283, s = k * (1 + Math.random() * 2); smoke.emit({ x, y: h + .3, z, vx: Math.cos(a) * s, vy: 4 + Math.random() * 4 * Math.sqrt(k), vz: Math.sin(a) * s, l: .8 + Math.random() * .5, a: .22 * k, b: .7 * k, c: DUST.map(v => v * .5), o: .8, g: 13 }); }
    if (k > .7 && !calm && fx.length < 150) { const w = new THREE.Mesh(ringG, ondaM()); w.material.opacity = .28; w.rotation.x = -Math.PI / 2; w.position.set(x, h + .18, z); scene.add(w); fx.push({ m: w, life: .3, t: 0, s: k * .6, grow: k * 13, some: .28 }); } FVM.mapa.scorch(x, z, k * 1.9); }
  sparks(x, y, z, 10 + k * 12, 10 * Math.sqrt(k) + 5, pal); flash(x, y + 1.2, z, pal === HOT ? '#ffae5c' : CLUZ[PAL.indexOf(pal)] || '#ffb060', 3 + k * 2.6, 20 + k * 8, 6);
  const d = cam.position.distanceTo(V(x, y, z)); if (fp && d < 40) shake = Math.max(shake, k * .5 * (1 - d / 40));
}
// Destroços: pedaços da unidade voam, quicam, soltam fumaça ou brasa e afundam no chão depois de um tempo
function wreck(x, y, z, k, n, s) { if (fx.length > 160) return; for (let i = 0; i < n; i++) { const m = new THREE.Mesh(FVM.CHUNK[k][i % 3], matOf(k)); m.castShadow = true; m.scale.setScalar(s * (.6 + Math.random() * .6)); m.position.set(x + RN(s), y + 1 + Math.random() * s, z + RN(s)); m.rotation.set(Math.random() * 6, Math.random() * 6, 0); scene.add(m); const a = Math.random() * 6.3, v = 3 + Math.random() * 6; fx.push({ m, life: 14 + Math.random() * 4, t: 0, vel: V(Math.cos(a) * v, 5 + Math.random() * 7, Math.sin(a) * v), g: 20, spin: RN(14), deb: 1, k }); } }
function ping(x, z, c) { const m = new THREE.Mesh(ringG, fm(c, 1.6)); m.rotation.x = -Math.PI / 2; m.position.set(x, .2 + TER.alt(x, z), z); scene.add(m); fx.push({ m, life: .45, t: 0, s: 1.6, grow: -3 }); }
function event(v) {
  if (document.hidden) return; if (v[0] === 'P') return ligaPoder(v);
  if (v[0] === 'p') { const p = V(v[3], v[4], v[5]); sparks(p.x, p.y + .3, p.z, 8, 3, v[2] ? [[6, 5, 1.5], [2, 1.2, .2]] : [[2, 6, 2.5], [.3, 2, .4]]); if (fp && v[1] === fp.id) { click(0, 1300); click(.07, 1900); click(.14, 2500); tip(v[2] ? (v[6] ? 'Base: munição reabastecida' : 'Munição reabastecida') : 'Kit médico: vida recuperada', 2); } return; }
  if (v[0] === 'c') { // cura (verde, partículas subindo) e conserto (solda com faíscas)
    const a = E.get(v[1]), e = E.get(v[2]); if (!a || !e) return; const me = fp && fp.id === a.id && !tpv, h = e.D.b ? 2 : e.D.r * .7 + .5, y0 = a.y + (a.alt || 0) + 1.25, y1 = e.y + (e.alt || 0) + h, s = Math.sin(a.yaw), c = Math.cos(a.yaw), x0 = a.x - s * .7, z0 = a.z - c * .7; a.agir = performance.now();
    const dx = a.x - e.x, dz = a.z - e.z, d = Math.hypot(dx, dz) || 1, px = e.x + dx / d * e.D.r * .85, pz = e.z + dz / d * e.D.r * .85;
    if (v[3]) { const n = me ? 5 : 9, C0 = [[1.2, 5, 1.8], [5, 3, .7], LIMA[0], ROSA[0]][e.k], C1 = [[.15, 1.8, .5], [2.4, .9, .1], LIMA[1], ROSA[1]][e.k]; for (let i = 0; i < n; i++) { const k = (i + Math.random()) / n; fire.emit({ x: x0 + (e.x - x0) * k + RN(.12), y: y0 + (y1 - y0) * k + Math.sin(k * 3.1) * .25, z: z0 + (e.z - z0) * k + RN(.12), vy: .25, l: .32, a: .16, b: .04, c: C0, d: C1, o: .8 }); } for (let i = 0; i < 3; i++) fire.emit({ x: e.x + RN(e.D.r * 1.6), y: y1 - .7 + Math.random() * .8, z: e.z + RN(e.D.r * 1.6), vy: 1.3, l: .8, a: .22, b: .05, c: C0, d: C1 }); }
    else { const y = Math.min(y1, y0 + 1.5); sparks(px + RN(.5), y + RN(.5), pz + RN(.5), 7, 6, [[7, 6, 3.5], [4, 1.4, .2]]); fire.emit({ x: px, y, z: pz, l: .16, a: .7, b: .25, c: [3, 5, 7], o: .9 }); if (Math.random() < .35) flash(px, y, pz, '#9fd4ff', 2.2); if (Math.random() < .3) puff(px, y, pz, .4, SMK, 1, .3); }
    if (!(a.somC > performance.now())) { a.somC = performance.now() + (v[3] ? 900 : 420); sound(v[3] ? 'cura' : 'solda', V(e.x, y1, e.z), .5); } return;
  }
  if (v[0] === 'b') { const own = fp && v[1] === fp.id, p = V(v[3], v[4], v[5]), e = E.get(v[1]); if (own) { kick = 1; falaFP('a'); if (v[9] === 2) hitT = .18; } if (e) { e.kick = 1; e.tiroAt = performance.now(); if (e.team !== team) falaIni(e, 'a'); } sparks(p.x, p.y, p.z, 5, 5, PAL[e ? e.k : 0]); sound('bite', p); return; }
  if (v[0] === 'n' || v[0] === 'N' || v[0] === 'a') return bombaEv(v);
  if (v[0] === 'd' && !DEF[v[2]].b) { // quem abateu comemora; o inimigo que cai se despede
    if (fp && v[6] !== team && now1() - tiroMeu < 1500 && ouvido(v[3], v[5]) < 80) falaFP('k'); else if (fp && v[6] === team && ouvido(v[3], v[5]) < 45) falaFP('d', { t: v[2], id: -1, x: v[3], y: v[4], z: v[5] });
    if (v[6] !== team) falaIni({ t: v[2], k: raca[v[6]], x: v[3], y: v[4], z: v[5] }, 'd'); else if (!v[7]) { let b = null, bd = 32; for (const o of E.values()) if (o.team !== team && !o.D.b && o.D.army) { const d = Math.hypot(o.x - v[3], o.z - v[5]); if (d < bd) { bd = d; b = o; } } if (b) falaIni(b, 'k'); }
  }
  if (v[0] === 's') {
    const [, id, t, , , , bx, by, bz, hit] = v, mineFP = fp && id === fp.id, e = E.get(id), fala1 = mineFP ? hit >= 2 && falaFP('a') : fp && e && e.team === team && !e.D.b && Math.random() < .12 && ouvido(e.x, e.z) < 45 && falaFP('a', e), k = e ? e.k : 0, pal = PAL[k], inf = !!DEF[t].armas, w = v[11] !== undefined ? v[11] : inf ? DEF[t].armas[0] : 0, big = t === 'tanque' || (inf && w === 3); let a = V(v[3], v[4] + (e && e.alt || 0), v[5]); const b = V(bx, by + (by < 4 ? TER.alt(bx, bz) : 0), bz); /* tiros acompanham a altura visual (ponte, leito) */
    if (mineFP && !tpv) { a = (inf ? V(view.position.x + .11, view.position.y - .11, -1.1) : t === 'moto' ? V((kickS = -kickS) * .34, -.61, -1.8) : V(big ? 0 : (kickS = -kickS) * .9, big ? -.7 : -.26, big ? -4 : -1.6)).applyMatrix4(cam.matrixWorld); if (hit >= 2) { hitT = .18; tiroMeu = now1(); crit = hit === 3 ? .35 : crit; if (hit === 3) click(0, 2600); } if (inf && w === 4) kick = Math.min(.35, kick + .12); else if (inf) { if (fp.shotT !== S.t || w !== 1) { fp.tiro = performance.now(); fp.giro += Math.PI / 3; clarao.rotation.z = Math.random() * 6; clarao.scale.setScalar([.2, .34, .3, .36][w] * (.8 + Math.random() * .4)); if (k) ; else if (w === 0 || w === 2) w ? setTimeout(() => fp && fp.arma === 2 && capsula(2), 480) : capsula(0); else if (w === 1) setTimeout(() => fp && fp.arma === 1 && capsula(1), 300);  const c = ARMAS[w].coice * (1 - zoom * .45); recP += c; recY += RN(c * .9); } kick = Math.min(1, kick + [.3, 1, 1, .9][w]); bloomC = Math.min(1, bloomC + [.22, 1, 1, .8][w]); } else { kick = big ? 1 : .35; if (big) shake = .6; } }
    else { if (e && e.team !== team && !e.D.b) falaIni(e, 'a'); const u = e ? (e.tur || e.D.b ? e.aim : e.yaw) : 0, l = big ? 3.9 : t === 'caca' ? 1.2 : t === 'torre' ? 2.4 : 1; a.x -= Math.sin(u) * l; a.z -= Math.cos(u) * l; if (big) a.y += .4; if (e) { e.kick = 1; e.tiroAt = performance.now(); } }
    if (inf && w === 4) return jato(a, b, k, mineFP);
    const snp = inf && w === 2, d = a.distanceTo(b), len = Math.min(d, big ? 5 : snp ? 26 : 3.2), m = new THREE.Mesh(boxG, fm(CTIRO[k], big ? 7 : 5)), gr = big ? .12 : snp ? .04 : .028; m.scale.set(gr, gr, len); m.position.copy(a); m.lookAt(b); scene.add(m);
    const dir = b.clone().sub(a).normalize(), life = Math.max(.02, Math.min((d - len) / 210, .4)); m.position.addScaledVector(dir, len / 2); fx.push({ m, life, t: 0, vel: dir.multiplyScalar(210), line: 1, end: b, big, pal });
    fire.emit({ x: a.x, y: a.y, z: a.z, l: .07, a: big ? 1.6 : .5, b: big ? 3 : .9, c: pal[0], o: mineFP ? .5 : 1 }); if (big) { for (let i = 0; i < 4; i++) puff(a.x, a.y, a.z, .8, DUST, .8, .35); flash(a.x, a.y, a.z, CLUZ[k], 5); } else if (Math.random() < .3) flash(a.x, a.y, a.z, CLUZ[k], 1.6);
    if (inf && mineFP) { if (!(w === 1 && fp.shotT === S.t)) sample(['fuzil', 'escopeta', 'agulha', 'pesado'][w], a, [.5, .8, .85, .8][w], k ? .82 : 1, 1); fp.shotT = S.t; }
    else if (t === 'caca' || t === 'torre') sound('zap', a, 1); else if (!(inf && w === 1 && Math.random() < .85)) sample(big ? 'pesado' : w === 1 ? 'escopeta' : w === 2 ? 'agulha' : 'fuzil2', a, big ? 1 : .5, big ? .6 : k ? .85 : 1, mineFP ? 1 : 0);
  } else if (v[7] === 1) { const y = aguaY(v[3], v[5]); for (let i = 0; i < 16; i++) smoke.emit({ x: v[3] + RN(1.6), y, z: v[5] + RN(1.6), vx: RN(2.4), vy: 2 + Math.random() * 3.5, vz: RN(2.4), l: .8 + Math.random() * .5, a: .4, b: 1.7, c: [.78, .84, .85], o: .75, g: 6 }); sound('die', V(v[3], y, v[5]), .5);
  } else { const D = DEF[v[2]], rk = raca[v[6]], k = D.b ? 3 : v[2] === 'tanque' ? 1.7 : D.inf ? .55 : 1.1, pal = v[7] === 2 ? LAVA : rk ? PAL[rk] : HOT, leve = D.inf || v[2] === 'cria'; if (!leve) boom(v[3], v[4] + 1, v[5], k, pal); else { sparks(v[3], v[4] + 1, v[5], 9, 5, pal); for (let i = 0; i < 3; i++) bolas.emit({ x: v[3] + RN(.5), y: v[4] + .9, z: v[5] + RN(.5), vx: RN(1.4), vy: .7, vz: RN(1.4), l: .7 + Math.random() * .4, a: .3, b: 1.1, q: rk ? .75 : 0, e: .5, c: rk ? pal[1].map(v => v * .05) : DUST.map(v => v * .6), f: pal[1], o: .5 }); if (rk === 3) flash(v[3], v[4] + 1.4, v[5], CLUZ[3], 5); }
    if (!calm && v[7] !== 2 && !(leve && !rk)) wreck(v[3], v[4], v[5], rk, D.b ? 12 : v[2] === 'tanque' || v[2] === 'bruto' ? 7 : D.inf || v[2] === 'cria' ? 2 : 4, D.b ? 2.2 : 1); if (D.b) for (let i = 1; i < 5; i++) setTimeout(() => E.size && boom(v[3] + RN(6), 1 + Math.random() * 3, v[5] + RN(6), 1.4, pal), i * 130); sound('die', V(v[3], v[4], v[5]), k); }
}
// Lança-chamas: labaredas que saem do bico, abrem e sobem; ácido no Micélio, luz na Auréola
function jato(a, b, k, meu) {
  const d = b.clone().sub(a), L = Math.max(1, d.length()), v = L / .36, c = k ? PAL[k] : [[7, 4.2, 1], [3.2, .7, .05]]; d.normalize(); const n = meu ? 3 : 7;
  for (let i = 0; i < n; i++) { const q = v * (.75 + Math.random() * .4); bolas.emit({ x: a.x + RN(.06), y: a.y + RN(.06), z: a.z + RN(.06), vx: d.x * q * 1.25 + RN(1.6), vy: d.y * q * 1.25 + RN(1.2) + .4, vz: d.z * q * 1.25 + RN(1.6), l: .38 + Math.random() * .2, a: meu ? .1 : .2, b: 1.2 + Math.random() * .9, q: 1.3, e: .95, c: SMK, f: c[1], o: .5, s: 2.5, k: 1.3 }); }
  if (Math.random() < .25) puff(b.x, b.y, b.z, .6, k > 1 ? c[1].map(v => v * .06) : SMK, 1.1, .3); if (Math.random() < .2) flash(b.x, b.y + .5, b.z, k ? CLUZ[k] : '#ff9a40', 2.4); if (performance.now() > (jato.t || 0)) { jato.t = performance.now() + 130; sound('fogo', a); }
}

// ───────── Bomba atômica ─────────
let BOM = [], RAD = [], CLR = 0; const anelM = new THREE.MeshBasicMaterial({ color: lin('#ff4a2c').multiplyScalar(1.8), transparent: true, opacity: .8, depthWrite: false, fog: false, side: THREE.DoubleSide }), ondaM = () => new THREE.MeshBasicMaterial({ color: lin('#ffe2b0').multiplyScalar(1.6), transparent: true, opacity: .7, depthWrite: false, fog: false, side: THREE.DoubleSide });
function limpaBomba() { for (const b of BOM) scene.remove(b.m, b.r, b.r2); BOM = []; RAD = []; CLR = 0; }
function bombaEv(v) {
  if (v[0] === 'a') { click(0, 1500); click(.12, 2100); click(.24, 2700); return tip(nome('bomba', team) + ' pronta. Selecione o prédio ' + nome('silo', team) + ' e clique em Lançar.', 6); }
  if (v[0] === 'n') { // lançamento: míssil sobe do silo e cai no alvo
    const [, , tm, bx, bz, x, z, q] = v, k = raca[tm], m = new THREE.Mesh(GEO.missil[k], matOf(k)), an = () => { const r = new THREE.Mesh(ringG, anelM); r.rotation.x = -Math.PI / 2; r.position.set(x, .3 + Math.max(0, TER.alt(x, z)), z); scene.add(r); return r; }; m.castShadow = true; scene.add(m); if (tm !== team) setTimeout(() => falaChefe('n'), 3400); BOM.push({ m, r: an(), r2: an(), bx, bz, x, z, q, t: 0, k, tm });
    tip(tm === team ? 'Lançamento confirmado. Impacto em ' + q + ' segundos.' : 'Alerta nuclear! Tire suas tropas do círculo vermelho.', 7); sirene(); return;
  }
  const [, , , x, z] = v, lp = fp || C, d = Math.hypot(x - lp.x, z - lp.z); BOM = BOM.filter(b => { if (Math.hypot(b.x - x, b.z - z) > 1) return true; scene.remove(b.m, b.r, b.r2); return false; });
  RAD.push({ x, z, t: BOMBA.rad }); CLR = calm ? .22 : clamp(1.15 - d / 150, .25, 1); shake = calm ? 0 : Math.max(shake, 2.6 * clamp(1.2 - d / 130, .1, 1)); flash(x, 9, z, '#ffd9a0', 34, 150, 1.5); FVM.mapa.scorch(x, z, BOMBA.raio * .95); FVM.mapa.scorch(x + 2, z - 1, BOMBA.raio * .6); sound('bomba', V(x, 4, z), 3);
  const w = new THREE.Mesh(ringG, ondaM()); w.rotation.x = -Math.PI / 2; w.position.set(x, .8, z); scene.add(w); fx.push({ m: w, life: 1.5, t: 0, s: 1, grow: BOMBA.raio * 1.5, some: .7 });
  for (let i = 0; i < 46; i++) { const a = Math.random() * 6.3, e = Math.random() * 1.4, q = 5 + Math.random() * 13; bolas.emit({ x: x + RN(5), y: 2 + Math.random() * 4, z: z + RN(5), vx: Math.cos(a) * Math.cos(e) * q * 1.3, vy: Math.sin(e) * q + 3, vz: Math.sin(a) * Math.cos(e) * q * 1.3, l: 1.8 + Math.random() * 1.6, a: 5, b: 11 + Math.random() * 6, q: 1.4, e: .7, c: [.1, .08, .07], f: [6, 2.4, .4], o: .9, k: 1.8, s: 2 }); }
  for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283; bolas.emit({ x: x + Math.cos(a) * 3, y: 1, z: z + Math.sin(a) * 3, vx: Math.cos(a) * 30, vy: .6, vz: Math.sin(a) * 30, l: 2.6 + Math.random(), a: 3, b: 9, c: DUST.map(v => v * .6), o: .6, k: 1.5 }); }
  const J = net; for (let s = 0; s < 26; s++) setTimeout(() => { if (net !== J || document.hidden) return; const h = Math.min(1, s / 13) * 12; // coluna sobe e o chapéu se abre
    for (let i = 0; i < 3; i++) { bolas.emit({ x: x + RN(3), y: h * Math.random(), z: z + RN(3), vx: RN(1), vy: 2 + Math.random() * 1.6, vz: RN(1), l: 4 + Math.random() * 1.8, a: 3, b: 6, q: s < 9 ? 1 : .55, e: .3, c: s < 9 ? [.15, .09, .055] : [.09, .075, .066], f: [5, 1.7, .25], o: .8, k: .5 }); }
    if (s > 6) for (let i = 0; i < 5; i++) { const a = Math.random() * 6.283, q = 3.5 + Math.random() * 4; bolas.emit({ x: x + Math.cos(a) * 3, y: h + RN(2.5), z: z + Math.sin(a) * 3, vx: Math.cos(a) * q, vy: .7 + Math.random() * .8, vz: Math.sin(a) * q, l: 5 + Math.random() * 2.2, a: 4.5, b: 10.5, q: s < 20 ? 1.05 : .5, e: .32, c: [.1, .08, .07], f: [5, 1.7, .25], o: .85, k: .5 });  } }, 90 + s * 95);
}
function bombas(dt, now) {
  for (const b of BOM) { b.t += dt; const k = b.t / b.q, pul = calm ? 1 : 1 + .05 * Math.sin(now / 130); b.r.scale.setScalar(BOMBA.raio * pul); b.r2.scale.setScalar(Math.max(.5, BOMBA.raio * (1 - k)));
    if (k < .45) { const y = 3 + 70 * (k / .45) ** 2.4; b.m.position.set(b.bx, y, b.bz); b.m.rotation.set(0, b.t, 0); b.m.visible = true; for (let i = 0; i < 2; i++) { fire.emit({ x: b.bx + RN(.4), y: y - 2, z: b.bz + RN(.4), vy: -7, l: .35, a: 1.4, b: .4, c: b.k ? PAL[b.k][0] : HOT[0], d: b.k ? PAL[b.k][1] : HOT[1] }); } if (y < 45) puff(b.bx, y - 3, b.bz, 1.4, [.3, .27, .25], 2.4, .5); }
    else if (k > .8) { const y = 1 + (1 - k) / .2 * 90; b.m.position.set(b.x, y, b.z); b.m.rotation.set(Math.PI, b.t, 0); b.m.visible = true; fire.emit({ x: b.x + RN(.4), y: y + 2.4, z: b.z + RN(.4), vy: 9, l: .4, a: 1.5, b: .3, c: b.k ? PAL[b.k][0] : HOT[0], d: b.k ? PAL[b.k][1] : HOT[1] }); puff(b.x, y + 3, b.z, 1.1, [.3, .27, .25], 1.6, .4); } else b.m.visible = false; }
  RAD = RAD.filter(q => { q.t -= dt; if (Math.random() < .5) { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * BOMBA.radRaio, x = q.x + Math.cos(a) * d, z = q.z + Math.sin(a) * d; Math.random() < .45 ? puff(x, .6, z, 1.5, [.16, .19, .05], 2.6, .3) : fire.emit({ x, y: .3, z, vy: 1 + Math.random(), l: 1.2, a: .16, b: .05, c: [3, 4, .6], d: [1.6, .9, .05] }); } return q.t > 0; });
  CLR = Math.max(0, CLR - dt * (CLR > .5 ? .55 : .38));
}
const vejo = (x, z) => [...E.values()].some(e => e.team === team && Math.hypot(e.x - x, e.z - z) < e.D.vis);
let AC, SAI, MESTRE, noise, kickS = 1, crit = 0, eng = null;
// Som da máquina que você pilota: dois osciladores filtrados e um chiado; o tom sobe com a velocidade.
// [tom parado, tom por velocidade, brilho, volume, chiado]
const MOTOR = { moto: [34, 4.2, 380, .085, .01], tanque: [27, 2.6, 260, .085, .03], coletor: [44, 3.4, 420, .085, .015], caca: [62, 1.6, 700, .06, .13] }, ONDA = [['sawtooth', 'square'], ['sawtooth', 'triangle'], ['triangle', 'sawtooth'], ['sine', 'triangle']];
let engV = 0, engX = 0, engZ = 0;
function motor(dt) {
  const P = fp && MOTOR[fp.t], on = P && AC && !muted && !document.hidden && mode === 'fp' && !ended; if (fp) { const d = Math.hypot(fp.x - engX, fp.z - engZ) / Math.max(dt, .004); engX = fp.x; engZ = fp.z; if (d < 60) engV += (d - engV) * Math.min(1, dt * 6); } if (on && eng && eng.t !== fp.t) { const e = eng; eng = null; e.para(); }
  if (on && !eng) { const o = AC.createOscillator(), o2 = AC.createOscillator(), f = AC.createBiquadFilter(), g = AC.createGain(); const n = AC.createBufferSource(), nf = AC.createBiquadFilter(), ng = AC.createGain(); [o.type, o2.type] = ONDA[minha()]; n.buffer = noise; n.loop = true; nf.type = 'bandpass'; nf.Q.value = .6; nf.frequency.value = 600; ng.gain.value = 0; f.type = 'lowpass'; f.frequency.value = 400; g.gain.value = 0; o.connect(f); o2.connect(f); f.connect(g).connect(SAI); n.connect(nf).connect(ng).connect(SAI); o.start(); o2.start(); n.start();
    eng = { o, o2, f, g, nf, ng, t: fp.t, para() { const t = AC.currentTime; g.gain.setTargetAtTime(0, t, .05); ng.gain.setTargetAtTime(0, t, .05); setTimeout(() => { o.stop(); o2.stop(); n.stop(); }, 300); } }; }
  if (!eng) return; if (!on) { const e = eng; eng = null; return e.para(); }
  const t = AC.currentTime, v = Math.min(30, engV), k = [1, .8, .72, 1.9][minha()], w = 1 + Math.sin(t * 9) * (minha() === 2 ? .09 : .012); eng.o.frequency.setTargetAtTime((P[0] + v * P[1]) * k * w, t, .08); eng.o2.frequency.setTargetAtTime((P[0] + v * P[1]) * k * (minha() === 3 ? 1.503 : .5), t, .08); eng.f.frequency.setTargetAtTime(P[2] + v * 55, t, .1); eng.g.gain.setTargetAtTime(P[3] * (.55 + Math.min(1, v / 12) * .6), t, .1); eng.nf.frequency.setTargetAtTime(500 + v * 45, t, .1); eng.ng.gain.setTargetAtTime(P[4] * (.4 + Math.min(1, v / 14)), t, .12);
}
function audio() { if (AC) return; try { AC = new (window.AudioContext || window.webkitAudioContext)(); noise = AC.createBuffer(1, AC.sampleRate, AC.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; SAI = AC.createDynamicsCompressor(); SAI.threshold.value = -16; SAI.knee.value = 12; SAI.ratio.value = 6; SAI.attack.value = .004; SAI.release.value = .16; const g = MESTRE = AC.createGain(); g.gain.value = .9 * OPT.vol; SAI.connect(g).connect(AC.destination); samples(); } catch (e) { AC = null; } }
let voices = 0; const BUF = {};
async function samples() { for (const n of ['fuzil', 'fuzil2', 'escopeta', 'agulha', 'pesado']) try { BUF[n] = await AC.decodeAudioData(await (await fetch('a/' + n + '.mp3')).arrayBuffer()); } catch (e) {} }
function vol(p) { const d = cam.position.distanceTo(p) - (mode === 'rts' ? C.h * .8 : 0); return clamp(1 - d / 95, 0, 1) ** 2; }
function out(v, p, L) { const g = AC.createGain(); let o = g; if (AC.createStereoPanner && p) { const q = p.clone().applyMatrix4(cam.matrixWorldInverse), s = AC.createStereoPanner(); s.pan.value = clamp(q.x / (Math.abs(q.z) + Math.abs(q.x) + 6), -.8, .8); g.connect(s); o = s; } o.connect(SAI); g.gain.value = v; voices++; setTimeout(() => voices--, L * 1000); return g; }
function sample(n, p, v, rate = 1, own = 0) { if (!AC || muted || mode === 'menu' || voices > 16) return; const k = (own ? 1 : vol(p) * (fp ? .85 : .6)) * v; if (k < .01) return; const b = BUF[n]; if (!b) return sound(own ? 'gun' : 'zap', p); const s = AC.createBufferSource(); s.buffer = b; s.playbackRate.value = rate * (.95 + Math.random() * .1); const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = own ? 14000 : 1200 + vol(p) * 9000; s.connect(f).connect(out(k, own ? null : p, b.duration / rate * .6)); s.start(); }
function click(at, f) { if (!AC || muted) return; const t = AC.currentTime + at, o = AC.createBufferSource(), q = AC.createBiquadFilter(), g = AC.createGain(); o.buffer = noise; q.type = 'bandpass'; q.Q.value = 3; q.frequency.value = f * 2; g.gain.setValueAtTime(.22, t); g.gain.exponentialRampToValueAtTime(.001, t + .06); o.connect(q).connect(g).connect(SAI); o.start(t, Math.random() * .5, .07); }
// Dentro da unidade tudo está perto do ouvido: passos, golpes e tiros soam mais fortes do que vistos do alto
const DENTRO = () => fp ? 2.1 : 1;
function sound(k, p, s = 1) {
  if (k === 'cura' || k === 'solda') { // cura: dois tons suaves subindo; solda: chiado elétrico
    if (!AC || muted || mode === 'menu' || voices > 14) return; const v = vol(p) * s * DENTRO(), t = AC.currentTime; if (v < .01) return; const g = out(1, p, .5), e = AC.createGain(); e.connect(g);
    if (k === 'cura') { e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(v * .07, t + .06); e.gain.exponentialRampToValueAtTime(.0005, t + .5); for (const [f, d] of [[620, 0], [930, .09]]) { const o = AC.createOscillator(); o.frequency.setValueAtTime(f, t + d); o.frequency.linearRampToValueAtTime(f * 1.12, t + d + .3); o.connect(e); o.start(t + d); o.stop(t + .52); } }
    else { const n = AC.createBufferSource(), f = AC.createBiquadFilter(), m = AC.createOscillator(), mg = AC.createGain(); n.buffer = noise; n.loop = true; f.type = 'bandpass'; f.frequency.value = 4200; f.Q.value = 1.5; e.gain.setValueAtTime(v * .1, t); e.gain.exponentialRampToValueAtTime(.0005, t + .4); m.type = 'square'; m.frequency.value = 58; mg.gain.value = v * .07; m.connect(mg).connect(e.gain); n.connect(f).connect(e); n.start(t); n.stop(t + .42); m.start(t); m.stop(t + .42); } return;
  }
  if (k === 'poder') { // um zumbido que sobe e abre; o tremor desce
    if (!AC || muted || mode === 'menu' || voices > 14) return; const v = vol(p) * DENTRO(), t = AC.currentTime; if (v < .01) return; const g = out(1, p, .6), e = AC.createGain(), f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(3200, t + .3); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(v * .09, t + .05); e.gain.exponentialRampToValueAtTime(.0005, t + .55); f.connect(e).connect(g);
    for (const m of [1, 1.503]) { const o = AC.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime((s > 1 ? 160 : 130) * m, t); o.frequency.exponentialRampToValueAtTime((s > 1 ? 42 : 390) * m, t + .35); o.connect(f); o.start(t); o.stop(t + .57); } return;
  }
  if (k === 'bomba') { // estrondo: estalo grave, ronco longo e um tom que afunda
    if (!AC || muted || mode === 'menu') return; const v = Math.max(.35, vol(p)), t = AC.currentTime, n = AC.createBufferSource(), f = AC.createBiquadFilter(), e = AC.createGain(), o = AC.createOscillator(), oe = AC.createGain(), g = out(1, null, 5); n.buffer = noise; n.loop = true; f.type = 'lowpass'; f.frequency.setValueAtTime(2200, t); f.frequency.exponentialRampToValueAtTime(60, t + 4.2); e.gain.setValueAtTime(v * .5, t); e.gain.exponentialRampToValueAtTime(.0005, t + 4.8); o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(24, t + 2.6); oe.gain.setValueAtTime(v * .5, t); oe.gain.exponentialRampToValueAtTime(.0005, t + 3); n.connect(f).connect(e).connect(g); o.connect(oe).connect(g); n.start(t); n.stop(t + 5); o.start(t); o.stop(t + 3.1); return;
  }
  if (k === 'fogo') { if (!AC || muted || mode === 'menu' || voices > 14) return; const v = vol(p) * .11 * DENTRO(), t = AC.currentTime; if (v < .004) return; const n = AC.createBufferSource(), f = AC.createBiquadFilter(), e = AC.createGain(); n.buffer = noise; f.type = 'bandpass'; f.Q.value = .5; f.frequency.setValueAtTime(700, t); f.frequency.linearRampToValueAtTime(380, t + .28); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(v, t + .05); e.gain.linearRampToValueAtTime(0, t + .3); n.connect(f).connect(e).connect(out(1, p, .3)); n.start(t, Math.random() * .6, .32); return; }
  if (!AC || muted || mode === 'menu' || voices > 16) return; const v = vol(p) * DENTRO() * (k === 'die' ? .4 : k === 'bite' ? .22 : k === 'dano' ? .3 : k === 'step' ? .26 * s : .12); if (v < .004) return;
  const t = AC.currentTime, L = k === 'die' ? .6 + s * .3 : k === 'bite' ? .16 : k === 'dano' ? .2 : k === 'step' && s > 1.5 ? .26 : k === 'step' ? .09 : .11, n = AC.createBufferSource(), f = AC.createBiquadFilter(), g = out(1, p, L), e = AC.createGain(); n.buffer = noise; f.type = k === 'zap' || k === 'bite' ? 'bandpass' : 'lowpass';
  f.frequency.setValueAtTime(k === 'die' ? 500 : k === 'zap' ? 3200 : k === 'bite' ? 1500 : k === 'dano' ? 850 : k === 'step' ? s > 1.5 ? 210 : 900 : 2400, t); f.frequency.exponentialRampToValueAtTime(k === 'zap' ? 600 : k === 'bite' ? 250 : 50, t + L); e.gain.setValueAtTime(v, t); e.gain.exponentialRampToValueAtTime(.0005, t + L);
  n.connect(f).connect(e).connect(g); n.start(t, Math.random() * .3, L); if (k === 'die' && s > 1 && BUF.pesado) sample('pesado', p, .7 * s * .5, .45);
}

// Vozes: cada unidade tem um arquivo com todas as suas falas; vozes.js diz onde cada uma começa.
// p: ficou pronta, t: entrou na fila, s: selecionada, o: ordem, a: ataque, c: construir, x: clicada demais
const VOZ = {}, vozUlt = {}; let vozAt = null, vozFim = 0, vozIni = 0, vozSel = '', vozN = 0;
function carregaVoz(k) { if (!AC || !FVV[k]) return null; return VOZ[k] || (VOZ[k] = { b: null, p: fetch('a/voz/' + FVV[k].arq + '.mp3').then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(d => AC.decodeAudioData(d)).then(b => { VOZ[k].b = b; }).catch(() => { setTimeout(() => delete VOZ[k], 5000); }) }); }
function calaVoz() { if (!vozAt) return; const { s, m: g } = vozAt; vozAt = null; vozFim = 0; g.gain.setTargetAtTime(0, AC.currentTime, .015); try { s.stop(AC.currentTime + .08); } catch (e) {} }
// Onde se ouve: dentro da unidade em primeira pessoa, ou o centro da tela a partir da altura da câmera
const ouvido = (x, z) => fp ? Math.hypot(x - fp.x, z - fp.z) : Math.hypot(x - C.x, z - C.z, C.h * .6), pv = V();
function lado(x, y, z) { pv.set(x, y, z).applyMatrix4(cam.matrixWorldInverse); return clamp(pv.x * 1.3 / (Math.abs(pv.z) + Math.abs(pv.x) + 6), -.85, .85); }
const pedras = (x, z) => Math.min(1, ROCKS.reduce((s, r) => s + clamp(1 - (Math.hypot(x - r[0], z - r[1]) - r[2]) / 14, 0, 1), 0)); // 0 em campo aberto, 1 junto das rochas
let eco = null;
function ecoar() { // eco das rochas: ruído que se apaga em pouco mais de um segundo
  if (eco) return eco; const n = AC.sampleRate * 1.3 | 0, b = AC.createBuffer(2, n, AC.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { l += (Math.random() * 2 - 1 - l) * .35; d[i] = i < AC.sampleRate * .03 ? 0 : l * (1 - i / n) ** 3; } }
  eco = AC.createConvolver(); eco.buffer = b; eco.connect(SAI); return eco;
}
// A voz acompanha a unidade enquanto ela fala. No comando há um volume mínimo, para a resposta de longe não sumir.
function posVoz(ja, q = vozAt) {
  if (!q || !AC) return; const { e, g, p, f, w } = q, t = AC.currentTime, meu = !e || (fp && fp.id === e.id), d = meu ? 0 : ouvido(e.x, e.z), set = (a, v) => ja ? a.setValueAtTime(v, t) : a.setTargetAtTime(v, t, .06);
  const v = meu ? 1 : fp ? Math.max(.2, clamp(1 - d / 75, 0, 1) ** 1.5) : clamp(1.15 - d / 130, q.inimigo ? .12 : .45, 1); set(g.gain, (q.inimigo ? AC.currentTime < vozFim ? .35 : .7 : .8) * v); // o inimigo baixa a voz enquanto a sua tropa responde
  set(f.frequency, meu ? 16000 : 2600 + 13000 * clamp(1 - d / 90, 0, 1)); if (p) set(p.pan, meu ? 0 : lado(e.x, e.y + 1, e.z)); set(w.gain, e ? .05 + .55 * pedras(e.x, e.z) : .05);
}
// Vozes do adversário, num canal à parte: uma por vez, com pausas, só de quem está perto e à vista.
// v: viu você, a: ataque, k: abateu alguém seu, d: caiu. O comandante (chefe) fala como num rádio, sem posição.
let vozE = null, iniFim = 0, iniAt = 0, chefeB = 0;
const INI = { v: [.85, 5], a: [.3, 6], k: [.8, 4], d: [.5, 3] }; // chance de falar e pausa depois, em segundos
function calaIni() { if (!vozE) return; const { s, m } = vozE; vozE = null; iniFim = 0; m.gain.setTargetAtTime(0, AC.currentTime, .015); try { s.stop(AC.currentTime + .08); } catch (e) {} }
function falaIni(e, c, forca) {
  if (!AC || muted || mode === 'menu' || document.hidden || (ended && e.t !== 'chefe')) return; const now = AC.currentTime, chefe = e.t === 'chefe', [p, pausa] = INI[c] || [1, 6];
  if (!forca && (now < iniFim + .3 || now < iniAt || now < (e.vozE || 0) || Math.random() > p || (c !== 'd' && now < vozFim) || ouvido(e.x, e.z) > (fp ? 60 : 85))) return;
  const k = e.k + e.t, a = FVV['i' + k] && FVV['i' + k][c] ? 'i' + k : k, F = FVV[a] && FVV[a][c]; if (!F || !F.length) return; const v = carregaVoz(a); if (!v || !v.b) return;
  calaIni(); let i = Math.random() * F.length | 0; if (F.length > 1 && i === vozUlt[a + c]) i = (i + 1) % F.length; vozUlt[a + c] = i; tocaVoz(v.b, F[i], chefe ? null : e, 1); legenda(e.k, chefe ? 'Comando ' + ['da Colônia', 'do Basalto', 'do Micélio', 'da Auréola'][e.k] : nome(e.t, 1 - team), F[i]); iniFim = now + F[i][1]; iniAt = iniFim + pausa * (.7 + Math.random() * .6); e.vozE = now + 20;
}
function falaChefe(c) { if (net.ws) return; falaIni({ t: 'chefe', k: raca[1 - team] }, c, 1); } // no online quem comanda é outra pessoa: só a tropa fala
// Voz de monstro nem sempre se entende: a fala das outras facções também aparece escrita
let legT = 0; function legenda(k, quem, [, dur, txt]) { if (!k || !txt) return; const l = $('leg'), b = document.createElement('b'); b.textContent = quem + ': '; b.style.color = COR[k]; l.replaceChildren(b, txt); l.hidden = false; clearTimeout(legT); legT = setTimeout(() => l.hidden = true, dur * 1000 + 1400); }
function tocaVoz(b, [ini, dur], e, inimigo) {
  const s = AC.createBufferSource(), m = AC.createGain(), g = AC.createGain(), f = AC.createBiquadFilter(), w = AC.createGain(), p = AC.createStereoPanner ? AC.createStereoPanner() : null; s.buffer = b; f.type = 'lowpass'; s.connect(m).connect(f).connect(g); if (p) g.connect(p).connect(SAI); else g.connect(SAI); g.connect(w).connect(ecoar()); s.onended = () => { w.disconnect(); };
  const q = { s, m, g, p, f, w, e, inimigo }; if (inimigo) vozE = q; else vozAt = q; posVoz(1, q); s.start(0, ini, dur + .1);
}
// Vozes de quem está dentro da unidade: ela mesma e a tropa em volta comentam o combate, com pausas
// a: ataque, k: abateu, d: aliado caiu, o: assumiu o controle
let falaT = {}, tiroMeu = -1e9; const now1 = () => performance.now(), PAUSA = { a: 11, k: 7, d: 9, o: 1 };
function falaFP(c, e = fp && E.get(fp.id)) {
  if (!fp || !e || !AC || AC.currentTime < vozFim + .4 || AC.currentTime < (falaT[c] || 0)) return false; falaT[c] = AC.currentTime + PAUSA[c] * (.8 + Math.random() * .6); const g = c === 'k' || c === 'd'; fala(e.t, c, e, 0, g ? 'i' + minha() + e.t : 0); return true;
}
function fala(t, c, e, tentou, banco) {
  const k = banco || minha() + t, F = FVV[k] && FVV[k][c]; if (!AC || !F || muted || mode === 'menu' || document.hidden) return; const v = carregaVoz(k), now = AC.currentTime;
  if (!v.b) { if (!tentou) { const m = performance.now(); v.p.then(() => { if (v.b && performance.now() - m < 1200) fala(t, c, e, 1, banco); }); } return; }
  if (c === 'p' ? now < vozFim : now - vozIni < .35 && now < vozFim) return; // "pronto" não corta outra fala; cliques em rajada não se atropelam
  calaVoz(); let i = Math.random() * F.length | 0; if (F.length > 1 && i === vozUlt[k + c]) i = (i + 1) % F.length; vozUlt[k + c] = i;
  tocaVoz(v.b, F[i], e && e.id === -1 ? { ...e } : e); legenda(minha(), nome(t, team), F[i]); vozIni = now; vozFim = now + F[i][1];
}
// Num grupo, quem responde é a unidade mais cara
function falaDe(ids, c) { const e = ids.map(i => E.get(i)).filter(Boolean).sort((a, b) => b.D.cost - a.D.cost)[0]; if (e) fala(e.t, c, e); }
function falaSel() { const ids = units().filter(i => E.get(i).team === team), k = ids.join(); if (!ids.length) { vozSel = ''; const o = sel.size === 1 && E.get([...sel][0]); if (o && !o.D.b && o.team !== team) falaIni(o, 'v', 1); return; } vozN = k === vozSel ? vozN + 1 : 1; vozSel = k; falaDe(ids, vozN > 4 ? 'x' : 's'); }

// Som do cenário, todo sintetizado: vento, água, lava e máquinas. Cada camada vem do ponto mais próximo de quem ouve.
let CEN = null, cenT = 0, bolhaT = 0, obraT = 0;
const perto = (d, R) => clamp(1 - d / R, 0, 1) ** 2;
function montaCenario() {
  const n = AC.sampleRate * 7, b = AC.createBuffer(1, n, AC.sampleRate), x = b.getChannelData(0); for (let i = 0; i < n; i++) x[i] = Math.random() * 2 - 1;
  const m = AC.createGain(); m.gain.value = 0; m.connect(SAI); CEN = { m };
  const camada = (nome, filtros, osc) => { const g = AC.createGain(), p = AC.createStereoPanner ? AC.createStereoPanner() : null, fs = filtros.map(([tipo, hz, q]) => { const f = AC.createBiquadFilter(); f.type = tipo; f.frequency.value = hz; f.Q.value = q || .5; return f; }); g.gain.value = 0; fs.forEach((f, i) => f.connect(fs[i + 1] || g));
    if (osc) for (const [tipo, hz] of osc) { const o = AC.createOscillator(); o.type = tipo; o.frequency.value = hz; o.connect(fs[0]); o.start(); } else { const s = AC.createBufferSource(); s.buffer = b; s.loop = true; s.connect(fs[0]); s.start(0, Math.random() * 6); }
    if (p) g.connect(p).connect(m); else g.connect(m); CEN[nome] = { g, p, f: fs[0] }; };
  camada('vento', [['bandpass', 380, .7]]); camada('agua', [['lowpass', 900], ['highpass', 260]]); camada('lava', [['lowpass', 150, .8]]); camada('maq', [['lowpass', 240, .8]], [['sawtooth', 38], ['square', 25.4], ['sawtooth', 57.3]]); camada('jato', [['bandpass', 760, .6]]); camada('base', [['lowpass', 210]], [['sawtooth', 55], ['triangle', 82.7], ['sine', 110.6]]);
}
function estalo(x, y, z, R, k, faz) { const v = perto(ouvido(x, z), R) * k; if (v < .003) return; const g = AC.createGain(), p = AC.createStereoPanner ? AC.createStereoPanner() : null; if (p) { p.pan.value = lado(x, y, z); g.connect(p).connect(CEN.m); } else g.connect(CEN.m); faz(g, v, AC.currentTime); }
function cenario(dt, now) {
  if (!AC) return; const on = mode !== 'menu' && !muted && !ended && S; if (!CEN) { if (!on) return; montaCenario(); }
  if ((cenT += dt) < .08) return; const passo = cenT; cenT = 0; const t = AC.currentTime, vai = (a, v, s = .25) => a.setTargetAtTime(v, t, s); vai(CEN.m.gain, !on ? 0 : t < vozFim ? .55 : 1, on ? .15 : .05); if (!on) return; // abaixa enquanto alguém fala
  const x0 = fp ? fp.x : C.x, z0 = fp ? fp.z : C.z, s = now / 1000, por = (nome, v, x, y, z) => { const c = CEN[nome]; vai(c.g.gain, v); if (c.p) vai(c.p.pan, v > .001 ? lado(x, y, z) : 0); };
  // vento: rajadas lentas; sopra mais no alto e menos entre as rochas
  const raj = .5 + .3 * Math.sin(s * .37) + .2 * Math.sin(s * .91 + 2), alto = clamp((fp ? fp.y || 0 : C.h) / 60, 0, 1); vai(CEN.vento.g.gain, (.09 + .12 * raj) * (.75 + .6 * alto) * (1 - .45 * pedras(x0, z0)), .5); vai(CEN.vento.f.frequency, 260 + 330 * raj, .6);
  // água: rio, mais forte e grave na cheia, ou lago mais próximo
  const [, rx, rz] = rioPerto(x0, z0), nv = MAPA.rio ? rioNivel(S.t, !!S.m) : 0; let av = !MAPA.rio || MAPA.rioLava ? 0 : perto(Math.max(0, ouvido(rx, rz) - rioLargura(nv)), 60 + nv * 50) * (.26 + .24 * nv), ax = rx, az = rz;
  if (MAPA.id !== 'geleira') for (const [x, z, r] of LAGOS) { const v = perto(Math.max(0, ouvido(x, z) - r), 40) * .1; if (v > av) { av = v; ax = x; az = z; } } por('agua', av * (.9 + .1 * Math.sin(s * 1.7)), ax, 0, az); vai(CEN.agua.f.frequency, 1100 - 450 * nv);
  // lava: ronco contínuo e bolhas
  const l = [...POCAS, ...(MAPA.rioLava ? [[rx, rz, rioLargura(nv)]] : [])].reduce((a, b) => Math.hypot(a[0] - x0, a[1] - z0) - a[2] < Math.hypot(b[0] - x0, b[1] - z0) - b[2] ? a : b, [0, 9999, 1]); por('lava', perto(Math.max(0, ouvido(l[0], l[1]) - l[2]), 55) * .5, l[0], 0, l[1]);
  if ((bolhaT -= passo) < 0) { bolhaT = .12 + Math.random() * .5; estalo(l[0] + RN(l[2]), 0, l[1] + RN(l[2]), 55, .22, (g, v, t) => { const o = AC.createOscillator(), f = 70 + Math.random() * 90; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 2.6, t + .13); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .03); g.gain.exponentialRampToValueAtTime(.0005, t + .16); o.connect(g); o.start(t); o.stop(t + .18); }); }
  // máquinas em movimento e caças que passam por perto
  let mq = null, md = 1e9, jq = null, jd = 1e9; for (const e of E.values()) if (!e.D.b && !(fp && fp.id === e.id)) { const d = ouvido(e.x, e.z); if (e.D.air) { if (d < jd) { jd = d; jq = e; } } else if (e.mov && (e.t === 'tanque' || e.t === 'moto' || e.t === 'coletor') && d < md) { md = d; mq = e; } }
  por('maq', mq ? perto(md, 55) * (mq.t === 'tanque' ? .16 : .09) * (fp ? 1 : .5) : 0, mq ? mq.x : 0, 1, mq ? mq.z : 0); por('jato', jq ? perto(jd, 60) * .18 * (fp ? 1 : .5) : 0, jq ? jq.x : 0, 9, jq ? jq.z : 0);
  // base: zumbido do prédio pronto mais próximo e marteladas nas obras em andamento
  let bp = null, bd = 1e9; const obras = []; for (const e of E.values()) if (e.D.b && e.t !== 'alvo') { const d = Math.max(0, ouvido(e.x, e.z) - e.D.r); if (e.st >= 1) { if (d < bd) { bd = d; bp = e; } } else if (e.team === team && e.x2 && e.x2[2]) obras.push(e); }
  por('base', bp ? perto(bd, 48) * (bp.t === 'fabrica' || bp.t === 'central' ? .04 : .026) : 0, bp ? bp.x : 0, 2, bp ? bp.z : 0);
  if ((obraT -= passo) < 0) { obraT = .28 + Math.random() * .4; if (obras.length) { const e = obras[Math.random() * obras.length | 0]; estalo(e.x, 1, e.z, 70, .16, (g, v, t) => { const f = 900 + Math.random() * 700; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0005, t + .16); for (const k of [1, 2.76]) { const o = AC.createOscillator(); o.type = 'triangle'; o.frequency.value = f * k; o.connect(g); o.start(t); o.stop(t + .18); } }); } }
}
document.addEventListener('visibilitychange', () => { if (AC) document.hidden ? AC.suspend() : AC.resume(); }); // aba escondida: silêncio total

// ───────── Primeira pessoa ─────────
const view = new THREE.Group(); cam.add(view); view.visible = false;
const vmMesh = new THREE.Mesh(new THREE.BufferGeometry(), mats.metal); view.add(vmMesh);
const DY = .125, SIGHT = [.091, .052, .085, .067, .066]; let keyT = 0, zoom = 0, aiming = false, want = 0, recP = 0, recY = 0, bloomC = 0;
// Peças móveis da arma da Colônia: pente, ferrolho (ou bomba, ou tambor) e as mãos
const vmP = ['pente', 'mov', 'maoD', 'maoE'].reduce((o, n) => { o[n] = new THREE.Mesh(new THREE.BufferGeometry(), mats.metal); o[n].visible = false; view.add(o[n]); return o; }, {}); let partes = null;
const BOCA = [-.73, -.61, -1.02, -.47, -.42], claT = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.translate(64, 64); const g = x.createRadialGradient(0, 0, 2, 0, 0, 30); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(-64, -64, 128, 128); for (let i = 0; i < 9; i++) { x.rotate(.698); const l = 34 + (i * 37 % 28), h = x.createLinearGradient(0, 0, l, 0); h.addColorStop(0, 'rgba(255,255,255,.95)'); h.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = h; x.beginPath(); x.moveTo(0, -7); x.lineTo(l, 0); x.lineTo(0, 7); x.fill(); } return new THREE.CanvasTexture(c); })();
const claM = [0, 1, 2, 3].map(k => new THREE.MeshBasicMaterial({ map: claT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide, color: new THREE.Color(...[[3.4, 5, 4.4], [7, 2.6, .5], [3.4, 5, .8], [6, 2.8, 5]][k]) })), clarao = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), claM[0]); clarao.visible = false; view.add(clarao);
const capsG = [FVM.merge([[FVM.P.c(.0048, .0055, .024, 8), 'CU', 0, 0, 0, Math.PI / 2]], 0, 14), FVM.merge([[FVM.P.c(.009, .009, .03, 10), 'BR', 0, 0, 0, Math.PI / 2], [FVM.P.c(.0095, .0095, .011, 10), 'CU', 0, 0, .017, Math.PI / 2]], 0, 14)];
function capsula(w) { if (calm || tpv) return; const m = new THREE.Mesh(capsG[w === 1 ? 1 : 0], mats.metal), q = cam.quaternion; m.position.copy(V(view.position.x + .14, view.position.y - .09, view.position.z - .36).applyMatrix4(cam.matrixWorld)); m.quaternion.copy(q); if (w === 2) m.scale.setScalar(1.5); scene.add(m); fx.push({ m, life: .9, t: 0, vel: V(1.5 + Math.random() * .7, 1.1 + Math.random() * .6, .25 + RN(.4)).applyQuaternion(q), cap: 1, spin: 14 + RN(12) }); }
function setGun(i) {
  fp.arma = i; want = i; fp.sw = 1; fp.giro = fp.giroA = 0; fp.tiro = 0; const A = fp.D.armas, k = A ? 'soldado' + i : fp.t, rk = minha(); partes = !rk && INF(fp.t) ? FVM.partes[k] : null; vmMesh.geometry = VM[k][rk]; vmMesh.material = matOf(rk);
  for (const n in vmP) { vmP[n].visible = !!(partes && partes[n]); if (vmP[n].visible) vmP[n].geometry = partes[n]; } clarao.material = claM[rk];
  $('wp').hidden = !A; if (A) $('wp').lastElementChild.innerHTML = A.map(w => `<span class="${w === i ? 'on' : ''}">${A.length > 1 ? w + 1 + ' ' : ''}${ARMAS[w].nome}</span>`).join('');
}
// Recarga, ferrolho e bomba. k vai de 0 a 1 durante a recarga; ts é o tempo desde o último tiro.
const rampa = (a, b, k) => { const t = clamp((k - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function animaArma(k, dt, now) {
  const ts = (now - (fp.tiro || -1e6)) / 1000, w = fp.D.armas ? fp.arma : 5; clarao.visible = w < 4 && ts < .05; if (clarao.visible) clarao.position.set(.11, -.125 + .015, -.3 + BOCA[w] - .03);
  if (!partes) return; const p = partes, L = vmP.maoE.position, P = vmP.pente.position, F = vmP.mov, ex = p.eixo ? p.eixo.map((v, i) => v + FVM.O[i]) : [0, 0, 0]; let hx = 0, hy = p.y, hz = p.z, py = 0, pz = 0, fz = 0;
  if (w === 0 || w === 2) { // tira o pente, some com ele, traz outro e puxa o ferrolho
    const a = rampa(.03, .15, k) - rampa(.68, .82, k), b = rampa(.17, .32, k) - rampa(.46, .64, k); hy += (-.15 - p.y) * a - .3 * b; hz += (-.085 - p.z) * a + .1 * b; hx = -.03 * a - .06 * b; py = -.3 * b; pz = .1 * b;
    fz = w === 0 ? .045 * (rampa(.84, .9, k) - rampa(.93, .97, k)) + (ts < .07 ? .035 * Math.sin(ts / .07 * Math.PI) : 0) : .065 * (rampa(.84, .9, k) - rampa(.93, .98, k)) + (ts > .22 && ts < .8 ? .065 * Math.sin((ts - .22) / .58 * Math.PI) : 0); F.rotation.z = 0;
  } else if (w === 1) { // cartucho por cartucho; depois de cada tiro, a bomba vai e volta
    const a = rampa(.03, .13, k) - rampa(.8, .88, k), b = (.5 - .5 * Math.cos(clamp((k - .13) / .67, 0, 1) * Math.PI * 8)) * a; hy += (-.06 - p.y) * a - .16 * b; hz += (-.07 - p.z) * a + .1 * b; hx = -.05 * b;
    fz = .075 * (rampa(.88, .93, k) - rampa(.95, 1, k)) + (ts > .16 && ts < .52 ? .075 * Math.sin((ts - .16) / .36 * Math.PI) : 0); hz += fz; F.rotation.z = 0;
  } else if (w === 3) { // o tambor gira uma câmara por tiro e cai inteiro na recarga
    fp.giroA += (fp.giro - fp.giroA) * Math.min(1, dt * 14); const a = rampa(.03, .14, k) - rampa(.74, .88, k), b = rampa(.16, .32, k) - rampa(.48, .68, k); hy += (-.09 - p.y) * a - .26 * b; hz += (-.075 - p.z) * a + .06 * b; hx = -.04 * a - .07 * b; F.rotation.z = fp.giroA + b * 1.5; ex[0] -= .07 * b; ex[1] -= .26 * b; ex[2] += .06 * b;
  }
  L.set(hx, hy, hz); vmP.maoE.rotation.z = w < 4 ? (hy - p.y) * .9 : 0; P.set(0, py, pz); F.position.set(ex[0], ex[1], ex[2] + fz);
}
function pickGun(i) { if (fp && fp.D.armas && fp.D.armas.includes(i) && i !== want) { want = i; click(0, 700); } }
function setFP(on) { zoom = 0; aiming = false; recP = recY = 0; $('tip').classList.toggle('low', on); document.body.style.cursor = on ? 'none' : ''; $('fp').hidden = !on; $('card').hidden = on; $('map').hidden = false; }
function enter(id) {
  const e = E.get(id); if (!e || e.team !== team || e.D.b || ended) return;
  net.send({ k: 'possess', id }); const was = fp; fp = { id, t: e.t, D: e.D, x: e.x, y: e.y, z: e.z, yaw: e.yaw, aim: e.aim, pitch: 0, born: performance.now() }; yaw = e.aim; pitch = e.D.air ? -.25 : 0; mode = 'fp'; place = null; amove = false; drag = null;
  trans = { p: cam.position.clone(), q: cam.quaternion.clone(), t: 0, d: calm ? .01 : was ? .35 : .7 };
  setGun(e.D.armas ? e.D.armas[0] : 0); setFP(true); tip(''); falaT = {}; for (const b of ['', 'i']) carregaVoz(b + minha() + e.t); setTimeout(() => fp && fp.id === id && falaFP('o'), 420);
  { const q = M && M.nomes && M.nomes.find(n => n[0] === id); $('fpn').textContent = q ? ELENCO[q[1]].nome + ', ' + ELENCO[q[1]].papel : nome(e.t, team); } $('fpk').innerHTML = tx(({ soldado: '1 a 4: arma &nbsp; {recarregar}: recarregar &nbsp; {subir}: pular<br>Botão direito: mirar &nbsp; {correr}: correr<br>{noturna}: visão noturna na luneta da Agulha', cria: 'Corra e morda de perto', bruto: 'Golpes pesados de perto', tanque: '{esq} e {dir}: girar o casco, mouse: torre', caca: '{subir} sobe, {descer} desce', moto: '{frente} acelera, {tras} freia, {correr} turbo<br>O mouse guia a moto e mira', coletor: 'Broca de curto alcance<br>Aponte para uma máquina sua avariada e atire: conserta', atirador: 'Botão direito: luneta &nbsp; {noturna}: visão noturna<br>Um tiro na cabeça vale por dois. {recarregar}: recarregar', guardiao: 'Encare o inimigo: o escudo corta o dano da frente<br>Botão direito: mirar &nbsp; {recarregar}: recarregar &nbsp; {correr}: correr', granadeiro: 'A granada explode em área e dobra contra prédios<br>Botão direito: mirar &nbsp; {recarregar}: recarregar &nbsp; {correr}: correr', incendiario: 'Segure o botão para manter o jato<br>Chegue perto: o alcance é curto. {recarregar}: recarregar', medico: 'Aponte para um aliado ferido e segure o botão: cura<br>{correr}: correr &nbsp; {subir}: pular' })[e.t] + (PODER[e.k][e.t] ? '<br>{poder}: ' + PODER[e.k][e.t].nome : '') + '<br>{tropa}: tropa próxima ataca onde você mira<br>{proxima}: próxima unidade &nbsp; {camera}: câmera &nbsp; {lanterna}: lanterna<br>{entrar} ou Esc: voltar ao comando &nbsp; F1: esta ajuda');
  $('fpk').hidden = false; keyT = 9; if (!document.pointerLockElement) { try { const p = $('gl').requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (x) {} }
}
function leave(dead) {
  if (!fp) return; if (!dead) net.send({ k: 'release' }); C.x = fp.x; C.z = fp.z + 4; sel.clear(); if (!dead) sel.add(fp.id); const e = E.get(fp.id); if (e) e.m.visible = true;
  trans = { p: cam.position.clone(), q: cam.quaternion.clone(), t: 0, d: calm ? .01 : .55 }; fp = null; mode = 'rts'; firing = false; view.visible = false; setFP(false); if (document.pointerLockElement) document.exitPointerLock();
}
document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) { if (fp) lockOk = true; else document.exitPointerLock(); } else if (fp && lockOk) { lockOk = false; if (!PARADO) leave(); } else lockOk = false; });
const look = (dx, dy) => { const k = .0022 * OPT.sens * (1 - zoom * (fp.arma === 2 ? .78 : .45)); yaw -= clamp(dx, -200, 200) * k; pitch = clamp(pitch - clamp(dy, -200, 200) * k * (OPT.inv ? -1 : 1), fp.D.air ? -1.4 : fp.t === 'tanque' ? -.35 : -1.3, fp.t === 'tanque' ? .6 : 1.3); };
function camRoom(o, d, L) { // até onde a câmera recua antes de bater num obstáculo (lagos não contam)
  const A = d.x * d.x + d.z * d.z; if (A < 1e-6) return L; let t = L;
  for (const s of solids) { if (s[3]) continue; const ax = o.x - s[0], az = o.z - s[1], r = s[2] + .35, c = ax * ax + az * az - r * r; if (c < 0) continue; const B = ax * d.x + az * d.z, q = B * B - A * c; if (q < 0) continue; const k = (-B - Math.sqrt(q)) / A; if (k > 0 && k < t && o.y + d.y * k < s[2] * 1.2 + 1) t = k; }
  return Math.max(.4, t - .25);
}
function nextUnit() {
  const L = [...E.values()].filter(e => e.team === team && !e.D.b && e.D.army).sort((a, b) => a.id - b.id); if (!L.length) return;
  const i = L.findIndex(e => e.id === (fp ? fp.id : [...sel][0])); enter(L[(i + 1) % L.length].id);
}
function squad() { // Comando dado de dentro da unidade: a tropa próxima ataca o ponto mirado
  const d = V(0, 0, -1).applyQuaternion(cam.quaternion); let t = d.y < -.01 ? -cam.position.y / d.y : 45; t = Math.min(t, 60); const x = fp.x + d.x * t, z = fp.z + d.z * t;
  const ids = [...E.values()].filter(e => e.team === team && e.D.army && e.id !== fp.id && Math.hypot(e.x - fp.x, e.z - fp.z) < 45).map(e => e.id);
  if (ids.length) { net.send({ k: 'amove', ids, x, z }); ping(x, z, '#ffd77a'); falaDe(ids, 'a'); } tip(ids.length ? ids.length + (ids.length > 1 ? ' unidades atacando a posição' : ' unidade atacando a posição') : 'Nenhuma tropa por perto', 2);
}

// ───────── Entrada em modo comando ─────────
const ray = new THREE.Raycaster(), flat = new THREE.Plane(V(0, 1, 0), 0);
function ground(x, y) { ray.setFromCamera({ x: x / W * 2 - 1, y: 1 - y / H * 2 }, cam); const p = V(); return ray.ray.intersectPlane(flat, p) ? p : V(C.x, 0, C.z); }
const proj = (x, y, z) => { const p = V(x, y, z).project(cam); return [(p.x + 1) * W / 2, (1 - p.y) * H / 2, p.z]; };
function pick(x, y) { let b = null, bd = 1e9; for (const e of E.values()) { const [a, c] = proj(e.x, e.y + (e.alt || 0) + (e.D.b ? 1.5 : .8), e.z), [a2] = proj(e.x + e.D.r, e.y, e.z), r = Math.max(15, Math.abs(a2 - a) * 1.25), d = Math.hypot(a - x, c - y); if (d < r && d - (e.D.b ? 0 : 20) < bd) { bd = d - (e.D.b ? 0 : 20); b = e; } } return b; }
const ringG = new THREE.RingGeometry(.9, 1, 40);
const units = () => [...sel].filter(i => E.has(i) && !E.get(i).D.b), bld = () => { const e = sel.size === 1 && E.get([...sel][0]); return e && e.D.b && e.team === team ? e : null; };
// Conserto e cura: o Coletor cuida de máquinas e prédios; o Médico, da tropa a pé
function socorro(ids, t) { const u = ids.filter(i => trata(E.get(i), t)); net.send({ k: 'trata', ids: u, t: t.id }); ping(t.x, t.z, '#8ff0c8'); falaDe(u, 'c'); }
// Rotas marcadas com Shift: só desenho; quem manda é a fila da simulação
let ROTAS = [];
function rota(ids, x, z, fila, c) { const k = ids.slice().sort((a, b) => a - b).join(); let r = ROTAS.find(r => r.k === k); if (!fila || !r) { ROTAS = ROTAS.filter(r => !r.ids.some(i => ids.includes(i))); ROTAS.push(r = { k, ids, pts: [] }); } if (r.pts.length < 13) r.pts.push([x, z, c]); }
function rotas() {
  ROTAS = ROTAS.filter(r => { const L = r.ids.map(i => E.get(i)).filter(Boolean); if (!L.length) return false; const p = r.pts[0]; if (p && L.some(e => Math.hypot(e.x - p[0], e.z - p[1]) < 3.5 + (e.D.air ? 2 : 0))) r.pts.shift(); if (!r.pts.length) return false;
    if (r.pts.length < 2 && !r.fila || !L.some(e => sel.has(e.id))) return true; r.fila = 1; let [ax, ay, az] = proj(L.reduce((s, e) => s + e.x, 0) / L.length, L[0].alt || 0, L.reduce((s, e) => s + e.z, 0) / L.length); X.lineWidth = 2; X.setLineDash([7, 6]);
    for (const [x, z, c] of r.pts) { const [bx, by, bz] = proj(x, TER.alt(x, z) + .2, z); X.strokeStyle = X.fillStyle = c; X.globalAlpha = .8; if (az < 1 && bz < 1) { X.beginPath(); X.moveTo(ax, ay); X.lineTo(bx, by); X.stroke(); } if (bz < 1) { X.beginPath(); X.arc(bx, by, 5, 0, 7); X.fill(); } ax = bx; ay = by; az = bz; } X.setLineDash([]); X.globalAlpha = 1; return true; });
}
function order(x, z, t, atk, fila) {
  fila = fila ? 1 : 0;
  if (atk === 'bomba') { const b = bld(); if (!b || !b.x2[3]) return; if (!vejo(x, z)) return tip('Só dá para lançar onde você está vendo. Mande alguém até lá.', 4); net.send({ k: 'bomba', id: b.id, x, z }); return ping(x, z, '#ff5a3c'); }
  if (atk === 'trata') { const ids = units(); if (t && ids.some(i => trata(E.get(i), t))) return socorro(ids, t); return tip(!t || t.team !== team ? 'Clique em cima de uma unidade sua' : t.hp >= t.D.hp ? 'Essa unidade está inteira' : VIVOS.includes(t.t) ? nome(t.t, team) + ' precisa de um ' + nome('medico', team) : nome(t.t, team) + ' precisa de um ' + nome('coletor', team), 3); }
  const ids = units(), b = bld(); if (b) { net.send({ k: 'rally', id: b.id, x, z }); ping(x, z, '#fff1da'); return; } if (!ids.length) return;
  if (t && t.team !== team) { net.send({ k: 'attack', ids, t: t.id, fila }); rota(ids, t.x, t.z, fila, '#ff5a3c'); ping(t.x, t.z, '#ff5a3c'); falaDe(ids, 'a'); return; }
  if (t && t.D.b && t.st < 1 && !atk && ids.some(i => E.get(i).t === 'coletor')) { if (!t.x2[2]) { net.send({ k: 'obra', id: t.id, ids }); falaDe(ids.filter(i => E.get(i).t === 'coletor'), 'c'); } ping(t.x, t.z, '#8ff0c8'); return; }
  if (t && !atk && t.team === team && t.hp < t.D.hp && ids.some(i => trata(E.get(i), t))) return socorro(ids, t);
  const n = NODES.findIndex((n, i) => S.n[i] > 0 && Math.hypot(n[0] - x, n[1] - z) < 2.4); if (n >= 0 && !atk) { net.send({ k: 'gather', ids, n, fila }); rota(ids, NODES[n][0], NODES[n][1], fila, '#8ff0c8'); ping(NODES[n][0], NODES[n][1], '#8ff0c8'); falaDe(ids, 'o'); return; }
  net.send({ k: atk ? 'amove' : 'move', ids, x, z, fila }); rota(ids, x, z, fila, atk ? '#ff5a3c' : '#fff1da'); ping(x, z, atk ? '#ff5a3c' : '#fff1da'); falaDe(ids, atk ? 'a' : 'o');
}
const okPlace = (t, x, z) => Math.max(Math.abs(x), Math.abs(z)) < HALF - DEF[t].r - 2 && rioPerto(x, z)[0] > RIO_CHEIO + DEF[t].r + 2 && POCAS.every(l => Math.hypot(l[0] - x, l[1] - z) > l[2] + DEF[t].r + 2) && solids.every(s => Math.hypot(s[0] - x, s[1] - z) > s[2] + DEF[t].r + 2.5);
const gl = $('gl');
gl.addEventListener('mousedown', ev => {
  audio(); window.focus(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); if (mode === 'fp') { if (ev.button === 0) firing = true; if (ev.button === 2) aiming = true; if (!document.pointerLockElement) { try { const p = gl.requestPointerLock(); p && p.catch && p.catch(() => {}); } catch (x) {} } return; } if (mode !== 'rts' || ended) return;
  const p = ground(ev.clientX, ev.clientY);
  if (ev.button === 2) { if (place || amove) { place = null; amove = false; return; } order(p.x, p.z, pick(ev.clientX, ev.clientY), 0, ev.shiftKey); }
  else if (ev.button === 1) { ev.preventDefault(); drag = { pan: 1, x: ev.clientX, y: ev.clientY }; }
  else if (place) { if (okPlace(place, p.x, p.z)) { net.send({ k: 'build', ids: units(), t: place, x: p.x, z: p.z, fila: ev.shiftKey ? 1 : 0 }); if (units().length) rota(units(), p.x, p.z, ev.shiftKey, '#8ff0c8'); falaDe(units(), 'c'); ping(p.x, p.z, '#8ff0c8'); if (!ev.shiftKey) place = null; } else tip('Não dá para construir aqui', 2); }
  else if (amove) { order(p.x, p.z, pick(ev.clientX, ev.clientY), amove, ev.shiftKey); if (!ev.shiftKey || amove === 'bomba') amove = false; }
  else drag = { x: ev.clientX, y: ev.clientY };
});
addEventListener('mousemove', ev => {
  if (PARADO) return; if (mode === 'fp') { look(ev.movementX, ev.movementY); mouse.x = ev.clientX; mouse.y = ev.clientY; return; }
  mouse = { x: ev.clientX, y: ev.clientY, in: 1 }; if (drag && drag.pan) { const k = C.h / H * 1.3; C.x -= (ev.clientX - drag.x) * k; C.z -= (ev.clientY - drag.y) * k; drag.x = ev.clientX; drag.y = ev.clientY; }
});
document.addEventListener('mouseleave', () => mouse.in = 0);
addEventListener('mouseup', ev => {
  if (ev.button === 0) firing = false; if (ev.button === 2) aiming = false; if (!drag || mode !== 'rts') { drag = null; return; } const d = drag; drag = null; if (d.pan || ev.button !== 0) return;
  const x0 = Math.min(d.x, ev.clientX), x1 = Math.max(d.x, ev.clientX), y0 = Math.min(d.y, ev.clientY), y1 = Math.max(d.y, ev.clientY); if (!ev.shiftKey) sel.clear();
  if (x1 - x0 < 6 && y1 - y0 < 6) { const e = pick(ev.clientX, ev.clientY); if (e) { if (ev.detail > 1 && e.team === team) { for (const o of E.values()) if (o.t === e.t && o.team === team) { const [x, y] = proj(o.x, o.y, o.z); if (x > 0 && y > 0 && x < W && y < H) sel.add(o.id); } } else if (e.team === team || !sel.size) sel.add(e.id); } }
  else for (const e of E.values()) if (e.team === team && !e.D.b) { const [x, y] = proj(e.x, e.y + (e.alt || 0) + .8, e.z); if (x > x0 && x < x1 && y > y0 && y < y1) sel.add(e.id); }
  ui(); falaSel();
});
addEventListener('contextmenu', e => { if (mode !== 'menu') e.preventDefault(); });
gl.addEventListener('wheel', ev => { ev.preventDefault(); if (fp) return fp.t === 'soldado' && pickGun((want + (ev.deltaY > 0 ? 1 : 3)) % 4); if (mode === 'rts') C.h = clamp(C.h * (1 + Math.sign(ev.deltaY) * .1), 16, 78); }, { passive: false });
const miniMap = $('map'); let mdown = 0;
const mm = ev => { const r = miniMap.getBoundingClientRect(); return [clamp((ev.clientX - r.left - 6) / (r.width - 12), 0, 1) * 2 * HALF - HALF, clamp((ev.clientY - r.top - 6) / (r.height - 12), 0, 1) * 2 * HALF - HALF]; };
miniMap.addEventListener('mousedown', ev => { if (mode !== 'rts') return; const [x, z] = mm(ev); if (ev.button === 2) order(x, z, null, 0, ev.shiftKey); else if (amove) { order(x, z, null, amove, ev.shiftKey); amove = false; } else { mdown = 1; C.x = x; C.z = z; } });
addEventListener('mousemove', ev => { if (mdown && ev.buttons & 1) [C.x, C.z] = mm(ev); else mdown = 0; });

// Grupos: Ctrl + número salva, Shift + número soma à seleção salva, o número chama e dois toques levam a câmera
const doGrupo = g => (groups[g] || []).filter(i => E.has(i) && E.get(i).team === team);
function salvaGrupo(g, soma) { const n = [...sel].filter(i => E.has(i) && E.get(i).team === team); if (!n.length) return tip('Selecione unidades antes de salvar o grupo ' + g, 2); groups[g] = [...new Set(soma ? doGrupo(g).concat(n) : n)]; click(0, 1500); tip('Grupo ' + g + ' salvo: ' + groups[g].length + (groups[g].length > 1 ? ' unidades' : ' unidade'), 1.8); ui(); }
function usaGrupo(g) {
  const L = doGrupo(g); if (!L.length) return tip('Grupo ' + g + ' vazio. Selecione unidades e aperte Ctrl+' + g + '.', 2); sel = new Set(L); const now = performance.now();
  if (keys.lg === g && now - keys.lt < 400) { let x = 0, z = 0; for (const i of L) { x += E.get(i).x; z += E.get(i).z; } C.x = x / L.length; C.z = z / L.length; } keys.lg = g; keys.lt = now; ui(); falaSel();
}
$('grupos').addEventListener('click', ev => { const b = ev.target.closest('button'); if (b) { usaGrupo(b.dataset.g); b.blur(); } });
let grKey = '';
function pintaGrupos() { let h = ''; for (let g = 1; g < 10; g++) { const L = doGrupo(g); if (!L.length) continue; const top = L.map(i => E.get(i)).sort((a, b) => b.D.cost - a.D.cost)[0], hp = L.reduce((s, i) => s + E.get(i).hp / E.get(i).D.hp, 0) / L.length; h += `<button data-g="${g}" class="${L.length === sel.size && L.every(i => sel.has(i)) ? 'on' : ''}" aria-label="Grupo ${g}, ${L.length} unidades"><img src="${icone(top.t, team)}" alt=""><kbd>${g}</kbd><b>${L.length}</b><i style="width:${Math.round(hp * 20) * 5}%;${hp < .4 ? 'background:#ff6a48' : ''}"></i></button>`; } if (h !== grKey) { grKey = h; $('grupos').innerHTML = h; } }

addEventListener('keydown', ev => {
  if (mode === 'menu' || (/INPUT|SELECT/.test(ev.target.tagName) && ev.code !== 'Escape')) return; const k = limpaT(ev.code); if (PARADO) { if (!ev.repeat && (k === 'Escape' || (k === T.pausa && !ev.ctrlKey))) { ev.preventDefault(); despausa(); } return; } if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) ev.preventDefault();
  if ((ev.ctrlKey || ev.metaKey) && /^Digit[1-9]$/.test(k)) { ev.preventDefault(); if (!ev.repeat && mode === 'rts') salvaGrupo(k[5]); return; } // sem o preventDefault, o navegador trocaria de aba
  if (ev.ctrlKey || ev.metaKey) return; if (ACOES.some(a => T[a[0]] === k)) ev.preventDefault(); if (ev.repeat) return; keys[k] = 1; if (ended) return; audio();
  if (k === 'F1') { ev.preventDefault(); $('fpk').hidden = !$('fpk').hidden; keyT = 0; return; } if (k === T.pausa) return pausa(); if (k === T.som) return $('snd').click(); if (k === T.proxima) return nextUnit(); if (k === T.poder) return usaPoder();
  if (mode === 'fp') { if (k === T.entrar || k === 'Escape') leave(); else if (k === T.camera) { third = !third; try { localStorage.setItem('fv-3p', third ? '1' : '0'); } catch (x) {} guardaPref(); } else if (k === T.noturna) { nvOn = !nvOn; click(0, nvOn ? 3200 : 900); if (!(fp.D.armas && fp.arma === 2)) tip('Visão noturna ' + (nvOn ? 'ligada' : 'desligada') + ': funciona na luneta da Agulha (3)', 2.5); } else if (k === T.tropa) squad(); else if (k === T.recarregar) reload = 1; else if (k === T.lanterna) { lampOn = !lampOn; click(0, 1800); } else if (/^Digit[1-4]$/.test(k)) pickGun(k[5] - 1); return; }
  if (k === 'Escape') { if (place || amove) { place = null; amove = false; } else if (sel.size) sel.clear(); else return pausa(); ui(); }
  else if (k === T.entrar) { const u = units(); if (u.length) enter(u.find(i => E.get(i).D.army) || u[0]); else if (M && M.h && E.has(M.h)) enter(M.h); else tip(tx('Selecione uma unidade antes de apertar {entrar}'), 3); }
  else if (k === T.atacar) act('amove'); else if (k === T.parar) act('stop'); else if (k === T.base) { const b = BASE[team]; C.x = b[0]; C.z = b[1]; }
  else if ([1, 2, 3, 4, 5, 6].some(i => T['op' + i] === k)) { const b = $('cmds').querySelectorAll('[data-h]')[[1, 2, 3, 4, 5, 6].findIndex(i => T['op' + i] === k)]; if (b) b.click(); }
  else if (k === T.curar) { if (units().some(i => { const e = E.get(i); return e.t === 'coletor' || e.D.cura; })) act('trata'); } else if (k === T.socorro) act('socorro');
  else if (/^Digit[1-9]$/.test(k)) ev.shiftKey ? salvaGrupo(k[5], true) : usaGrupo(k[5]);
});
addEventListener('keyup', ev => { keys[limpaT(ev.code)] = 0; }); addEventListener('blur', () => { keys = {}; firing = aiming = false; });

// ───────── Missões ─────────
let feitas = []; try { feitas = JSON.parse(localStorage.getItem('fv-missoes') || '[]'); } catch (e) {}
const campDe = i => CAMPANHAS.findIndex(c => c.m.includes(i)), numero = i => CAMPANHAS[campDe(i)].m.indexOf(i) + 1; // o número da missão conta dentro da campanha
let CAMP = 0; try { CAMP = clamp(+localStorage.getItem('fv-campanha') | 0, 0, CAMPANHAS.length - 1); } catch (e) {}
function trocaCamp(k) { CAMP = k; try { localStorage.setItem('fv-campanha', k); } catch (e) {} }
const falta = k => CAMPANHAS[k].m.find(i => !feitas.includes(i)); // próxima missão por fazer, ou undefined
const proxima = () => falta(CAMP) ?? CAMPANHAS.map((_, k) => falta(k)).find(i => i !== undefined) ?? CAMPANHAS[CAMP].m[0];
const PROTA = MISSOES.map(m => m.foto ? m.foto : m.quem ? [ELENCO[m.quem].t, ELENCO[m.quem].k] : [m.t || 'tanque', (m.raca || [0])[0]]); // quem aparece no cartão
function missionList() {
  const pronto = $('play').dataset.ok && fotosOk, n = feitas.filter(i => MISSOES[i]).length, p = proxima();
  const C0 = CAMPANHAS[CAMP]; $('camps').innerHTML = CAMPANHAS.map((c, k) => `<button data-c="${k}" aria-pressed="${k === CAMP}" style="--c:${CLUZ[k]}">${RACAS[k].nome}<small>${c.m.filter(i => feitas.includes(i)).length} de ${c.m.length}</small></button>`).join(''); $('campt').innerHTML = `<b>${C0.nome}</b>${C0.txt}`;
  $('miss').innerHTML = C0.m.map((i, j) => { const m = MISSOES[i], [t, k] = PROTA[i], foto = ICON[k + t]; return `<button data-m="${i}" class="${feitas.includes(i) ? 'feita' : ''}" ${pronto ? '' : 'disabled'}><span class="rt" ${foto ? `style="background-image:url(${foto})"` : ''}><i>${feitas.includes(i) ? 'Feita' : j + 1}</i></span><span>${m.aula ? '<em>Aprenda a jogar</em>' : ''}<b>${m.nome}</b><small>${m.resumo}</small></span></button>`; }).join('');
  $('feitasn').textContent = `${n} de ${MISSOES.length}`; if (!pronto) return; pintaSalvos(); const c = $('cont'), l = document.createElement('small'), sv = leSalvo('auto'); if (sv) { l.textContent = tituloSalvo(sv) + ', ' + relogio(sv.jogo.time | 0); c.replaceChildren('Continuar partida', l); c.disabled = false; c.dataset.m = 'auto'; $('carga').hidden = true; return; } l.textContent = `${RACAS[campDe(p)].nome} ${numero(p)}. ${MISSOES[p].nome}`; c.replaceChildren(n === MISSOES.length ? 'Jogar de novo' : n ? 'Continuar campanha' : 'Começar campanha', l); c.disabled = false; c.dataset.m = p; $('carga').hidden = true;
}
// Retratos da facção da campanha aberta, feitos só quando fazem falta
function retratosCamp() { const f = [...new Set(CAMPANHAS[CAMP].m.map(i => PROTA[i][1]))].filter(k => !ICON[k + 'soldado']); if (fotosOk && f.length) FVM.modelos(f).then(() => { const g = f.filter(k => !ICON[k + 'soldado']); if (mode !== 'menu' || !g.length) return; portraits(g); resize(); missionList(); }).catch(() => {}); }
$('miss').onclick = $('cont').onclick = ev => { const b = ev.target.closest('button'); if (b && b.dataset.m) { audio(); b.blur(); if (b.dataset.m === 'auto') return carrega('auto', $('prep')); play(+b.dataset.m); } };
$('camps').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; trocaCamp(+b.dataset.c); missionList(); retratosCamp(); PALCO.mostra(...PROTA[proxima()]); $('camps').children[CAMP].focus(); };
$('miss').onpointerover = $('miss').onfocusin = ev => { const b = ev.target.closest('button'); if (b && fotosOk) PALCO.mostra(...PROTA[b.dataset.m]); };
function play(i, aviso = $('prep')) { trocaCamp(campDe(i)); prepara(MISSOES[i].raca || [0, 1], MISSOES[i].mapa || 0, () => { aviso.textContent = ''; missionList(); joga(i); }, aviso); }
function joga(i) { start(new LocalNet(1, false, i)); mood(MISSOES[i].hora === 'noite' ? 1 : 0); tip(''); if (MISSOES[i].t) { try { const p = gl.requestPointerLock(); p && p.catch && p.catch(() => {}); } catch (e) {} } for (const p of MISSOES[i].passos) if (p.fala) carregaVoz('h' + p.fala[0]); }
// Rádio: um personagem fala no começo do passo, com retrato, texto e voz
let radioT = 0, avisoN = 0;
function radio([quem, txt], cat) {
  const q = ELENCO[quem], foto = ICON[q.k + q.t]; $('radq').textContent = q.nome; $('radq').style.color = CLUZ[q.k]; $('radt').textContent = txt; $('radf').hidden = !foto; if (foto) $('radf').src = foto; $('radio').hidden = false; radioT = 5 + txt.length * .05;
  const k = 'h' + quem, F = FVV[k] && FVV[k][cat], v = F && AC && !muted && carregaVoz(k), J = net, n = S && S.m && S.m.n; if (!v) return;
  const diz = () => { if (net !== J || !S || !S.m || S.m.n !== n || !v.b || muted) return; calaVoz(); calaIni(); tocaVoz(v.b, F[0], null); vozIni = AC.currentTime; vozFim = vozIni + F[0][1]; }; v.b ? diz() : v.p.then(diz);
}
function missionSnap(m) {
  if (!M || M.n !== m.n) { $('obj').hidden = !m.txt; $('objt').textContent = tx(m.txt); $('objn').textContent = `Objetivo ${Math.min(m.n + 1, m.de)} de ${m.de}`; if (M) { click(0, 1500); click(.12, 2100); } else avisoN = 0; if (m.fala) radio(m.fala, net.missao + '.' + m.n); else $('radio').hidden = true; }
  if (!$('radio').hidden) $('radio').style.top = $('obj').offsetTop + $('obj').offsetHeight + 8 + 'px';
  if (m.aviso && m.aviso[0] !== avisoN) { avisoN = m.aviso[0]; tip(m.aviso[1], 5); if (fp) { yaw = fp.yaw; fp.v = 0; } }
  document.body.classList.toggle('solo', !!m.so); $('objc').textContent = m.onda ? `Ataque em ${m.onda} s` : [m.tempo >= 0 ? `Tempo: ${relogio(m.tempo)}` : '', m.falta ? `Restam ${m.falta}` : ''].filter(Boolean).join('   '); M = m; if (m.so && m.h && m.h !== heroi && E.has(m.h)) { heroi = m.h; enter(m.h); }
}

// ───────── Interface ─────────
let cardKey = '';
function tip(t, s = 4) { $('tip').textContent = t; $('tip').hidden = !t; tipT = t ? s : 0; }
const poor = t => S.ore < DM(t).cost ? 'Falta minério' : S.gas < (DM(t).gas || 0) ? 'Falta gás: mande coletores à fumarola verde' : '';
const price = t => `<i class="o">${DM(t).cost}</i>${DM(t).gas ? `<i class="g">${DM(t).gas}</i>` : ''}`;
function act(a, t) {
  const ids = units(), b = bld();
  if (a === 'poder') return usaPoder(t);
  if (a === 'amove' && ids.length) { amove = true; place = null; tip('Clique no ponto de ataque', 3); falaDe(ids, 's'); } else if (a === 'stop') { net.send({ k: 'stop', ids }); ROTAS = ROTAS.filter(r => !r.ids.some(i => ids.includes(i))); falaDe(ids, 'o'); } else if (a === 'enter') { const i = ids.find(i => E.get(i).D.army) || ids[0]; enter(i); falaDe([i], 'o'); }
  else if (a === 'trata' && ids.length) { amove = 'trata'; place = null; tip('Clique na unidade ferida', 4); falaDe(ids, 's'); }
  else if (a === 'bomba' && b) { amove = 'bomba'; place = null; tip('Escolha o alvo no terreno ou no mapa. Botão direito cancela.', 5); }
  else if (a === 'socorro') { const f = [...sel].map(i => E.get(i)).filter(e => e && e.team === team && e.hp < e.D.hp), T = [...E.values()].filter(e => e.team === team && !e.D.b), falta = f.find(e => !T.some(u => trata(u, e))); net.send({ k: 'socorro', ids: f.map(e => e.id) }); const q = f.map(e => T.filter(u => trata(u, e)).sort((a, b) => Math.hypot(a.x - e.x, a.z - e.z) - Math.hypot(b.x - e.x, b.z - e.z))[0]).find(Boolean); if (q) falaDe([q.id], 'c'); if (falta) tip('Falta um ' + nome(VIVOS.includes(falta.t) ? 'medico' : 'coletor', team) + ' para cuidar de ' + nome(falta.t, team), 3); }
  else if (a === 'obra' && b) { const w = [...E.values()].filter(e => e.team === team && e.t === 'coletor').map(e => e.id); if (!w.length) return tip('Você não tem ' + nome('coletor', team) + '. Treine um em ' + nome('central', team) + '.', 3); net.send({ k: 'obra', id: b.id, ids: w }); const d = i => Math.hypot(E.get(i).x - b.x, E.get(i).z - b.z); fala('coletor', 'c', E.get(w.sort((i, j) => d(i) - d(j))[0])); }
  else if (a === 'build') { if (poor(t)) return tip(poor(t), 2); place = t; amove = false; tip('Clique no terreno para construir. Botão direito cancela.', 3); falaDe(ids, 's'); }
  else if (a === 'train' && b) { if (poor(t)) return tip(poor(t), 2); if (DEF[t].up === 1 && S.up[t] + b.x2[0].filter(q => q === t).length >= 3) return tip('Melhoria já está no nível máximo', 2); if (DEF[t].sup && S.s + DEF[t].sup * (DM(t).n || 1) > S.c) return tip('Limite de tropas. Construa mais um prédio para ampliar.', 3); net.send({ k: 'train', id: b.id, t }); fala(t, 't', b); } else if (a === 'cancel' && b) net.send({ k: 'cancel', id: b.id });
}
$('cmds').addEventListener('click', ev => { const b = ev.target.closest('button'); if (b) { audio(); act(b.dataset.a, b.dataset.t); b.blur(); } });
function ui() {
  if (!S) return; $('ore').textContent = S.ore; $('gas').textContent = S.gas; $('sup').textContent = S.s + '/' + S.c; const t = S.t | 0; $('clock').textContent = (t / 60 | 0) + ':' + String(t % 60).padStart(2, '0');
  { const p = S.t % RIO_CICLO, n = Math.ceil(150 - p), al = p >= 150 && p < 196; $('rio').hidden = (!!S.m && !S.m.ch) || !MAPA.rio; $('rion').textContent = p < 150 ? 'cheia em ' + (n / 60 | 0) + ':' + String(n % 60).padStart(2, '0') : p < RIO_FECHA ? 'cruze já: ' + Math.ceil(RIO_FECHA - p) : p < 165 ? 'pontes fechadas' : al ? 'cheia' : 'baixando'; $('rion').className = al ? 'low' : ''; }
  if (fp) { const e = E.get(fp.id); if (e) $('hpb').style.width = e.hp / e.D.hp * 100 + '%'; if (S.w) { $('mun').textContent = S.w[2] > 0 ? 'Recarregando' : S.w[1]; $('pen').textContent = S.w[2] > 0 ? '' : '/ ' + (S.w[3] < 0 ? '∞' : S.w[3]); $('mun').className = S.w[1] <= ARMAS[S.w[0]].pente * .25 || !S.w[3] ? 'low' : ''; } { const P = PODER[fp.D && e ? e.k : minha()][fp.t]; if (P && e) { $('podf').textContent = `${T.poder ? tn('poder') + ': ' : ''}${P.nome}, ${e.pod < 0 ? 'ligado ' + -e.pod + ' s' : e.pod ? 'volta em ' + e.pod + ' s' : 'pronto'}`; $('podf').className = e.pod < 0 ? 'on' : e.pod ? '' : 'ok'; } } $('cdb').style.width = (1 - Math.min(1, S.cd / fp.D.cdt)) * 100 + '%'; return; }
  pintaGrupos();
  const L = [...sel].map(i => E.get(i)).filter(Boolean), b = bld(), own = L.length && L[0].team === team, btn = (a, n, s, h, t = '', dis = 0) => `<button data-a="${a}" data-t="${t}" ${t ? 'data-h' : ''} class="${a === 'enter' ? 'go' : t ? 'pic' : ''}" ${dis ? 'disabled' : ''}>${t ? `<img src="${icone(t, team)}" alt="">` : ''}<span>${n}<small>${s}</small></span>${t ? `<kbd>${h}</kbd>` : ''}</button>`;
  const ferido = L.some(e => e.team === team && e.hp < e.D.hp && (!e.D.b || e.st >= 1)), chama = () => ferido ? btn('socorro', L.every(e => VIVOS.includes(e.t)) ? 'Chamar socorro' : 'Mandar consertar', L.every(e => VIVOS.includes(e.t)) ? nome('medico', team) + ` mais próximo (${tn('socorro')})` : nome('coletor', team) + ` mais próximo (${tn('socorro')})`, 'T') : '';
  let pic = '', info = '<b>Nada selecionado</b><span>Clique numa unidade ou arraste para pegar um grupo. ' + tn('base') + ' volta à base.</span>', cmds = '';
  if (L.length) {
    if (L.length === 1) { const e = L[0]; pic = icone(e.t, e.team); info = `<b>${nome(e.t, e.team)}${own ? '' : ' inimigo'}</b><span>Vida ${Math.max(0, e.hp)} de ${e.D.hp}`; if (e.D.esc) info += `, escudo ${e.esc} de ${e.D.esc}`; if (e.D.b && e.st < 1) info += `, ${b && !b.x2[2] ? 'obra parada em' : 'em construção'} ${Math.round(e.st * 100)}%`; else if (b && b.x2[0].length) info += `<br>Treinando ${b.x2[0].map(q => nome(q, team)).join(', ')} (${Math.round(b.x2[1] * 100)}%)`; if (own && PODER[e.k][e.t]) info += `<br>${PODER[e.k][e.t].nome}: ${PODER[e.k][e.t].txt}`; info += '</span>'; }
    else { pic = icone(L[0].t, L[0].team); const c = {}; for (const e of L) c[e.t] = (c[e.t] || 0) + 1; info = `<b>${L.length} unidades</b><span>${Object.entries(c).map(([t, n]) => n + '× ' + nome(t, L[0].team)).join(', ')}</span>`; }
    if (own) { const has = t => [...E.values()].some(e => e.team === team && e.t === t && e.st >= 1);
      if (b) { if (b.st >= 1) { cmds = b.D.makes.map((t, i) => { const u = DEF[t].up, rq = DEF[t].req, falta = rq && !has(rq), max = u === 1 ? S.up[t] >= 3 : u === 2 && (b.x2[3] || b.x2[0].length); return btn('train', nome(t, team) + (u === 1 ? ' ' + Math.min(3, S.up[t] + 1) : ''), falta ? 'exige ' + nome(rq, team) : max ? (u === 2 ? (b.x2[3] ? 'pronta' : 'montando') : 'nível máximo') : price(t), tn('op' + (i + 1)), t, falta || max || b.x2[0].length >= 5); }).join(''); if (b.x2[3]) cmds += '<button data-a="bomba" class="nuc"><span>Lançar<small>escolher o alvo</small></span></button>'; cmds += chama(); if (b.x2[0].length) cmds += btn('cancel', 'Cancelar', 'devolve o custo', ''); } else if (!b.x2[2]) cmds = btn('obra', 'Retomar obra', 'chama o ' + nome('coletor', team) + ' mais próximo', ''); }
      else { cmds = btn('enter', 'Entrar', tx('1ª pessoa ({entrar})'), '') + btn('amove', 'Atacar', tx('área ({atacar})'), '') + btn('stop', 'Parar', tx('({parar})'), '') + (L.some(e => e.t === 'coletor' || e.D.cura) ? btn('trata', L.some(e => e.t === 'coletor') ? 'Consertar' : 'Curar', tx('quem? ({curar})'), '') : '') + chama() + (q => q.length > 3 ? `<div class="pods">${q.join('')}</div>` : q.join(''))([...new Set(L.map(e => e.t))].filter(t => PODER[minha()][t]).map(t => { const P = PODER[minha()][t]; return `<button data-a="poder" data-t="${t}" class="pod" title="${P.txt} Recarga: ${P.rec} s."><img src="${icone(t, team)}" alt=""><span>${P.nome}<small></small></span>${T.poder ? `<kbd>${tn('poder')}</kbd>` : ''}<i></i></button>`; }));
        if (L.every(e => e.t === 'coletor')) cmds += ['quartel', 'fabrica', 'hangar', 'torre', 'central', 'silo'].map((t, i) => { const r = DEF[t].req, ok = !r || has(r); return btn('build', nome(t, team), ok ? price(t) : 'exige ' + nome(r, team), tn('op' + (i + 1)), t, !ok); }).join(''); }
    }
  }
  if (info + cmds !== cardKey) { cardKey = info + cmds; $('info').innerHTML = info; $('pic').hidden = !pic; if (pic) $('pic').src = pic; if ($('cmds').dataset.c !== cmds) { $('cmds').innerHTML = cmds; $('cmds').dataset.c = cmds; } } if (own && !b) pintaPoder(L);
}
const depois = i => CAMPANHAS[campDe(i)].m[numero(i)] ?? -1; // missão seguinte da mesma campanha
function finish(win, st) { apagaSalvo('auto'); if (!(net.missao >= 0)) setTimeout(() => falaChefe(win ? 'l' : 'w'), 900); if (fp) leave(); $('end').hidden = false; const mi = net.missao; $('endt').textContent = mi >= 0 ? 'Missão concluída' : win ? 'Vitória' : 'Derrota'; if (mi >= 0 && win) { if (!feitas.includes(mi)) feitas.push(mi); if (logado) api('missao', { missao: mi, segundos: Math.round(S.t) || 1 }).catch(() => {}); try { localStorage.setItem('fv-missoes', JSON.stringify(feitas)); } catch (e) {} missionList(); } $('prox').hidden = !(mi >= 0 && depois(mi) >= 0); if (mi >= 0 && depois(mi) < 0) $('endt').textContent = 'Campanha concluída'; $('ends').textContent = st ? `${st[team].k} inimigos destruídos, ${st[team].l} perdas` : ''; if (ONLINE) me(); }
$('prox').onclick = () => play(depois(net.missao), $('ends'));
$('again').onclick = () => { if (fp) leave(); start(new LocalNet(1, true)); missionList(); if (ONLINE) me(); };
$('quit').onclick = () => { $('quit').blur(); pausa(); };
$('snd').onclick = () => { muted = !muted; if (muted) { calaVoz(); calaIni(); } $('snd').textContent = 'Som: ' + (muted ? 'desligado' : 'ligado'); $('snd').blur(); };
$('qual').onclick = () => { grafico((quality + 1) % 3); $('qual').blur(); };
function grafico(g) { OPT.graf = g; auto = 1; seen = 0; quality = g < 0 ? 2 : g; setQ(); $('graf').value = g; saveOpt(); }
function setQ() { $('qual').textContent = 'Gráfico: ' + ['leve', 'médio', 'alto'][quality]; sun.castShadow = quality > 0; for (const k in mats) mats[k].needsUpdate = true; if (TER) TER.detalhe(quality); bloom.enabled = quality > 0; aoP.enabled = quality > 1 && R.capabilities.isWebGL2; { const n = quality > 1 ? 4096 : 2048; if (sun.shadow.mapSize.x !== n) { sun.shadow.mapSize.set(n, n); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } } resize(); }
$('lv').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; level = +b.dataset.l; for (const x of $('lv').children) x.setAttribute('aria-pressed', x === b); };
let fotosOk = false; const libera = () => { if (!fotosOk || !$('play').dataset.ok) return; $('play').disabled = false; missionList(); if (SEC === 'tropas') pintaGente(); };
FVM.loading.onProgress = (u, a, b) => { if (!fotosOk) $('carga').firstChild.style.width = a / b * 100 + '%'; }; FVM.loading.onLoad = () => { fotosOk = true; libera(); }; FVM.loading.onError = u => console.warn('textura ausente', u); if (FVM.loading.pronto) FVM.loading.onLoad();
$('play').onclick = () => { audio(); $('play').blur(); const rc = [...FAC]; prepara(rc, MAPASEL, () => { $('prep').textContent = ''; start(new LocalNet(level, false, -1, rc, MAPASEL)); }, $('prep')); };
// Seções do menu. Cada uma muda quem está em cena.
function abre(sec) {
  SEC = SEC === sec ? '' : sec; for (const b of $('nav').querySelectorAll('[data-sec]')) { b.setAttribute('aria-expanded', b.dataset.sec === SEC); $('s-' + b.dataset.sec).hidden = b.dataset.sec !== SEC; }
  if (SEC === 'salvos') { certeza = ''; pintaSalvos(); } if (SEC !== 'opcoes' && capt) { capt = ''; pintaTeclas(); }
  if (SEC === 'tropas') pintaGente(); else if (SEC === 'campanha' && fotosOk) PALCO.mostra(...PROTA[proxima()]); else PALCO.tropa(FAC[0]);
  if (SEC === 'campanha') retratosCamp();
}
$('nav').onclick = ev => { const b = ev.target.closest('[data-sec]'); if (b) abre(b.dataset.sec); };
addEventListener('keydown', ev => { if (mode === 'menu' && ev.key === 'Escape' && SEC) { const b = $('nav').querySelector(`[data-sec=${SEC}]`); abre(SEC); b.focus(); } });
// Galeria: o elenco das missões e as unidades de cada facção
const FUNCAO = { coletor: 'Colhe minério e gás, constrói e conserta máquinas.', soldado: 'Faz de tudo. Em primeira pessoa, leva quatro armas.', tanque: 'Lento e pesado. A traseira é o ponto fraco.', moto: 'Rápida e barata. Boa para perseguir e flanquear.', caca: 'Passa por cima de tudo, até da cheia.', cria: 'Ataca em bando e morde de perto.', bruto: 'Enorme e resistente. Só aparece nas missões.', medico: 'Cura a tropa a pé por perto e não ataca.', atirador: 'O maior alcance a pé. Tiro na cabeça vale por dois.', incendiario: 'Jato curto que limpa enxames.', guardiao: 'O escudo corta mais da metade do dano que vem de frente.', granadeiro: 'Explode em área e castiga prédios de longe.' };
let GR = 'elenco', QUEM = 'bento', gente = 0;
function pintaGente() {
  $('abas').innerHTML = ['Elenco', ...RACAS.map(r => r.nome)].map((n, i) => `<button data-g="${i ? i - 1 : 'elenco'}" aria-pressed="${GR === (i ? i - 1 : 'elenco')}">${n}</button>`).join('');
  const L = GR === 'elenco' ? Object.entries(ELENCO).map(([id, q]) => [id, q.t, q.k, q.nome]) : Object.keys(FUNCAO).map(t => [t, t, GR, NM[GR][t] || DEF[t].nome]); if (!L.some(l => l[0] === QUEM)) QUEM = L[0][0];
  $('gente').innerHTML = L.map(([id, t, k, n]) => `<button data-q="${id}" aria-pressed="${id === QUEM}"><img alt="" ${ICON[k + t] ? `src="${ICON[k + t]}"` : ''}><span>${n}</span></button>`).join('');
  const [, t, k, n] = L.find(l => l[0] === QUEM), D = TAB[k][t], q = ELENCO[QUEM], seg = v => v.toFixed(1).replace('.', ','); $('ficha').innerHTML = `<b>${n}</b><p>${GR === 'elenco' ? `${q.papel}. ${q.txt}` : FUNCAO[t]}</p><p>Poder: <strong>${PODER[k][t].nome}</strong>. ${PODER[k][t].txt} ${TOQUE[k].txt}</p><dl><dt>Vida</dt><dd>${D.hp}${D.esc ? ' + ' + D.esc : ''}</dd><dt>Dano por segundo</dt><dd>${D.cura ? 'cura ' + D.cura : seg(D.dmg / D.cdt)}</dd><dt>Alcance</dt><dd>${seg(D.range)} m</dd><dt>Velocidade</dt><dd>${seg(D.spd)}</dd><dt>Custo</dt><dd>${D.cost}${D.gas ? ' + ' + D.gas + ' gás' : ''}</dd></dl>`;
  if (!fotosOk) return; PALCO.mostra(t, k); const falta = [...new Set(L.map(l => l[2]))].filter(k => !ICON[k + 'soldado']), m = ++gente; if (falta.length) { $('prep').textContent = 'Chamando ' + falta.map(k => RACAS[k].nome).join(' e '); FVM.modelos(falta).then(() => { $('prep').textContent = ''; if (mode !== 'menu') return; const f = falta.filter(k => !ICON[k + 'soldado']); if (f.length) { portraits(f); resize(); } if (m === gente && SEC === 'tropas') pintaGente(); missionList(); }).catch(() => { $('prep').textContent = 'Não deu para carregar. Tente de novo.'; }); }
}
$('abas').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; GR = b.dataset.g === 'elenco' ? 'elenco' : +b.dataset.g; pintaGente(); $('abas').querySelector('[aria-pressed=true]').focus(); };
$('gente').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; QUEM = b.dataset.q; pintaGente(); $('gente').querySelector('[aria-pressed=true]').focus(); };
// Escolha das facções, guardada no navegador. As duas são sempre diferentes.
let FAC = [0, 2]; try { const f = JSON.parse(localStorage.getItem('fv-faccoes') || '[0,2]'); if (f.length === 2 && f.every(k => RACAS[k]) && f[0] !== f[1]) FAC = f; } catch (e) {}
function pintaFac() { for (const q of [0, 1]) $('fac' + q).innerHTML = RACAS.map((r, k) => `<button data-k="${k}" aria-pressed="${FAC[q] === k}" style="--c:${COR[k]}" ${q && k === FAC[0] ? 'disabled' : ''}>${r.nome}</button>`).join(''); $('fact').textContent = RACAS[FAC[0]].txt; }
for (const q of [0, 1]) $('fac' + q).onclick = ev => { const b = ev.target.closest('button'); if (!b) return; const k = +b.dataset.k; if (!q && FAC[1] === k) FAC[1] = FAC[0]; FAC[q] = k; try { localStorage.setItem('fv-faccoes', JSON.stringify(FAC)); } catch (e) {} guardaPref(); pintaFac(); pintaMapa(); PALCO.tropa(FAC[0]); $('fac' + q).children[k].focus(); }; pintaFac();
// Escolha do mapa, com uma planta desenhada a partir dos próprios dados
let MAPASEL = 0; try { const m = +localStorage.getItem('fv-mapa'); if (MAPAS[m]) MAPASEL = m; } catch (e) {}
function planta(M) { const t = FVM.mapa.TEMA[M.id], cv = document.createElement('canvas'), n = cv.width = cv.height = 120, x = cv.getContext('2d'), k = n / (2 * HALF), p = v => (v + HALF) * k, c = (o, r, f) => { x.fillStyle = f; x.beginPath(); x.arc(p(o[0]), p(o[1]), r * k, 0, 7); x.fill(); };
  x.fillStyle = t.mini[0]; x.fillRect(0, 0, n, n); x.lineCap = 'round'; if (M.rio) { x.strokeStyle = M.rioLava ? '#ff6a20' : '#4f9aa0'; x.lineWidth = 6; x.beginPath(); M.RIO.forEach((r, i) => x[i ? 'lineTo' : 'moveTo'](p(r[0]), p(r[1]))); x.stroke(); }
  for (const l of M.LAGOS) c(l, l[2], M.id === 'geleira' ? '#6fa3c0' : '#4f9aa0'); for (const l of M.LAVA) c(l, l[2], '#ff6a20'); for (const r of M.ROCKS) c(r, r[2], t.mini[1]); for (const o of M.NODES) c(o, 2.4, o[3] ? '#7dff7a' : '#9fefff'); x.strokeStyle = '#e0d2b0'; x.lineWidth = 3; for (const b of M.PONTES) { x.beginPath(); x.moveTo(p(b.x - b.tz * 15), p(b.z + b.tx * 15)); x.lineTo(p(b.x + b.tz * 15), p(b.z - b.tx * 15)); x.stroke(); } c(M.BASE[0], 7, COR[FAC[0]]); c(M.BASE[1], 7, COR[FAC[1]]); return cv; }
function pintaMapa() { $('mapa').replaceChildren(...MAPAS.map((M, i) => { const b = document.createElement('button'); b.dataset.m = i; b.setAttribute('aria-pressed', i === MAPASEL); b.append(planta(M), M.nome); return b; })); $('mapat').textContent = MAPAS[MAPASEL].txt; }
$('mapa').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; MAPASEL = +b.dataset.m; try { localStorage.setItem('fv-mapa', MAPASEL); } catch (e) {} guardaPref(); pintaMapa(); $('mapa').children[MAPASEL].focus(); FVM.mapa.gera(MAPASEL); /* já vai calculando */ }; pintaMapa();
const inv = $('inv'), sens = $('sens'), saveOpt = () => { OPT = { ...OPT, sens: +sens.value, inv: inv.checked, vol: +$('vol').value, borda: $('borda').checked }; $('sensv').textContent = OPT.sens.toFixed(2).replace('.', ',') + '×'; $('volv').textContent = Math.round(OPT.vol * 100) + '%'; if (MESTRE) MESTRE.gain.value = .9 * OPT.vol; try { localStorage.setItem('fv-mouse', JSON.stringify(OPT)); } catch (e) {} guardaPref(); };
inv.checked = !!OPT.inv; sens.value = OPT.sens; $('vol').value = OPT.vol; $('borda').checked = OPT.borda !== false; $('graf').value = OPT.graf; if (OPT.graf >= 0) quality = OPT.graf; inv.onchange = sens.oninput = $('vol').oninput = $('borda').onchange = saveOpt; $('graf').onchange = () => grafico(+$('graf').value); saveOpt();

// Trocar teclas: clique na ação e aperte a tecla nova
let capt = '';
function pintaTeclas(aviso = '') {
  $('teclas').innerHTML = ['Nos dois modos', 'No comando', 'Dentro da unidade'].map((t, o) => `<div class="rot">${t}</div><div class="tcs">${ACOES.filter(a => a[3] === o).map(([a, , n]) => `<button data-a="${a}" class="${capt === a ? 'cap' : ''}"><span>${n}</span><kbd class="${T[a] ? '' : 'sem'}">${capt === a ? 'Aperte a tecla' : tn(a)}</kbd></button>`).join('')}</div>`).join(''); $('teclav').textContent = aviso;
}
function guardaTeclas() { try { localStorage.setItem('fv-teclas', JSON.stringify(T)); } catch (e) {} guardaPref(); cardKey = ''; if (M) $('objt').textContent = tx(M.txt); if (S && mode === 'rts') ui(); }
// Tecla repetida: a outra ação fica com a tecla antiga desta; se nem essa servir, fica sem tecla e o painel avisa
function trocaTecla(a, k) {
  const velha = T[a], o = ondeDe(a), rivais = ACOES.filter(q => q[0] !== a && T[q[0]] === k && junto(q[3], o)); T[a] = k; const L = [];
  for (const [b, , n, ob] of rivais) { T[b] = velha && velha !== k && !ACOES.some(q => q[0] !== b && T[q[0]] === velha && junto(q[3], ob)) ? velha : ''; L.push(T[b] ? `${n} passou para ${tn(b)}.` : `${n} ficou sem tecla: escolha outra.`); }
  guardaTeclas(); return L.join(' ');
}
$('teclas').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; capt = capt === b.dataset.a ? '' : b.dataset.a; pintaTeclas(capt ? 'Esc cancela.' : ''); $('teclas').querySelector(`[data-a=${b.dataset.a}]`).focus(); };
addEventListener('keydown', ev => {
  if (!capt) return; ev.preventDefault(); ev.stopImmediatePropagation(); if (ev.repeat) return; const k = limpaT(ev.code), a = capt; if (k === 'Escape') { capt = ''; pintaTeclas(); } else if (!k || PROIBIDA.test(k)) return pintaTeclas('Essa tecla é reservada. Escolha outra ou aperte Esc.'); else { capt = ''; pintaTeclas(trocaTecla(a, k)); }
  engole = 1; $('teclas').querySelector(`[data-a=${a}]`).focus();
}, true);
let engole = 0; addEventListener('keyup', ev => { if (engole) { engole = 0; ev.preventDefault(); } }, true); // o Espaço recém-escolhido não clica no botão
$('tpad').onclick = () => { capt = ''; padrao(); guardaTeclas(); pintaTeclas('Teclas originais de volta.'); }; pintaTeclas();
if (navigator.keyboard && navigator.keyboard.getLayoutMap) navigator.keyboard.getLayoutMap().then(m => { LAYOUT = m; pintaTeclas(); }).catch(() => {});

// ───────── Jogos salvos (neste navegador) e pausa ─────────
const VAGAS = ['auto', '1', '2', '3'], leSalvo = v => { try { const d = JSON.parse(localStorage.getItem('fv-jogo-' + v)); return d && d.jogo ? d : null; } catch (e) { return null; } };
function apagaSalvo(v) { try { localStorage.removeItem('fv-jogo-' + v); } catch (e) {} }
const podeSalvar = () => !!(net && net.S && !net.demo && !ended && !net.S.over);
function salvaEm(v) {
  if (!podeSalvar()) return false; const b = net.S.bots[0]; autoT = 0;
  try { localStorage.setItem('fv-jogo-' + v, JSON.stringify({ quando: Date.now(), missao: net.missao, nivel: net.missao >= 0 ? 0 : b.hard, C: { x: C.x, z: C.z, h: C.h }, grupos: groups, corpos: [...CHAO.map(c => c.f), ...CORPOS.filter(c => c.v7 !== 2).map(ficha5)], jogo: salva(net.S) })); return true; } catch (e) { return false; }
}
const autoSalva = () => salvaEm('auto');
function carrega(v, aviso) {
  const d = leSalvo(v); if (!d) return; const jogo = retoma(d.jogo); if (!jogo) { aviso.textContent = 'Este jogo salvo é de uma versão antiga e não abre mais.'; return; } audio();
  prepara(jogo.raca, d.jogo.mapa, () => { aviso.textContent = ''; const mi = jogo.missao ? jogo.missao.i : -1; start(new LocalNet(1, false, mi, jogo.raca, d.jogo.mapa, jogo)); if (mi >= 0) mood(MISSOES[mi].hora === 'noite' ? 1 : 0); if (d.C) C = { x: +d.C.x || 0, z: +d.C.z || 0, h: clamp(+d.C.h || 44, 16, 78) }; groups = d.grupos || {}; for (const f of Array.isArray(d.corpos) ? d.corpos : []) if (DEF[f[0]] && RACAS[f[1]]) deita(f); if (mi >= 0) for (const p of MISSOES[mi].passos) if (p.fala) carregaVoz('h' + p.fala[0]); tip('Jogo retomado', 2.5); }, aviso);
}
const tituloSalvo = d => d.missao >= 0 ? `${RACAS[campDe(d.missao)].nome} ${numero(d.missao)}. ${MISSOES[d.missao].nome}` : `${RACAS[d.jogo.raca[0]].nome} contra ${RACAS[d.jogo.raca[1]].nome}`;
const detalheSalvo = d => [d.missao >= 0 ? `Objetivo ${d.jogo.missao.n + 1} de ${MISSOES[d.missao].passos.length}` : `${MAPAS[d.jogo.mapa].nome}, ${['fácil', 'normal', 'difícil'][d.nivel] || ''}`, relogio(d.jogo.time | 0), new Date(d.quando).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })].join(' · ');
let certeza = '';
function pintaSalvos(aviso = '') {
  const L = VAGAS.map(v => [v, leSalvo(v)]), jogando = podeSalvar(); $('salvosn').textContent = L.filter(l => l[1]).length || '';
  $('salvos').innerHTML = L.map(([v, d]) => { const p = d && (d.missao >= 0 ? PROTA[d.missao] : ['soldado', d.jogo.raca[0]]), foto = p && ICON[p[1] + p[0]], n = v === 'auto' ? 'Automático' : 'Espaço ' + v, q = certeza.slice(1) === v ? certeza[0] : '';
    return `<div class="sv"><span class="rt" ${foto ? `style="background-image:url(${foto})"` : ''}></span><div><small>${n}</small><b>${d ? tituloSalvo(d) : 'Vazio'}</b><small>${d ? detalheSalvo(d) : v === 'auto' ? 'O jogo grava aqui a cada 30 segundos e ao sair.' : jogando ? '' : 'Pause uma partida para salvar aqui.'}</small></div><div class="bts">${jogando && v !== 'auto' ? `<button data-f="s" data-v="${v}">${q === 's' ? 'Substituir mesmo' : 'Salvar'}</button>` : ''}${d ? `<button data-f="c" data-v="${v}" class="${jogando ? '' : 'go'}">${q === 'c' ? 'Perder a atual' : 'Carregar'}</button><button data-f="a" data-v="${v}">${q === 'a' ? 'Apagar mesmo' : 'Apagar'}</button>` : ''}</div></div>`; }).join(''); $('salvosv').textContent = aviso;
}
$('salvos').onclick = ev => {
  const b = ev.target.closest('button'); if (!b) return; const { f, v } = b.dataset, foco = () => { const x = $('salvos').querySelector(`[data-f=${f}][data-v="${v}"]`) || $('salvos').querySelector('button'); if (x) x.focus(); };
  if (certeza !== f + v && (f === 'a' || (f === 's' && leSalvo(v)) || (f === 'c' && podeSalvar()))) { certeza = f + v; pintaSalvos(); return foco(); } certeza = ''; // o que se perde pede um segundo clique
  if (f === 's') pintaSalvos(salvaEm(v) ? 'Jogo salvo no espaço ' + v + '.' : 'Não deu para salvar: o navegador está sem espaço ou bloqueia o armazenamento.'); else if (f === 'a') { apagaSalvo(v); pintaSalvos('Jogo apagado.'); missionList(); } else return carrega(v, $('salvosv')); foco();
};
let PARADO = 0, REDES = 0, autoT = 0; // PARADO: 1 só o painel (online segue rodando), 2 parado
function pausa() {
  if (PARADO || mode === 'menu' || ended) return; PARADO = net.S ? 2 : 1; keys = {}; firing = aiming = false; drag = null; if (document.pointerLockElement) document.exitPointerLock(); if (PARADO > 1 && AC) AC.suspend(); $('pausan').textContent = net.S ? '' : 'Partida online não para: a batalha continua.'; $('pausa').querySelector('[data-p=salvos]').hidden = !net.S; $('psair').firstChild.textContent = net.S ? 'Salvar e sair' : 'Sair da partida'; $('pausa').hidden = false; document.body.classList.add('pausado'); painel(''); $('pcont').focus();
}
function painel(p) { // as mesmas seções do menu, emprestadas para a pausa
  capt = certeza = ''; for (const q of ['salvos', 'opcoes']) { const el = $('s-' + q); el.hidden = p !== q; (p === q ? $('pausa') : $('menu')).append(el); } for (const b of $('pausa').querySelectorAll('[data-p]')) b.setAttribute('aria-expanded', b.dataset.p === p); if (p === 'salvos') pintaSalvos(); if (p === 'opcoes') pintaTeclas();
}
function despausa() { if (!PARADO) return; PARADO = 0; painel(''); $('pausa').hidden = true; document.body.classList.remove('pausado'); if (AC) AC.resume(); if (mode === 'fp') { try { const p = gl.requestPointerLock(); p && p.catch && p.catch(() => {}); } catch (e) {} } }
$('pcont').onclick = despausa; for (const b of $('pausa').querySelectorAll('[data-p]')) b.onclick = () => painel(b.getAttribute('aria-expanded') === 'true' ? '' : b.dataset.p);
$('psair').onclick = () => { if (net.S && !autoSalva()) { $('pausan').textContent = 'Não deu para salvar. Clique de novo para sair assim mesmo.'; if (!$('psair').dataset.ja) { $('psair').dataset.ja = 1; return; } } delete $('psair').dataset.ja; despausa(); if (fp) leave(); start(new LocalNet(1, true)); if (SEC) abre(SEC); missionList(); if (ONLINE) me(); };
addEventListener('pagehide', () => autoSalva());
$('touch').hidden = !matchMedia('(pointer:coarse)').matches || matchMedia('(any-pointer:fine)').matches;

// ───────── Conta e partida online (só quando servido pelo servidor do jogo) ─────────
const msg = t => $('msg').textContent = t;
const relogio = s => `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`;
// Preferências acompanham a conta; sem conta, ficam só no navegador
function guardaPref() { if (!logado) return; clearTimeout(prefT); prefT = setTimeout(() => api('preferencias', { sens: OPT.sens, inv: OPT.inv, terceira: third, mapa: MAPASEL, faccoes: FAC, vol: OPT.vol, borda: OPT.borda, teclas: T }).catch(() => {}), 900); }
async function perfil(nome) {
  if (nome !== logado) { // acabou de entrar: junta as missões feitas neste navegador e traz as preferências da conta
    if (feitas.length) await api('missao', { feitas }); const p = (await api('perfil')).preferencias; logado = nome;
    if (p) { if (p.sens) sens.value = p.sens; if ('inv' in p) inv.checked = p.inv; if ('vol' in p) $('vol').value = p.vol; if ('borda' in p) $('borda').checked = p.borda; if (p.teclas) { leTeclas(p.teclas); guardaTeclas(); pintaTeclas(); } if ('terceira' in p) third = p.terceira; if (p.faccoes) { FAC = p.faccoes; pintaFac(); if (!SEC) PALCO.tropa(FAC[0]); } if ('mapa' in p) MAPASEL = p.mapa; pintaMapa(); saveOpt(); } else guardaPref();
  }
  const j = await api('perfil'); feitas = [...new Set([...feitas, ...j.missoes.map(m => m.missao)])]; try { localStorage.setItem('fv-missoes', JSON.stringify(feitas)); } catch (e) {} missionList();
  const L = j.partidas.map(p => { const l = document.createElement('li'), M = MAPAS.find(m => m.id === p.mapa); l.textContent = `${p.ganhou ? 'Vitória' : 'Derrota'} contra ${p.contra}, ${relogio(p.segundos)}${M ? ', ' + M.nome : ''}${p.motivo === 'abandono' ? ' (abandono)' : ''}`; return l; }); if (!L.length) { const l = document.createElement('li'); l.textContent = 'Nenhuma partida online ainda'; L.push(l); } $('hist').replaceChildren(...L);
}
async function api(p, b) { const r = await fetch('/api/' + p, b ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) } : {}); const j = await r.json(); if (!r.ok) throw new Error(j.erro || 'Erro no servidor'); return j; }
async function me() {
  try { const j = await api('me'); $('auth').hidden = !!j.user; $('logged').style.display = j.user ? 'grid' : 'none'; $('logged').hidden = !j.user; $('navu').textContent = j.user ? j.user.nome : ''; if (j.user) $('who').textContent = `${j.user.nome}: ${j.user.v} vitórias, ${j.user.d} derrotas`; if (j.user) await perfil(j.user.nome); else logado = '';
    $('rank').replaceChildren(...j.ranking.map(r => { const l = document.createElement('li'); l.textContent = `${r.nome}: ${r.v} vitórias`; return l; })); } catch (e) { msg(e.message); }
}
async function auth(p) { try { await api(p, { nome: $('user').value, senha: $('pass').value }); $('pass').value = ''; msg(''); me(); } catch (e) { msg(e.message); } }
let wsq = null;
function find() {
  if (wsq) { wsq.onclose = null; wsq.close(); wsq = null; $('find').textContent = 'Jogar online'; return msg(''); } audio();
  const ws = wsq = new WebSocket(location.origin.replace('http', 'ws') + '/ws'); $('find').textContent = 'Cancelar busca'; msg('Conectando');
  const off = t => { wsq = null; $('find').textContent = 'Jogar online'; msg(t); };
  ws.onopen = () => ws.send(JSON.stringify({ k: 'queue', mapa: MAPASEL, code: $('code').value.trim() }));
  ws.onmessage = ev => { const d = JSON.parse(ev.data); if (d.k === 'wait') msg('Procurando adversário'); else if (d.k === 'start') { off('Preparando ' + MAPAS[d.mapa].nome); prepara([0, 1], d.mapa, () => { msg(''); if (ws.readyState > 1) return msg('Conexão perdida. Clique em Jogar online para voltar à partida.'); start(new OnlineNet(ws, d.team, d.mapa)); tip(`${d.names[0]} contra ${d.names[1]}: ${MAPA.nome}`, 4); }); } else if (d.k === 'snap') { if (net.ws === ws) onSnap(d.s); } else if (d.k === 'info') { mode === 'menu' ? msg(d.t) : tip(d.t, 5); } };
  ws.onclose = () => { if (net.ws === ws) { if (!ended) { start(new LocalNet(1, true)); if (SEC !== 'online') abre('online'); msg('Conexão perdida. Clique em Jogar online para voltar à partida.'); } } else off('Conexão encerrada'); };
}
if (ONLINE) { $('navon').hidden = false; $('auth').onsubmit = e => { e.preventDefault(); auth('login'); }; $('reg').onclick = () => auth('register'); $('logout').onclick = async () => { await api('logout', {}); me(); }; $('find').onclick = find;
  $('fsenha').onsubmit = async e => { e.preventDefault(); try { await api('senha', { senha: $('sa').value, nova: $('sn').value }); $('sa').value = $('sn').value = ''; msg('Senha trocada. Os outros aparelhos saíram da conta.'); } catch (x) { msg(x.message); } };
  $('apaga').onclick = async () => { if (!$('sa').value) return msg('Digite a senha atual para apagar a conta.'); if (!confirm('Apagar a conta, o progresso e as preferências? Não dá para desfazer.')) return; try { await api('apagar', { senha: $('sa').value }); $('sa').value = ''; await me(); msg('Conta apagada.'); } catch (x) { msg(x.message); } };
  me(); }

// Um passo: chão seco, água rasa ou, para quem flutua, só um sopro
function passo(e, k, s) {
  const p = V(e.x, (e.y || 0) + .2, e.z), u = !MAPA.rioLava && TER.alt(e.x, e.z) < aguaY(e.x, e.z) - .05 && rioPerto(e.x, e.z)[0] < RIO_CHEIO + 3; if (k === 3 && INF(e.t)) return sound('step', p, s * .35);
  sound('step', p, s); if (u) sound('bite', p, 1);
}
// Quem marcha por perto também se ouve de dentro da unidade
let marchaT = 0; function marcha(dt) {
  if (!fp || !AC || (marchaT -= dt) > 0) return; marchaT = .13 + Math.random() * .1; const L = [...E.values()].filter(e => e.mov && !e.D.b && !e.D.air && e.id !== fp.id && Math.hypot(e.x - fp.x, e.z - fp.z) < 30); if (!L.length) return;
  const e = L[Math.random() * L.length | 0]; passo(e, e.k, e.t === 'bruto' ? 2.6 : e.t === 'tanque' ? 2 : .7);
}

// ───────── Quadro a quadro ─────────
const ov = $('ov'), X = ov.getContext('2d'), mx = miniMap.getContext('2d'), rings = [];
function resize() { W = innerWidth; H = innerHeight; const d = Math.min(devicePixelRatio || 1, [.8, 1.25, 2][quality]) * auto; R.setPixelRatio(d); R.setSize(W, H, false); comp.setPixelRatio(d); comp.setSize(W, H); bloom.setSize(W * d / 2, H * d / 2); { const a = Math.max(2, W * d / 2 | 0), b = Math.max(2, H * d / 2 | 0); AO.prof.setSize(a, b); AO.rt.setSize(a, b); AO.q.material.uniforms.px.value.set(1 / a, 1 / b); grade.uniforms.px.value.set(1 / (W * d), 1 / (H * d)); } bolas.m.material.uniforms.h.value = fire.m.material.uniforms.h.value = smoke.m.material.uniforms.h.value = H * d; if (TER && TER.clima) TER.clima.material.uniforms.h.value = H * d; const o = Math.min(devicePixelRatio || 1, 2); ov.width = W * o; ov.height = H * o; X.setTransform(o, 0, 0, o, 0, 0); cam.aspect = W / H; cam.updateProjectionMatrix(); }
addEventListener('resize', () => { resize(); REDES = 1; });
const la = (a, b, t) => { let d = (b - a) % 6.28319; if (d > Math.PI) d -= 6.28319; if (d < -Math.PI) d += 6.28319; return a + d * t; };
let ghost = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, .4, 20), new THREE.MeshBasicMaterial({ transparent: true, opacity: .5 })), gt = null; scene.add(ghost);
let fogAt = 0, dem = 0; const ANO = { esc: 1, y: 0 };
// Altura do chão num ponto do corpo da unidade. Degrau brusco (beira da ponte, barranco) não conta: vale a altura do centro.
const solo = (x, z, e) => { const h = TER.alt(x, z); return Math.abs(h - e.solo0) > Math.hypot(x - e.x, z - e.z) * 1.1 + .12 ? e.solo0 : h; };
// Assenta a unidade no relevo: altura e inclinação tiradas de quatro pontos sob ela. Gente fica de pé (os pés é que se ajustam); máquina e bicho acompanham a encosta.
function assenta(e, dt) {
  if (e.D.air) { e.alt = 0; return; } const c = e.alt = e.solo0 = TER.alt(e.x, e.z); if (e.D.b) return;
  const s = Math.sin(e.yaw), k = Math.cos(e.yaw), a = Math.max(.45, e.D.r * .9), b = Math.max(.4, e.D.r * .7), f = solo(e.x - s * a, e.z - k * a, e), t = solo(e.x + s * a, e.z + k * a, e), d = solo(e.x + k * b, e.z - s * b, e), q = solo(e.x - k * b, e.z + s * b, e), u = (f - t) / (2 * a), v = (d - q) / (2 * b), gx = -s * u + k * v, gz = -k * u - s * v, m = e.gx === undefined ? 1 : Math.min(1, dt * 10);
  e.gx = (e.gx || 0) + (gx - (e.gx || 0)) * m; e.gz = (e.gz || 0) + (gz - (e.gz || 0)) * m; if (!INF(e.t)) e.alt = (c + f + t + d + q) / 5; inclina(e, INF(e.t) ? e.k === 1 || e.k === 2 ? paira(e) ? 0 : .6 : 0 : e.t === 'bruto' ? .4 : 1);
}
// Só rotação em x e z: é o que o caído e o jogo salvo guardam
function inclina(e, p) { const x = -e.gx * p, z = -e.gz * p, l = Math.hypot(x, 1, z); e.m.rotation.order = 'YXZ'; e.m.rotation.set(Math.atan2(z, 1), 0, -Math.asin(x / l)); }
ANO.solo = solo;
function frame(dt, now) {
  net.update(dt); dem += dt; RAS.tempo(dt); pertos = 0;
  for (const e of E.values()) { // interpolação entre estados recebidos
    const t = clamp((now - e.at) / (net.iv * 1150), 0, 1), [a, b, c, d, g] = e.f, T = e.to; e.x = a + (T[0] - a) * t; e.y = b + (T[1] - b) * t; e.z = c + (T[2] - c) * t; e.yaw = la(d, T[3], t); e.aim = la(g, T[4], t);
    const isMe = fp && fp.id === e.id; if (isMe) { e.x = fp.x; e.y = fp.y; e.z = fp.z; e.yaw = fp.yaw; e.aim = fp.aim; }
    e.m.visible = !(isMe && !tpv); const bob = e.D.air ? Math.sin(now / 500 + e.id) * .15 : 0;
    assenta(e, dt); e.m.position.set(e.x, e.y + bob + e.alt, e.z); e.hull.rotation.y = e.yaw;
    if (e.mov && e.alt < aguaY(e.x, e.z) - .1 && rioPerto(e.x, e.z)[0] < RIO_CHEIO + 3 && !calm && Math.random() < .3) smoke.emit({ x: e.x + RN(e.D.r), y: aguaY(e.x, e.z) + .05, z: e.z + RN(e.D.r), vx: RN(1.6), vy: 1 + Math.random() * 1.4, vz: RN(1.6), l: .5, a: .25, b: e.D.r + .5, c: [.72, .78, .78], o: .45, g: 5 }); /* respingo */
    if (e.D.air) { e.hull.rotation.x = (e.pitch || 0) * .8; e.hull.rotation.order = 'YXZ'; } e.kick = Math.max(0, (e.kick || 0) - dt * 4); if (e.tur) { e.tur.rotation.y = e.aim; const b = e.kick * e.kick * .5; e.tur.position.set(Math.sin(e.aim) * b, 0, Math.cos(e.aim) * b); }
    if (INF(e.t)) { // corrida com joelho; parado, respira com os pés plantados
      e.hull.scale.setScalar(mode === 'rts' && !trans ? 1.2 : 1); /* de cima, a tropa a pé aparece um pouco maior para ser lida entre os veículos */ const me = isMe && e.t === 'soldado' ? fp.arma : isMe ? 0 : -1; detalhe(e, Math.hypot(e.x - cam.position.x, e.m.position.y - cam.position.y, e.z - cam.position.z), me);
    }
    if (e.rig) { ANO.esc = e.hull.scale.x; ANO.y = e.y; FVM.rig.anima(e, dt, now, ANO); if (e.tur) e.tur.position.y = e.rig.bob; }
    if (e.D.melee && e.kick) { const l = Math.sin(e.kick * Math.PI) * e.D.r * .7; e.m.position.x -= Math.sin(e.yaw) * l; e.m.position.z -= Math.cos(e.yaw) * l; }
    if (INF(e.t) && paira(e)) e.m.position.y += .12 + Math.sin(now / 420 + e.id) * .07; if (e.t === 'tanque' && (e.k & 1)) e.hull.position.y = Math.sin(now / 600 + e.id) * .07; if (e.D.air || e.t === 'moto') { const r = la(e.oy === undefined ? e.yaw : e.oy, e.yaw, 1) - (e.oy === undefined ? e.yaw : e.oy); e.oy = e.yaw; e.bk = (e.bk || 0) * .9 + clamp(r / Math.max(dt, .01) * .25, -.7, .7) * .1; e.hull.rotation.z = e.t === 'moto' ? clamp(e.bk, -.45, .45) : e.bk; } // caça e moto inclinam na curva
    if (e.k < 2 && (e.t === 'tanque' || e.t === 'moto') && e.alt > -.06) { const d = Math.hypot(e.x - (e.rx ?? 1e9), e.z - (e.rz ?? 1e9)), tq = e.t === 'tanque', pas = tq ? 1.15 : .9; if (d > pas) { if (d < 6) { const s = Math.sin(e.yaw), c = Math.cos(e.yaw); for (const q of tq ? [-1.3, 1.3] : [0]) RAS.poe(e.x + c * q, e.alt, e.z - s * q, e.yaw, tq ? .72 : .26, pas * 1.08, e.k ? 2 : tq ? 0 : 1); } e.rx = e.x; e.rz = e.z; } }
    if (e.wheels) { const dx = e.x - (e.lx ?? e.x), dz = e.z - (e.lz ?? e.z), s = -Math.sin(e.yaw) * dx - Math.cos(e.yaw) * dz >= 0 ? 1 : -1, d = Math.hypot(dx, dz); for (const w of e.wheels) w.rotation.x -= s * d / w.r; e.lx = e.x; e.lz = e.z; }
    if (e.cr) { e.cr.visible = !!e.st; e.cr.geometry = e.st === 2 ? gasCan : crystal; e.cr.position.set(Math.sin(e.yaw) * .55, 1.95, Math.cos(e.yaw) * .55); } if (e.D.b) e.m.position.y = e.alt - (1 - e.st) * e.D.r * 1.5; if (e.spin) e.spin.rotation.y += dt * (e.k ? .25 : .8); if (e.pod < 0 || e.aura) aura(e, now);
  }
  quadroT = now; if (mode === 'menu') PALCO.passo(dt, now);
  if ((amb += dt) > .07) { // ambiente: poeira, propulsores, dano, obras e gás
    amb = 0; for (const e of E.values()) { if (Math.abs(e.x - cam.position.x) > 90 || Math.abs(e.z - cam.position.z) > 110) continue; const s = Math.sin(e.yaw), c = Math.cos(e.yaw), me = fp && fp.id === e.id && !tpv;
      if (e.t === 'caca' && !me) for (const q of [-.62, .62]) fire.emit({ x: e.x + s * 2.3 + c * q, y: e.y, z: e.z + c * 2.3 - s * q, vx: s * 4, vz: c * 4, l: .25, a: .55, b: .15, c: PAL[e.k][0], d: PAL[e.k][1], o: .7 });
      else if (e.mov && e.k < 3 && (e.t === 'tanque' || e.t === 'coletor' || e.t === 'moto') && !me) puff(e.x + s * (e.t === 'moto' ? 1 : 2), .3 + e.alt, e.z + c * (e.t === 'moto' ? 1 : 2), e.t === 'tanque' ? 1.1 : e.t === 'moto' ? .5 : .6, DUST, 1.3, .4);
      if (e.k && !e.D.b && Math.random() < [0, .3, .2, .1][e.k] && !me) fire.emit({ x: e.x + RN(1), y: e.y + 1.2, z: e.z + RN(1), vx: e.k === 2 ? RN(.8) : 0, vy: e.k === 2 ? .35 : 1.2, l: e.k === 2 ? 1.8 : .9, a: e.k === 2 ? .08 : .12, b: .04, c: PAL[e.k][0], d: PAL[e.k][1] });
      if (e.k === 2 && e.D.b && e.st >= 1 && Math.random() < .35) fire.emit({ x: e.x + RN(e.D.r * 1.8), y: 1 + Math.random() * e.D.r, z: e.z + RN(e.D.r * 1.8), vx: RN(.6), vy: .4, vz: RN(.6), l: 2.6, a: .13, b: .05, c: LIMA[0], d: LIMA[1] });
      if (e.pod < 0 && !me && !calm) { const P = PODER[e.k][e.t], o = { x: e.x + RN(e.D.r * 1.4), y: e.y + (e.alt || 0) + .3 + Math.random() * 1.2, z: e.z + RN(e.D.r * 1.4), c: PAL[e.k][0], d: PAL[e.k][1] }; if (P.v > 1 && e.mov) fire.emit({ ...o, x: o.x + s * e.D.r, z: o.z + c * e.D.r, vx: s * 3, vz: c * 3, l: .4, a: .28, b: .05 }); if (P.f || P.c) fire.emit({ ...o, y: o.y + .7, vy: 1.6, l: .5, a: .2, b: .04 }); if (P.cura || P.r) fire.emit({ ...o, vy: 1.1, l: .8, a: .14, b: .04 }); }
      if (e.D.b && e.st < 1) sparks(e.x + RN(e.D.r * 1.6), 1 + Math.random() * 2, e.z + RN(e.D.r * 1.6), 3, 5, HOT); else if (!INF(e.t) && e.hp < e.D.hp * .5 && Math.random() < .6 && !me) { puff(e.x + RN(e.D.r), e.y + 1.5 + (e.D.b ? e.D.r * .5 : 0), e.z + RN(e.D.r), e.D.b ? 1.8 : .8, SMK, 2, .7); if (e.D.b) fire.emit({ x: e.x + RN(e.D.r), y: 2 + Math.random() * 2, z: e.z + RN(e.D.r), vy: 2, l: .6, a: 1.3, b: .4, c: HOT[0], d: HOT[1] }); }
      if (e.t === 'fabrica' && e.k < 2 && e.st >= 1 && Math.random() < .35) puff(e.x - 2.3, 6.3, e.z + 2.6, 1, e.k ? SMK : [.22, .2, .19], 2.6, .35); }
    NODES.forEach((n, i) => { if (n[3] && nodeMeshes[i].visible && Math.random() < .4) puff(n[0], .9, n[1], 1, [.10, .30, .09], 2.4, .4); });
    if (fp && Math.random() < .8) smoke.emit({ x: cam.position.x + RN(40), y: Math.random() * 6, z: cam.position.z + RN(40), vx: 2.5, vy: .1, vz: .8, l: 3, a: .05, b: .05, c: [.8, .55, .35], o: .6 });
  }
  if (mode === 'rts') {
    const v = C.h * 1.15 * dt; let a = 0, b = 0; if (seg('esq') || keys.ArrowLeft) a--; if (seg('dir') || keys.ArrowRight) a++; if (seg('frente') || keys.ArrowUp) b--; if (seg('tras') || keys.ArrowDown) b++;
    if (OPT.borda && mouse.in && !drag && document.hasFocus()) { if (mouse.x < 6) a--; if (mouse.x > W - 7) a++; if (mouse.y < 4) b--; if (mouse.y > H - 5) b++; } C.x = clamp(C.x + a * v, 2 - HALF, HALF - 2); C.z = clamp(C.z + b * v, 4 - HALF, HALF);
  }
  let pos, q = new THREE.Quaternion(), fov = 50;
  if (fp) {
    const inp = { f: (seg('frente') || keys.ArrowUp ? 1 : 0) - (seg('tras') || keys.ArrowDown ? 1 : 0), s: (seg('dir') || keys.ArrowRight ? 1 : 0) - (seg('esq') || keys.ArrowLeft ? 1 : 0), up: (seg('subir') ? 1 : 0) - (seg('descer') ? 1 : 0), run: seg('correr'), yaw: yaw + recY, pitch: pitch + recP, fire: firing, mira: zoom > .6 };
    if (!document.pointerLockElement) { if (mouse.x < 30) yaw += 1.6 * dt; if (mouse.x > W - 30) yaw -= 1.6 * dt; } // sem captura do mouse, a borda gira a visão
    { const e = E.get(fp.id); fp.vk = e && e.pod < 0 ? PODER[e.k][e.t].v || 1 : 1; } driveStep(fp, inp, dt, solids, MAPA); const e = E.get(fp.id);
    if (e && now - fp.born > 250) { const dx = e.to[0] - fp.x, dy = INF(fp.t) && Math.abs(e.to[1] - fp.y) < 3 ? 0 : e.to[1] - fp.y, dz = e.to[2] - fp.z, d = Math.hypot(dx, dy, dz), k = d > 6 ? 1 : Math.min(1, 2.5 * dt); fp.x += dx * k; fp.y += dy * k; fp.z += dz * k; if (d > 6) fp.yaw = e.to[3]; if (fp.t === 'tanque' || fp.t === 'moto') fp.yaw = la(fp.yaw, e.to[3], k); }
    if (now - lastDrive > 45) { lastDrive = now; net.send({ k: 'drive', ...inp, w: want, rec: reload }); reload = 0; }
    recP *= Math.exp(-7 * dt); recY *= Math.exp(-7 * dt); bloomC *= Math.exp(-6 * dt); crit = Math.max(0, crit - dt); const canAim = fp.D.armas && aiming && !fp.rl && !inp.run; zoom += ((canAim || (aiming && fp.t === 'tanque') ? 1 : 0) - zoom) * Math.min(1, dt * 13); fp.sw = Math.max(0, (fp.sw || 0) - dt * 4.5);
    const mv = inp.f || inp.s, wb = mv && !calm ? Math.sin(now / (inp.run ? 75 : 105)) : 0; q.setFromEuler(EU.set(pitch + recP, yaw + recY, fp.D.air ? -inp.s * .06 : fp.t === 'moto' ? clamp(la(0, yaw - fp.yaw, 1), -1, 1) * .14 * Math.min(1, Math.abs(fp.v || 0) / 10) : 0, 'YXZ')); /* a moto inclina a visão na curva */ fp.ah = fp.ah === undefined ? TER.alt(fp.x, fp.z) : fp.ah + (TER.alt(fp.x, fp.z) - fp.ah) * Math.min(1, dt * 10); pos = V(fp.x, fp.y + fp.ah + fp.D.eye + (INF(fp.t) ? wb * .05 : 0), fp.z); fov = 74 - zoom * (fp.arma === 2 ? 54 : 24) + (fp.t === 'moto' ? Math.min(9, Math.abs(fp.v || 0) * .45) : 0); // velocidade abre o campo de visão
    // Terceira pessoa: atrás do ombro do soldado; ao mirar volta à primeira pessoa; a câmera não atravessa rochas e prédios
    tpk += ((third && !(fp.D.armas && zoom > .5) ? 1 : 0) - tpk) * (calm ? 1 : Math.min(1, dt * 12)); tpv = tpk > .35;
    if (tpk > .01) { const sol = INF(fp.t), mo = fp.t === 'moto', d = V(sol ? .55 : 0, sol ? .75 : mo ? 1.3 : 2.2, sol ? 3.6 : mo ? 5.5 : 9).applyQuaternion(q), L = d.length(); d.divideScalar(L); pos.addScaledVector(d, camRoom(pos, d, L) * tpk); pos.y = Math.max(.6 + (fp.ah || 0), pos.y); }
    nvK += ((nvOn && fp.arma === 2 && zoom > .85 ? 1 : 0) - nvK) * Math.min(1, dt * 14);
    if (firing && fp.D.armas && S && S.w && !S.w[1] && !S.w[2] && !S.w[3] && now - dryT > 380) { dryT = now; click(0, 2700); tip('Sem munição. Pegue uma caixa amarela ou volte à base.', 2.5); }
    if (shake > 0 && !calm) pos.add(V((Math.random() - .5) * shake * .3, (Math.random() - .5) * shake * .3, 0));
    if (INF(fp.t)) { // mira, balanço, coice e recarga da arma
      const R0 = ARMAS[fp.arma].rec, k = fp.rl ? clamp(1 - fp.rt / R0, 0, 1) : 0, rl = fp.rl ? Math.sin(Math.min(1, k * 3) * Math.PI / 2) * Math.min(1, (1 - k) * 5) : 0, run = inp.run && mv ? 1 : 0; fp.run = (fp.run || 0) + (run - (fp.run || 0)) * Math.min(1, dt * 8); const z = zoom, sw = fp.sw;
      view.position.set(-.11 * z + wb * .006 * (1 - z * .8), (DY - SIGHT[fp.arma]) * z + Math.abs(wb) * .007 * (1 - z * .8) - rl * (partes ? .015 : .07) - sw * .18 - fp.run * .05 + Math.sin(now / 900) * .0015, kick * .045 - z * (partes ? .13 : .03) + fp.run * .02); animaArma(k, dt, now); view.rotation.set(kick * .05 * (1 - z * .6) - rl * (partes ? -.1 : .28) - sw * .6 - fp.run * .18, fp.run * .5 + rl * .18, rl * (partes ? -.32 : .5) + wb * .006);
      if (mv && Math.floor(now / (inp.run ? 280 : 380)) !== fp.st) { fp.st = Math.floor(now / (inp.run ? 280 : 380)); if (fp.y < .1) passo(fp, minha(), inp.run ? 1.5 : 1.1); }
    } else { clarao.visible = false; view.rotation.set(0, 0, 0); view.position.set(wb * .012, 0, kick * (fp.t === 'tanque' ? .5 : .12)); if (mv && (fp.t === 'cria' || fp.t === 'bruto')) { const p = Math.floor(now / (fp.t === 'cria' ? 170 : 620)); if (p !== fp.st) { fp.st = p; passo(fp, minha(), fp.t === 'cria' ? .8 : 2.6); if (fp.t === 'bruto' && !calm) shake = Math.max(shake, .16); } } } kick = Math.max(0, kick - dt * 6); shake = Math.max(0, shake - dt * 2); view.visible = !tpv && !(fp.arma === 2 && zoom > .85) && !(trans && trans.t < trans.d * .8);
  lamp.intensity = night && lampOn ? 7 : 0;
  } else if (mode === 'menu') { const [p, m] = PALCO.camera(dt); pos = p; fov = 40; q.setFromRotationMatrix(M4.lookAt(pos, m, V(0, 1, 0))); }
  else { pos = V(C.x, C.h, C.z + C.h * .62); q.setFromRotationMatrix(M4.lookAt(pos, V(C.x, 0, C.z), V(0, 1, 0))); if (shake > 0) { if (!calm) pos.add(V(RN(shake), RN(shake), 0)); shake = Math.max(0, shake - dt * 1.6); } }
  if (!fp) { lamp.intensity = 0; tpk = nvK = 0; tpv = false; } motor(dt);
  for (const c of CR.values()) { c.rotation.y += dt * .8; c.position.y = .42 + TER.alt(c.position.x, c.position.z) + Math.sin(now / 420 + c.n) * .07; }
  if (trans) { trans.t += dt; const k = clamp(trans.t / trans.d, 0, 1), s = k * k * (3 - 2 * k); cam.position.lerpVectors(trans.p, pos, s); cam.quaternion.copy(trans.q).slerp(q, s); cam.fov += (fov - cam.fov) * s; if (k >= 1) trans = null; } else { cam.position.copy(pos); cam.quaternion.copy(q); cam.fov = fov; }
  cam.updateProjectionMatrix(); cam.updateMatrixWorld(); posVoz(); posVoz(0, vozE); cenario(dt, now); marcha(dt); scene.fog.near = fp ? 30 : 90; scene.fog.far = fp ? 330 : 420; sky.position.copy(cam.position);
  const sx = fp ? fp.x : mode === 'menu' ? PALCO.p[0] : C.x, sz = fp ? fp.z : mode === 'menu' ? PALCO.p[1] : C.z, sr = fp ? 45 : mode === 'menu' ? 26 : Math.min(85, C.h * 1.25 + 8), sh = sun.shadow.camera;
  sun.position.copy(FVM.SUN).multiplyScalar(130).add(V(sx, 0, sz)); sun.target.position.set(sx, 0, sz); if (sh.right !== sr) { sh.left = sh.bottom = -sr; sh.right = sh.top = sr; sh.near = 5; sh.far = 290; sh.updateProjectionMatrix(); }
  fx = fx.filter(f => { f.t += dt; if (f.t >= f.life) { scene.remove(f.m); if (f.line) { const p = f.end; sparks(p.x, p.y, p.z, f.big ? 0 : 5, 7, f.pal); if (f.big) boom(p.x, p.y, p.z, .75, f.pal); else { fire.emit({ x: p.x, y: p.y, z: p.z, l: .12, a: .4, b: 1, c: f.pal[0], d: f.pal[1] }); if (p.y < .2) puff(p.x, .2, p.z, .5, DUST, .7, .5); } } return false; }
    if (f.some) f.m.material.opacity = f.some * (1 - f.t / f.life); if (f.cap) { f.vel.y -= 9 * dt; f.m.rotation.x += f.spin * dt; f.m.rotation.y += f.spin * .7 * dt; }
    if (f.deb) { const p = f.m.position; f.vel.y -= f.g * dt; if (p.y < .12 && f.vel.y < 0) { p.y = .12; f.vel.set(f.vel.x * .35, -f.vel.y * .25, f.vel.z * .35); f.spin *= .4; } f.m.rotation.x += f.spin * dt; f.m.rotation.z += f.spin * .6 * dt; if (p.y > .4 && Math.random() < .3) { if (f.k) fire.emit({ x: p.x, y: p.y, z: p.z, l: .5, a: .25, b: .05, c: PAL[f.k][0], d: PAL[f.k][1] }); else puff(p.x, p.y, p.z, .3, SMK, 1, .45); } if (f.t > f.life - 2.5) p.y -= dt * .25; }
    if (f.vel) f.m.position.addScaledVector(f.vel, dt); if (f.grow) f.m.scale.setScalar(Math.max(.01, f.s + f.grow * f.t)); return true; });
  corpos(dt, now); chao(dt); bombas(dt, now); fire.step(dt); smoke.step(dt); bolas.step(dt); riscos.step(dt); luzes(dt); for (const l of flashes) l.intensity *= Math.exp(-l.q * dt);
  // anéis de seleção e fantasma de construção
  let i = 0; if (mode === 'rts') for (const id of sel) { const e = E.get(id); if (!e) continue; const r = rings[i] || (rings[i] = scene.add(new THREE.Mesh(ringG, fm('#fff1da', 1.5))) && scene.children[scene.children.length - 1]); r.visible = true; r.material = fm(e.team === team ? '#7dfff6' : '#ff5a3c', 1.6); r.rotation.order = 'YXZ'; r.rotation.set(-Math.PI / 2, 0, 0); if (e.gx !== undefined) r.quaternion.premultiply(q.setFromUnitVectors(V(0, 1, 0), V(-e.gx, 1, -e.gz).normalize())); r.position.set(e.x, .16 + Math.max(e.alt || 0, rioPerto(e.x, e.z)[0] < RIO_CHEIO + 3 ? aguaY(e.x, e.z) : -9), e.z); r.scale.setScalar(e.D.r * 1.35 + .35); i++; } for (; i < rings.length; i++) rings[i].visible = false;
  const alvoB = amove === 'bomba' && mode === 'rts'; ghost.visible = (!!place || alvoB) && mode === 'rts'; if (alvoB) { const p = ground(mouse.x, mouse.y); ghost.position.set(p.x, .3, p.z); ghost.scale.set(BOMBA.raio, 1, BOMBA.raio); ghost.material.color.set(vejo(p.x, p.z) ? '#ff5a3c' : '#6a6a6a'); gl.style.cursor = 'crosshair'; } else if (ghost.visible) { const p = ground(mouse.x, mouse.y); ghost.position.set(p.x, .3, p.z); ghost.scale.set(DEF[place].r, 1, DEF[place].r); ghost.material.color.set(okPlace(place, p.x, p.z) ? '#8ff0c8' : '#ff5a3c'); gl.style.cursor = 'none'; } else gl.style.cursor = amove ? 'crosshair' : '';
  rio(dt);
  if (!calm) for (const [x, z, r] of POCAS) { if (Math.hypot(x - cam.position.x, z - cam.position.z) > 170) continue; if (Math.random() < .5) { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * r; fire.emit({ x: x + Math.cos(a) * d, y: -.1, z: z + Math.sin(a) * d, vx: RN(1), vy: 1.5 + Math.random() * 3, vz: RN(1), l: .6 + Math.random() * .9, a: .14, b: .03, c: [6, 2.2, .3], d: [2.5, .4, .05], g: 1.5, f: .5 }); } if (Math.random() < .07) puff(x + RN(r), .3, z + RN(r), 1.4, [.07, .05, .045], 3.5, .35); }
  if (mode !== 'menu' && S && now - fogAt > 160) { fogAt = now; drawFog(); drawMap(); } fogM.visible = mode === 'rts';
  if (keyT > 0 && (keyT -= dt) <= 0) $('fpk').hidden = true;
  if (radioT > 0 && (radioT -= dt) <= 0) $('radio').hidden = true;
  if (tipT > 0 && (tipT -= dt) <= 0) $('tip').hidden = true;
  hud(now, dt); hurtV = Math.max(0, hurtV - dt * 2.2); FVM.U.uT.value = now / 1000 % 1000; grade.uniforms.uT.value = now % 1000 / 1000; grade.uniforms.hurt.value = fp ? hurtV * .6 : 0; grade.uniforms.nv.value = nvK; passaAO(); comp.render();
}
// Sol visto pela fumaça, raios de sol na tela e, à noite, a luz das bases
const SOL = V(), postes = [0, 1].map(() => { const l = new THREE.PointLight('#fff', 0, 30, 1.6); scene.add(l); return l; }); let posteT = 0;
function luzes(dt) {
  const u = bolas.m.material.uniforms, T = TER.tema; u.sol.value.copy(FVM.SUN).transformDirection(cam.matrixWorldInverse); u.cs.value.set(sun.color.r, sun.color.g, sun.color.b).multiplyScalar(sun.intensity * 1.15); u.ca.value.set(hemi.color.r, hemi.color.g, hemi.color.b).multiplyScalar(night ? .22 : .9);
  SOL.copy(FVM.SUN).multiplyScalar(500).add(cam.position); const z = -(cam.matrixWorldInverse.elements[2] * SOL.x + cam.matrixWorldInverse.elements[6] * SOL.y + cam.matrixWorldInverse.elements[10] * SOL.z + cam.matrixWorldInverse.elements[14]); SOL.project(cam); const fora = Math.max(Math.abs(SOL.x), Math.abs(SOL.y)), k = z > 0 ? clamp(1.7 - fora, 0, 1) : 0; raios.enabled = quality > 0 && k > .02 && !nvK; if (raios.enabled) { const r = raios.uniforms; r.sol.value.set(SOL.x * .5 + .5, SOL.y * .5 + .5, cam.aspect); r.forca.value = k * (night ? .35 : .8); r.cor.value.set(sun.color.r, sun.color.g, sun.color.b); }
  if ((posteT -= dt) > 0) return; posteT = .4; const x = fp ? fp.x : C.x, y = fp ? fp.z : C.z, L = night ? [...E.values()].filter(e => e.D.b && e.st >= 1 && e.t !== 'alvo').map(e => [Math.hypot(e.x - x, e.z - y), e]).sort((a, b) => a[0] - b[0]) : []; postes.forEach((l, i) => { const q = L[i]; if (!q || q[0] > 70) { l.intensity = 0; return; } const e = q[1]; l.position.set(e.x, e.D.r * 1.3 + 2.5, e.z); l.color.copy(lin(CLUZ[e.k])); l.intensity = 2.2; l.distance = 12 + e.D.r * 4; });
}
// Rio: nível suavizado para o shader, aviso de cheia com sirene
function rio(dt) {
  const calmo = !S || (!!S.m && !S.m.ch) || !MAPA.rio, alvo = calmo ? 0 : rioNivel(S.t, false); lvS += (alvo - lvS) * Math.min(1, dt * 2.5); TER.nivel(lvS, dt);
  const p = S ? S.t % RIO_CICLO : 0, fase = calmo ? 0 : p < 150 ? 0 : p < 165 ? 1 : p < 196 ? 2 : 0;
  if (fase !== faseRio) { if (mode !== 'menu') { if (fase === 1) { tip(MAPA.rioLava ? 'Alarme de erupção: a lava vai cobrir a margem e as pontes. Você tem 10 segundos para terminar de cruzar.' : 'Alarme de cheia: a água vai cobrir a várzea e as pontes. Você tem 10 segundos para terminar de cruzar.', 6); sirene(); } else if (fase === 2) tip(MAPA.rioLava ? 'Erupção! A lava destrói quem estiver na margem ou na ponte.' : 'Cheia! A água leva quem estiver na várzea ou na ponte.', 4); else if (faseRio === 2) tip(MAPA.rioLava ? 'A lava baixou. As pontes estão livres.' : 'O rio baixou. Dá para atravessar de novo.', 3); } faseRio = fase; }
}
function sirene() { if (!AC || muted) return; const t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain(); o.type = 'triangle'; for (let i = 0; i < 3; i++) { o.frequency.setValueAtTime(480, t + i * 1.1); o.frequency.linearRampToValueAtTime(820, t + i * 1.1 + .55); o.frequency.linearRampToValueAtTime(480, t + i * 1.1 + 1.1); } g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.05, t + .25); g.gain.setValueAtTime(.05, t + 3); g.gain.linearRampToValueAtTime(0, t + 3.3); o.connect(g).connect(SAI); o.start(t); o.stop(t + 3.4); }
function drawFog() {
  fogX.globalCompositeOperation = 'source-over'; fogX.clearRect(0, 0, FOGN, FOGN); fogX.fillStyle = 'rgba(1,3,4,.66)'; fogX.fillRect(0, 0, FOGN, FOGN); fogX.globalCompositeOperation = 'destination-out'; const fk = FOGN / (2 * HALF);
  for (const e of E.values()) if (e.team === team) { const x = (e.x + HALF) * fk, y = (e.z + HALF) * fk, r = e.D.vis * fk, g = fogX.createRadialGradient(x, y, r * .82, x, y, r); g.addColorStop(0, '#000'); g.addColorStop(1, '#0000'); fogX.fillStyle = g; fogX.fillRect(x - r, y - r, r * 2, r * 2); } fogT.needsUpdate = true;
}
function drawMap() {
  const k = 184 / (2 * HALF), p = v => (v + HALF) * k, c = (x, z, r, f) => { mx.fillStyle = f; mx.beginPath(); mx.arc(p(x), p(z), r, 0, 7); mx.fill(); }; mx.fillStyle = TER.tema.mini[0]; mx.fillRect(0, 0, 184, 184);
  mx.lineCap = mx.lineJoin = 'round'; mx.strokeStyle = MAPA.rioLava ? '#ff6a20' : lvS > .5 ? '#5f9296' : '#2f6468'; mx.lineWidth = Math.max(3, 2 * rioLargura(lvS) * k); mx.beginPath(); RIO.forEach(([x, z], i) => mx[i ? 'lineTo' : 'moveTo'](p(x), p(z))); mx.stroke();
  for (const l of LAGOS) c(l[0], l[1], l[2] * k, MAPA.id === 'geleira' ? '#6fa3c0' : '#2f6468'); for (const l of POCAS) c(l[0], l[1], l[2] * k, '#ff6a20');
  mx.strokeStyle = '#e0d2b0'; mx.lineWidth = 3.5; if (lvS < RIO_COBRE) for (const b of PONTES) { mx.beginPath(); mx.moveTo(p(b.x - b.tz * b.L), p(b.z + b.tx * b.L)); mx.lineTo(p(b.x + b.tz * b.L), p(b.z - b.tx * b.L)); mx.stroke(); }
  for (const r of ROCKS) c(r[0], r[1], r[2] * k, TER.tema.mini[1]); NODES.forEach((n, i) => S.n[i] > 0 && c(n[0], n[1], 2.2, n[3] ? '#7dff7a' : '#9fefff')); mx.drawImage(fogC, 0, 0, 184, 184);
  for (const c of CR.values()) { mx.fillStyle = c.k ? '#ffd77a' : '#8dff8a'; mx.fillRect(p(c.position.x) - 2, p(c.position.z) - 2, 4, 4); }
  for (const e of E.values()) { mx.fillStyle = COR[e.k]; if (e.D.b) { const s = e.D.r * k * 1.6; mx.fillRect(p(e.x) - s / 2, p(e.z) - s / 2, s, s); } else c(e.x, e.z, e.t === 'soldado' || e.t === 'coletor' ? 2 : 3, mx.fillStyle); }
  for (const b of BOM) { mx.strokeStyle = '#ff3a1c'; mx.lineWidth = 2.5; mx.beginPath(); mx.arc(p(b.x), p(b.z), BOMBA.raio * k, 0, 7); mx.stroke(); }
  mx.strokeStyle = '#fff1da'; mx.lineWidth = 1.5; mx.beginPath(); if (fp) { mx.moveTo(p(fp.x), p(fp.z)); for (const a of [-.6, .6]) { mx.lineTo(p(fp.x - Math.sin(yaw + a) * 22), p(fp.z - Math.cos(yaw + a) * 22)); } mx.closePath(); } else [[0, 0], [W, 0], [W, H], [0, H]].forEach(([x, y], i) => { const g = ground(x, y); mx[i ? 'lineTo' : 'moveTo'](p(g.x), p(g.z)); }), mx.closePath(); mx.stroke();
}
function hud(now, dt) {
  X.clearRect(0, 0, W, H); if (mode === 'menu') return; if (mode === 'rts') rotas(); if (CLR > 0) { X.fillStyle = `rgba(255,240,214,${Math.min(1, CLR)})`; X.fillRect(0, 0, W, H); }
  for (const e of E.values()) {
    if (fp && e.id === fp.id) continue; const s = sel.has(e.id) && !fp, hurt = (e.hp < e.D.hp || e.esc < (e.D.esc || 0)) && (now - (e.hitAt || 0) < 4000 || e.D.b); if (!s && !hurt) continue; if (fp && Math.hypot(e.x - fp.x, e.z - fp.z) > 70) continue;
    const [x, y, z] = proj(e.x, e.y + (e.alt || 0) + (e.D.b ? e.D.r * 1.5 : { soldado: 2.4, medico: 2.4, atirador: 2.6, incendiario: 2.4, guardiao: 2.4, granadeiro: 2.5, cria: 1.7, bruto: 4.8, moto: 2.3 }[e.t] || 3), e.z); if (z > 1 || x < -50 || x > W + 50) continue; const w = e.D.b ? 60 : e.t === 'tanque' ? 36 : 26; X.fillStyle = '#061417'; X.fillRect(x - w / 2 - 1, y - 1, w + 2, 6); X.fillStyle = e.team === team ? '#3fd6ce' : '#ff5a3c'; X.fillRect(x - w / 2, y, w * clamp(e.hp / e.D.hp, 0, 1), 4); if (e.D.esc) { X.fillStyle = '#061417'; X.fillRect(x - w / 2 - 1, y - 5, w + 2, 4); X.fillStyle = '#ffc4f0'; X.fillRect(x - w / 2, y - 4, w * clamp(e.esc / e.D.esc, 0, 1), 2.5); }
  }
  if (M && M.nomes) for (const [id, quem] of M.nomes) { // personagens com nome
    const e = E.get(id); if (!e || !e.m.visible || (fp && (fp.id === id || Math.hypot(e.x - fp.x, e.z - fp.z) > 60))) continue; const [x, y, z] = proj(e.x, e.y + (e.alt || 0) + ({ bruto: 5.2, caca: 1.8 }[e.t] || 2.9), e.z); if (z > 1) continue;
    X.font = '600 16px "Saira Condensed",sans-serif'; X.textAlign = 'center'; X.lineWidth = 3.5; X.strokeStyle = '#061417cc'; X.strokeText(ELENCO[quem].nome, x, y - 6); X.fillStyle = e.team === team ? '#d9fffb' : '#ffb09a'; X.fillText(ELENCO[quem].nome, x, y - 6);
  }
  if (drag && !drag.pan) { X.strokeStyle = '#fff1da'; X.lineWidth = 1.5; X.fillStyle = 'rgba(255,241,218,.14)'; const a = [drag.x, drag.y, mouse.x - drag.x, mouse.y - drag.y]; X.fillRect(...a); X.strokeRect(...a); }
  if (fp) {
    const x = W / 2, y = H / 2, sol = !!fp.D.armas, esc = sol && fp.arma === 2 && zoom > .85; hitT = Math.max(0, hitT - dt);
    if (esc) { const q = Math.min(W, H) * .42; X.fillStyle = '#020405'; X.beginPath(); X.rect(0, 0, W, H); X.arc(x, y, q, 0, 6.3, true); X.fill(); X.strokeStyle = '#0a0d0e'; X.lineWidth = 2; X.beginPath(); X.moveTo(x - q, y); X.lineTo(x - 14, y); X.moveTo(x + 14, y); X.lineTo(x + q, y); X.moveTo(x, y - q); X.lineTo(x, y - 14); X.moveTo(x, y + 14); X.lineTo(x, y + q); X.stroke(); X.fillStyle = '#ff4a2c'; X.beginPath(); X.arc(x, y, 1.8, 0, 7); X.fill(); X.font = '600 15px "Saira Condensed",sans-serif'; X.textAlign = 'center'; X.fillStyle = nvOn ? '#8dff8a' : '#a9c3c3'; X.fillText(tn('noturna') + '  visão noturna: ' + (nvOn ? 'ligada' : 'desligada'), x, y + q - 18); }
    const g = sol ? 5 + ARMAS[fp.arma].esp * H * .55 * (1 - zoom * .9) + bloomC * 9 : fp.t === 'tanque' ? 16 : 8, al = sol ? clamp(1 - zoom * 1.6, 0, 1) : .9; const ln = (w, c) => { X.lineWidth = w; X.strokeStyle = c; X.beginPath(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { X.moveTo(x + a * g, y + b * g); X.lineTo(x + a * (g + 7), y + b * (g + 7)); } X.stroke(); };
    X.globalAlpha = al; if (al > 0) { ln(3.5, '#06141799'); ln(1.6, '#f6ecd9'); if (fp.t === 'tanque' || fp.t === 'caca') { X.beginPath(); X.arc(x, y, g + 8, 0, 6.3); X.stroke(); } } X.globalAlpha = 1;
    if (sol && zoom > .6 && !esc && (fp.arma === 0 || fp.arma === 3)) { X.fillStyle = '#ff5a3c'; X.beginPath(); X.arc(x, y, 2.4, 0, 7); X.fill(); }
    if (hitT) { const c = crit > 0, a = c ? 9 : 6, b = c ? 20 : 13; X.strokeStyle = c ? '#ff4a2c' : '#f6ecd9'; X.lineWidth = c ? 3.5 : 2; X.beginPath(); for (const [i, j] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { X.moveTo(x + i * a, y + j * a); X.lineTo(x + i * b, y + j * b); } X.stroke(); if (c) { X.fillStyle = '#ff6a48'; X.font = '600 17px "Saira Condensed",sans-serif'; X.textAlign = 'center'; X.fillText('Ponto fraco', x, y + 44); } }
  }
  if (M && M.txt) { // marcador do objetivo na tela, preso à borda quando está fora de vista
    const o = fp || C, alvo = M.m || (M.vivos.length ? M.vivos.reduce((a, b) => Math.hypot(a[0] - o.x, a[1] - o.z) < Math.hypot(b[0] - o.x, b[1] - o.z) ? a : b) : null);
    if (alvo) { const p = V(alvo[0], M.m ? 2.6 : 3.2, alvo[1]), d = Math.hypot(alvo[0] - o.x, alvo[1] - o.z), c = p.clone().applyMatrix4(cam.matrixWorldInverse); p.project(cam); let px = (p.x + 1) * W / 2, py = (1 - p.y) * H / 2; if (c.z > 0) { px = c.x > 0 ? W - 40 : 40; py = H / 2; } px = clamp(px, 40, W - 40); py = clamp(py, 190, H - (fp ? 120 : 260)); const cor = M.m ? '#7dfff6' : '#ff6a48';
      X.save(); X.translate(px, py); X.rotate(Math.PI / 4); X.lineWidth = 5; X.strokeStyle = '#061417aa'; X.strokeRect(-7, -7, 14, 14); X.lineWidth = 2; X.strokeStyle = cor; X.strokeRect(-7, -7, 14, 14); X.restore(); X.font = '600 15px "Saira Condensed",sans-serif'; X.textAlign = 'center'; X.lineWidth = 3; X.strokeStyle = '#061417cc'; X.strokeText((d | 0) + ' m', px, py + 28); X.fillStyle = cor; X.fillText((d | 0) + ' m', px, py + 28); }
  }
}
// Primeiro o relevo do mapa escolhido; depois a abertura, que já mostra uma batalha em andamento
let last = 0, run = true;
Promise.all([FVM.mapa.gera(MAPASEL), FVM.modelos([])]).then(([d]) => { usaMapa(MAPASEL, d); mood(0); portraits([0, 1]); resize(); setQ(); start(new LocalNet(1, true)); for (let i = 0; i < 1500; i++) net.S.step(.05); net.S.ev = []; if (net.S.over) start(new LocalNet(1, true)); $('play').dataset.ok = 1; PALCO.mostra('fila', FAC[0]); libera(); last = performance.now(); requestAnimationFrame(loop); });
function loop(now) { if (!run) return; requestAnimationFrame(loop); if (PARADO > 1) { last = now; if (REDES) { REDES = 0; frame(0, now); } return; } /* pausado: a última imagem fica na tela */ if (net && net.S && !net.demo && !ended && (autoT += now - last) > 30000) autoSalva(); const dt = clamp((now - last) / 1000, 0, .1); last = now; frame(dt, now);
  // Ajuste automático: se o quadro demora, sai do gráfico alto, depois reduz a resolução e por fim vai para o leve
  if (OPT.graf < 0 && ++seen > 40 && !document.hidden) { slow = slow * .96 + dt * 1000 * .04; if (slow > 27) { seen = 0; slow = 16; if (quality > 1) { quality = 1; setQ(); } else if (auto > .62) { auto *= .84; resize(); } else if (quality > 0) { quality--; auto = .85; setQ(); } } } }
// Gancho para testes automatizados
window.__fv = { get chao() { return [CHAO, CORPOS, MONTES]; },  R, scene, stop() { run = false; }, tick(n = 1, dt = .05) { for (let i = 0; i < n; i++) frame(dt, performance.now()); }, enter, leave, PALCO, abre, joga, pausa, despausa, T, get pausado() { return PARADO; }, get s() { return { M, mode, fp, S, sel, E, C, net }; }, look(a, b) { yaw = a; pitch = b; }, fire(v) { firing = v; }, key(k, v) { keys[k] = v; } };
}
