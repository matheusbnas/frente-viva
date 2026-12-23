/* Frente Viva: cliente. Desenha o estado recebido e envia comandos.
   A origem do estado é trocável: LocalNet (simulação no navegador) ou OnlineNet (servidor). */
{
'use strict';
const { Sim, Bot, Missao, MISSOES, ARMAS, DEF, TYPES, ROCKS, NODES, BASE, HALF, driveStep, clamp, LAGOS, LAVA: POCAS, PONTES, RIO, RIO_CICLO, RIO_CHEIO, rioNivel, rioLargura, rioPerto } = FV;
const $ = i => document.getElementById(i), ONLINE = document.documentElement.dataset.online === '1';
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const TEAM = ['#19d3cd', '#ff5a2c'];

// ───────── Fontes de estado ─────────
class LocalNet {
  constructor(level, demo, missao = -1) { this.missao = missao; this.S = new Sim(missao >= 0); if (missao >= 0) new Missao(this.S, missao); else this.S.bots = demo ? [new Bot(0, 1), new Bot(1, 1)] : [new Bot(1, level)]; this.demo = demo; this.team = 0; this.acc = 0; this.iv = .05; }
  send(c) { this.S.cmd(0, c); }
  update(dt) { this.acc = Math.min(this.acc + dt, .25); while (this.acc >= .05) { this.acc -= .05; this.S.step(.05); onSnap(this.S.snap(0, this.demo)); this.S.ev = []; } }
  close() {}
}
class OnlineNet {
  constructor(ws, team, names) { this.ws = ws; this.team = team; this.names = names; this.iv = .1; }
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
const ENV = [0, 1].map(n => { const pm = new THREE.PMREMGenerator(R), s = new THREE.Scene(), k = FVM.skyMat.clone(); k.uniforms.env.value = 1; k.uniforms.noite.value = n; s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 16), k)); return pm.fromScene(s, .02).texture; });
const hemi = new THREE.HemisphereLight(lin('#9dbfca'), lin('#7d5a44'), .4); scene.add(hemi);
const lamp = new THREE.SpotLight(lin('#fff3dc'), 0, 60, .42, .55, 1.6); lamp.position.set(.2, -.1, 0); lamp.target.position.set(0, 0, -10); cam.add(lamp, lamp.target); let lampOn = true, night = 0;
const sun = new THREE.DirectionalLight(lin('#ffdcb4'), 2.7); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0005; sun.shadow.normalBias = .05;
scene.add(sun, sun.target);
function mood(n) { // 0: entardecer, 1: noite
  night = n; scene.environment = ENV[n]; FVM.skyMat.uniforms.noite.value = n; sun.color.copy(lin(n ? '#8fb0dc' : '#ffdcb4')); sun.intensity = n ? .75 : 2.7; hemi.intensity = n ? .12 : .4; scene.fog.color.copy(lin(n ? '#1b2128' : '#a07d63'));
}
const land = FVM.ground(HALF, ROCKS, NODES, BASE, FV), TER = FVM.terreno(FV); scene.add(land.mesh, FVM.scenery(HALF, ROCKS, NODES, BASE, FV), TER.group);
const MENU = [PONTES[1].x, PONTES[1].z]; // o menu sobrevoa uma das pontes
let lvS = 0, faseRio = 0; const aguaY = () => -.32 + 1.42 * lvS; // nível do rio suavizado e altura da superfície
const nodeMeshes = NODES.map((n, i) => { const m = FVM.nodeMesh(n, i); scene.add(m); return m; });
const fire = new FVM.Particles(900, true), smoke = new FVM.Particles(700, false); scene.add(smoke.m, fire.m);
// Luzes de clarão reaproveitadas: quantidade fixa para não recompilar os materiais
const flashes = [0, 1].map(() => { const l = new THREE.PointLight('#fff', 0, 26, 2); scene.add(l); return l; }); let flashI = 0;
const flash = (x, y, z, c, k) => { const l = flashes[flashI = (flashI + 1) % 2]; l.position.set(x, y, z); l.color.copy(lin(c)); l.intensity = k; };
let comp, bloom, grade;
{ const rt = R.capabilities.isWebGL2 ? new THREE.WebGLMultisampleRenderTarget(4, 4, { format: THREE.RGBAFormat, type: THREE.HalfFloatType }) : undefined; if (rt) rt.samples = 4; comp = new THREE.EffectComposer(R, rt); comp.addPass(new THREE.RenderPass(scene, cam)); bloom = new THREE.UnrealBloomPass(new THREE.Vector2(256, 256), .38, .5, 1); comp.addPass(bloom); grade = new THREE.ShaderPass(FVM.GradeShader); comp.addPass(grade); }

// Névoa de guerra desenhada numa textura pequena
const FOGN = 192, fogC = document.createElement('canvas'); fogC.width = fogC.height = FOGN; const fogX = fogC.getContext('2d'), fogT = new THREE.CanvasTexture(fogC);
const fogM = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), new THREE.MeshBasicMaterial({ map: fogT, transparent: true, depthWrite: false, fog: false })); fogM.rotation.x = -Math.PI / 2; fogM.position.y = .1; scene.add(fogM);

// Nomes por facção e retratos gerados a partir dos próprios modelos
const NM = [{}, { coletor: 'Cavador', soldado: 'Lasca', tanque: 'Aríete', caca: 'Cinza', central: 'Cratera', quartel: 'Arco', fabrica: 'Forja', hangar: 'Coroa', torre: 'Obelisco', cria: 'Estilha', bruto: 'Bruto', arma: 'Brasa', couraca: 'Crosta', moto: 'Rastro' }];
// Rodas por facção: [peça, x, y, z, raio]. A moto da Colônia tem duas; o Rastro do Basalto é um anel só.
const RODAS = { moto: [[['moto_roda', 0, .43, -.95, .43], ['moto_roda', 0, .43, .82, .43]], [['moto_roda', 0, .95, 0, .95]]] }, rodas = (t, k) => (RODAS[t] || [])[k] || [];
const PERNAS = { soldado: [['perna', -.1, .9, 0], ['perna', .1, .9, 0]], cria: [['cria_perna', -.24, .82, -.34], ['cria_perna', .24, .82, -.34], ['cria_perna', -.26, .82, .38], ['cria_perna', .26, .82, .38]], bruto: [['bruto_perna', -.7, 1.4, 0], ['bruto_perna', .7, 1.4, 0]] }, pernas = (t, k) => t === 'soldado' && k ? null : PERNAS[t];
const nome = (t, k) => NM[k][t] || DEF[t].nome, ICON = {};
function portraits() {
  const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(28, 4 / 3, .1, 100), b = new THREE.Box3(), z = V(), q = V(); s.background = new THREE.Color('#123036'); s.environment = scene.environment; const l = new THREE.DirectionalLight(lin('#ffd9ae'), 3), l2 = new THREE.DirectionalLight(lin('#58d8e0'), 1.1); l.position.set(-3, 5, -4); l2.position.set(4, 1, 2); s.add(l, l2);
  const enc = R.outputEncoding, tm = R.toneMapping; R.outputEncoding = THREE.sRGBEncoding; R.toneMapping = THREE.ACESFilmicToneMapping; R.setPixelRatio(1); R.setSize(176, 132, false);
  for (const k of [0, 1]) for (const t of TYPES) { if (DEF[t].up) continue; const g = new THREE.Group(); for (const n of [t, t + '2', t + '_gira']) if (GEO[n]) g.add(new THREE.Mesh(GEO[n][k], matOf(k))); for (const [n, x, y, z] of [...(pernas(t, k) || []), ...rodas(t, k)]) { const m = new THREE.Mesh(GEO[n][k], matOf(k)); m.position.set(x, y, z); g.add(m); }
    s.add(g); b.setFromObject(g); b.getCenter(z); b.getSize(q); const r = q.length() * (t === 'soldado' ? .8 : .98) + .4; if (t === 'soldado') z.y += .28; c.position.set(z.x - r * .75, z.y + r * .5, z.z - r * 1.1); c.lookAt(z); R.render(s, c); ICON[k + t] = $('gl').toDataURL('image/jpeg', .85); s.remove(g); }
  for (const k of [0, 1]) { ICON[k + 'arma'] = ICON[k + 'tanque']; ICON[k + 'couraca'] = ICON[k + 'soldado']; } R.outputEncoding = enc; R.toneMapping = tm;
}

// ───────── Estado do cliente ─────────
let net, team = 0, mode = 'menu', S = null, E = new Map(), sel = new Set(), groups = {}, fx = [], solids = ROCKS.concat(LAGOS), W = 0, H = 0, quality = 1;
let C = { x: -50, z: 46, h: 46 }, fp = null, trans = null, place = null, amove = false, drag = null, mouse = { x: 0, y: 0, in: 0 }, keys = {}, yaw = 0, pitch = 0, firing = false, shake = 0, kick = 0, hurtV = 0, amb = 0, auto = 1, slow = 0, seen = 0, hitT = 0, ended = false, tipT = 0, step = 0, muted = false, level = 1, lockOk = false, third = false, lastDrive = 0, reload = 0, M = null, heroi = 0;
// Câmera atrás do ombro (V), visão noturna na luneta (N) e preferências do mouse, guardadas no navegador
let tpk = 0, tpv = false, nvOn = false, nvK = 0, dryT = 0, OPT = { sens: 1, inv: false };
try { third = localStorage.getItem('fv-3p') === '1'; OPT = { ...OPT, ...JSON.parse(localStorage.getItem('fv-mouse') || '{}') }; } catch (e) {}

function start(n) {
  for (const e of E.values()) drop(e); E.clear(); for (const c of CR.values()) scene.remove(c); CR.clear(); sel.clear(); groups = {}; fp = null; trans = null; place = null; S = null; ended = false; step = 0; firing = false; keys = {}; amove = false; cardKey = '';
  if (net) net.close(); net = n; team = n.team; calaVoz(); vozSel = ''; const demo = n.demo; if (!demo) for (const t of TYPES) carregaVoz(team + t); mode = demo ? 'menu' : 'rts';
  $('menu').hidden = !demo; $('hud').hidden = demo; $('end').hidden = true; $('fp').hidden = true; setFP(false); fogM.visible = !demo; view.visible = false; M = null; heroi = 0; document.body.classList.remove('solo'); $('obj').hidden = true; mood(0); $('quit').textContent = demo ? '' : 'Sair';
  const b = BASE[team]; C = { x: b[0] + (team ? -6 : 6), z: b[1] + (team ? 8 : -6), h: 44 };
  if (!demo && !(n.missao >= 0)) tip('Selecione o soldado, o tanque ou o caça e aperte E para lutar em primeira pessoa.', 12);
}
function drop(e) { scene.remove(e.m); }
function onSnap(s) {
  const now = performance.now(), novo = E.size > 0; S = s; const alive = new Set();
  for (const r of s.e) {
    const id = r[0]; alive.add(id); let e = E.get(id);
    if (!e) {
      const t = TYPES[r[1]], D = DEF[t]; e = { id, t, D, team: r[2], x: r[3], y: r[4], z: r[5], yaw: r[6], aim: r[7], m: new THREE.Group(), a: 0 };
      const k = e.team, mk = (n, p = e.m) => { const m = new THREE.Mesh(GEO[n][k], matOf(k)); m.castShadow = m.receiveShadow = true; p.add(m); return m; }; e.hull = mk(t);
      if (pernas(t, k)) e.legs = pernas(t, k).map(([n, x, y, z]) => { const l = mk(n, e.hull); l.position.set(x, y, z); return l; }); if (t === 'central') e.spin = mk('central_gira'); if (t === 'torre') e.tur = mk('torre2'); if (D.b && t !== 'alvo') land.pad(id + ':' + r[3], r[3], r[5], D.r);
      if (t === 'tanque') e.tur = mk('tanque2'); if (RODAS[t]) e.wheels = rodas(t, k).map(([n, x, y, z, r]) => { const w = mk(n, e.hull); w.position.set(x, y, z); w.r = r; return w; });
      if (t === 'coletor') { e.cr = new THREE.Mesh(crystal, mats.metal); e.cr.position.set(0, 2, .5); e.m.add(e.cr); }
      e.m.position.set(e.x, e.y, e.z); scene.add(e.m); E.set(id, e); if (novo && e.team === team && !D.b) fala(t, 'p', e);
    }
    e.f = [e.x, e.y, e.z, e.yaw, e.aim]; e.to = [r[3], r[4], r[5], r[6], r[7]]; e.at = now; if (r[8] < e.hp) { e.hitAt = now; if (fp && fp.id === id) hurtV = 1; } e.hp = r[8]; e.st = r[9]; e.mov = r[10]; e.pitch = r[11]; e.x2 = r[12]; e.drv = r[13];
  }
  for (const [id, e] of E) if (!alive.has(id)) { drop(e); E.delete(id); sel.delete(id); }
  solids = ROCKS.concat(LAGOS); for (const e of E.values()) if (e.D.b) solids.push([e.to[0], e.to[2], e.D.r]); NODES.forEach((n, i) => { nodeMeshes[i].visible = s.n[i] > 0; if (s.n[i] > 0) solids.push([n[0], n[1], n[2]]); });
  for (const v of s.ev) event(v); crates(s.cx);
  if (fp && s.me === fp.id) fp.ok = 1; // só conta como perda depois que o servidor confirmou a posse
  if (fp && s.me !== fp.id && (fp.ok || now - fp.born > 3000)) { const solo = s.m && s.m.so; tip(E.has(fp.id) ? '' : solo ? 'Você caiu. Reforço chegando ao último ponto.' : 'Unidade perdida. Você voltou ao comando.', 4); leave(true); }
  if (s.m) missionSnap(s.m); if (fp && s.w && fp.ok) { if (fp.arma !== s.w[0]) setGun(s.w[0]); if (s.w[2] > 0 && !fp.rl) { fp.rl = 1; click(.25, 900); click(ARMAS[fp.arma].rec * .75, 1300); } else if (!s.w[2]) fp.rl = 0; fp.rt = s.w[2]; fp.mun = s.w[1]; }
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
const HOT = [[6, 5.6, 4], [4, 1.5, .25]], TEAL = [[2, 6, 6], [.2, 2.2, 2.4]], LAVA = [[6, 3, .8], [3.5, .6, .05]], DUST = [.30, .17, .10], SMK = [.05, .045, .045];
function puff(x, y, z, k, c = SMK, l = 1.6, o = .6) { smoke.emit({ x: x + RN(k * .5), y, z: z + RN(k * .5), vx: RN(k), vy: .8 + Math.random() * k, vz: RN(k), l: l * (.7 + Math.random() * .6), a: k * .5, b: k * 2, c, o, f: 1 }); }
function sparks(x, y, z, n, v, pal) { for (let i = 0; i < n; i++) fire.emit({ x, y, z, vx: RN(v), vy: Math.random() * v * .6, vz: RN(v), l: .25 + Math.random() * .5, a: .16, b: .05, c: pal[0], d: pal[1], g: 18 }); }
function boom(x, y, z, k, pal = HOT) {
  fire.emit({ x, y, z, l: .13, a: k * 2, b: k * 6, c: [8, 7, 5], o: .8 });
  for (let i = 0; i < 7 + k * 6; i++) fire.emit({ x: x + RN(k * .8), y: y + RN(k * .4), z: z + RN(k * .8), vx: RN(k * 6), vy: Math.random() * k * 4, vz: RN(k * 6), l: .3 + Math.random() * .45, a: k * .9, b: k * 2.3, c: pal[0], d: pal[1], f: 3 });
  for (let i = 0; i < 4 + k * 4; i++) puff(x, y, z, k * 1.5, SMK, 2.2, .7); for (let i = 0; i < 4 + k * 2; i++) { const a = Math.random() * 6.3, s = k * 5; smoke.emit({ x, y: .3, z, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: .3, l: 1.1, a: k * .6, b: k * 2, c: DUST, o: .45, f: 2.5 }); }
  sparks(x, y, z, 8 + k * 8, 11 * Math.sqrt(k) + 4, pal); flash(x, y + 1.5, z, pal === LAVA ? '#ff7a30' : '#ffb060', 5 + k * 3); if (y < 4) land.scorch(x, z, k * 1.9);
  const d = cam.position.distanceTo(V(x, y, z)); if (fp && d < 40) shake = Math.max(shake, k * .5 * (1 - d / 40));
}
// Destroços: pedaços da unidade voam, quicam, soltam fumaça ou brasa e afundam no chão depois de um tempo
function wreck(x, y, z, k, n, s) { if (fx.length > 160) return; for (let i = 0; i < n; i++) { const m = new THREE.Mesh(FVM.CHUNK[k][i % 3], matOf(k)); m.castShadow = true; m.scale.setScalar(s * (.6 + Math.random() * .6)); m.position.set(x + RN(s), y + 1 + Math.random() * s, z + RN(s)); m.rotation.set(Math.random() * 6, Math.random() * 6, 0); scene.add(m); const a = Math.random() * 6.3, v = 3 + Math.random() * 6; fx.push({ m, life: 14 + Math.random() * 4, t: 0, vel: V(Math.cos(a) * v, 5 + Math.random() * 7, Math.sin(a) * v), g: 20, spin: RN(14), deb: 1, k }); } }
function ping(x, z, c) { const m = new THREE.Mesh(ringG, fm(c, 1.6)); m.rotation.x = -Math.PI / 2; m.position.set(x, .2, z); scene.add(m); fx.push({ m, life: .45, t: 0, s: 1.6, grow: -3 }); }
function event(v) {
  if (document.hidden) return;
  if (v[0] === 'p') { const p = V(v[3], v[4], v[5]); sparks(p.x, p.y + .3, p.z, 8, 3, v[2] ? [[6, 5, 1.5], [2, 1.2, .2]] : [[2, 6, 2.5], [.3, 2, .4]]); if (fp && v[1] === fp.id) { click(0, 1300); click(.07, 1900); click(.14, 2500); tip(v[2] ? (v[6] ? 'Base: munição reabastecida' : 'Munição reabastecida') : 'Kit médico: vida recuperada', 2); } return; }
  if (v[0] === 'b') { const own = fp && v[1] === fp.id, p = V(v[3], v[4], v[5]), e = E.get(v[1]); if (own) { kick = 1; if (v[9] === 2) hitT = .18; } if (e) e.kick = 1; sparks(p.x, p.y, p.z, 5, 5, e && e.team ? LAVA : TEAL); sound('bite', p); return; }
  if (v[0] === 's') {
    const [, id, t, , , , bx, by, bz, hit] = v, mineFP = fp && id === fp.id, e = E.get(id), k = e ? e.team : 0, pal = k ? LAVA : TEAL, w = v[11] || 0, inf = t === 'soldado', big = t === 'tanque' || (inf && w === 3); let a = V(v[3], v[4] + (e && e.alt || 0), v[5]); const b = V(bx, by + (by < 4 ? TER.alt(bx, bz) : 0), bz); /* tiros acompanham a altura visual (ponte, leito) */
    if (mineFP && !tpv) { a = (inf ? V(view.position.x + .11, view.position.y - .11, -1.1) : t === 'moto' ? V((kickS = -kickS) * .34, -.61, -1.8) : V(big ? 0 : (kickS = -kickS) * .9, big ? -.7 : -.26, big ? -4 : -1.6)).applyMatrix4(cam.matrixWorld); if (hit >= 2) { hitT = .18; crit = hit === 3 ? .35 : crit; if (hit === 3) click(0, 2600); } if (inf) { if (fp.shotT !== S.t || w !== 1) { const c = ARMAS[w].coice * (1 - zoom * .45); recP += c; recY += RN(c * .9); } kick = Math.min(1, kick + [.3, 1, 1, .9][w]); bloomC = Math.min(1, bloomC + [.22, 1, 1, .8][w]); } else { kick = big ? 1 : .35; if (big) shake = .6; } }
    else { const u = e ? (e.tur || e.D.b ? e.aim : e.yaw) : 0, l = big ? 3.9 : t === 'caca' ? 1.2 : t === 'torre' ? 2.4 : 1; a.x -= Math.sin(u) * l; a.z -= Math.cos(u) * l; if (big) a.y += .4; if (e) e.kick = 1; }
    const d = a.distanceTo(b), len = Math.min(d, big ? 5 : 3.2), m = new THREE.Mesh(boxG, fm(k ? '#ff6a20' : '#5ff5ee', big ? 7 : 5)), gr = big ? .12 : .028; m.scale.set(gr, gr, len); m.position.copy(a); m.lookAt(b); scene.add(m);
    const dir = b.clone().sub(a).normalize(), life = Math.max(.02, Math.min((d - len) / 210, .4)); m.position.addScaledVector(dir, len / 2); fx.push({ m, life, t: 0, vel: dir.multiplyScalar(210), line: 1, end: b, big, pal });
    fire.emit({ x: a.x, y: a.y, z: a.z, l: .07, a: big ? 1.6 : .5, b: big ? 3 : .9, c: pal[0], o: mineFP ? .5 : 1 }); if (big) { for (let i = 0; i < 4; i++) puff(a.x, a.y, a.z, .8, DUST, .8, .35); flash(a.x, a.y, a.z, k ? '#ff7a30' : '#6ff0ee', 5); } else if (Math.random() < .3) flash(a.x, a.y, a.z, k ? '#ff7a30' : '#6ff0ee', 1.6);
    if (inf && mineFP) { if (!(w === 1 && fp.shotT === S.t)) sample(['fuzil', 'escopeta', 'agulha', 'pesado'][w], a, [.5, .8, .85, .8][w], k ? .82 : 1, 1); fp.shotT = S.t; }
    else if (t === 'caca' || t === 'torre') sound('zap', a); else if (!(inf && w === 1 && Math.random() < .85)) sample(big ? 'pesado' : w === 1 ? 'escopeta' : w === 2 ? 'agulha' : 'fuzil2', a, big ? 1 : .5, big ? .6 : k ? .85 : 1, mineFP ? 1 : 0);
  } else if (v[7] === 1) { const y = aguaY(); for (let i = 0; i < 16; i++) smoke.emit({ x: v[3] + RN(1.6), y, z: v[5] + RN(1.6), vx: RN(2.4), vy: 2 + Math.random() * 3.5, vz: RN(2.4), l: .8 + Math.random() * .5, a: .4, b: 1.7, c: [.78, .84, .85], o: .75, g: 6 }); sound('die', V(v[3], y, v[5]), .5);
  } else { const D = DEF[v[2]], k = D.b ? 3 : v[2] === 'tanque' ? 1.7 : v[2] === 'soldado' ? .55 : 1.1, pal = v[6] || v[7] === 2 ? LAVA : HOT; boom(v[3], v[4] + 1, v[5], k, pal); if (!calm && v[7] !== 2) wreck(v[3], v[4], v[5], v[6] ? 1 : 0, D.b ? 12 : v[2] === 'tanque' || v[2] === 'bruto' ? 7 : v[2] === 'soldado' || v[2] === 'cria' ? 2 : 4, D.b ? 2.2 : 1); if (D.b) for (let i = 1; i < 5; i++) setTimeout(() => E.size && boom(v[3] + RN(6), 1 + Math.random() * 3, v[5] + RN(6), 1.4, pal), i * 130); sound('die', V(v[3], v[4], v[5]), k); }
}
let AC, noise, kickS = 1, crit = 0, eng = null;
// Ronco da moto: dois osciladores filtrados; o tom sobe com a velocidade
function motor() {
  const on = fp && fp.t === 'moto' && AC && !muted && !document.hidden && mode === 'fp';
  if (on && !eng) { const o = AC.createOscillator(), o2 = AC.createOscillator(), f = AC.createBiquadFilter(), g = AC.createGain(); o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 400; g.gain.value = 0; o.connect(f); o2.connect(f); f.connect(g).connect(AC.destination); o.start(); o2.start(); eng = { o, o2, f, g }; }
  if (!eng) return; const t = AC.currentTime;
  if (!on) { const e = eng; eng = null; e.g.gain.setTargetAtTime(0, t, .05); setTimeout(() => { e.o.stop(); e.o2.stop(); }, 300); return; }
  const v = Math.abs(fp.v || 0); eng.o.frequency.setTargetAtTime(34 + v * 4.2, t, .08); eng.o2.frequency.setTargetAtTime(17 + v * 2.1, t, .08); eng.f.frequency.setTargetAtTime(380 + v * 60, t, .1); eng.g.gain.setTargetAtTime(.04 + v * .004, t, .1);
}
function audio() { if (AC) return; try { AC = new (window.AudioContext || window.webkitAudioContext)(); noise = AC.createBuffer(1, AC.sampleRate, AC.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; samples(); } catch (e) { AC = null; } }
let voices = 0; const BUF = {};
async function samples() { for (const n of ['fuzil', 'fuzil2', 'escopeta', 'agulha', 'pesado']) try { BUF[n] = await AC.decodeAudioData(await (await fetch('a/' + n + '.mp3')).arrayBuffer()); } catch (e) {} }
function vol(p) { const d = cam.position.distanceTo(p) - (mode === 'rts' ? C.h * .8 : 0); return clamp(1 - d / 95, 0, 1) ** 2; }
function out(v, p, L) { const g = AC.createGain(); let o = g; if (AC.createStereoPanner && p) { const q = p.clone().applyMatrix4(cam.matrixWorldInverse), s = AC.createStereoPanner(); s.pan.value = clamp(q.x / (Math.abs(q.z) + Math.abs(q.x) + 6), -.8, .8); g.connect(s); o = s; } o.connect(AC.destination); g.gain.value = v; voices++; setTimeout(() => voices--, L * 1000); return g; }
function sample(n, p, v, rate = 1, own = 0) { if (!AC || muted || mode === 'menu' || voices > 16) return; const k = (own ? 1 : vol(p) * .6) * v; if (k < .01) return; const b = BUF[n]; if (!b) return sound(own ? 'gun' : 'zap', p); const s = AC.createBufferSource(); s.buffer = b; s.playbackRate.value = rate * (.95 + Math.random() * .1); const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = own ? 14000 : 1200 + vol(p) * 9000; s.connect(f).connect(out(k, own ? null : p, b.duration / rate * .6)); s.start(); }
function click(at, f) { if (!AC || muted) return; const t = AC.currentTime + at, o = AC.createBufferSource(), q = AC.createBiquadFilter(), g = AC.createGain(); o.buffer = noise; q.type = 'bandpass'; q.Q.value = 3; q.frequency.value = f * 2; g.gain.setValueAtTime(.22, t); g.gain.exponentialRampToValueAtTime(.001, t + .06); o.connect(q).connect(g).connect(AC.destination); o.start(t, Math.random() * .5, .07); }
function sound(k, p, s = 1) {
  if (!AC || muted || mode === 'menu' || voices > 16) return; const v = vol(p) * (k === 'die' ? .5 : k === 'bite' ? .3 : k === 'step' ? .12 : .12); if (v < .004) return;
  const t = AC.currentTime, L = k === 'die' ? .6 + s * .3 : k === 'bite' ? .16 : k === 'step' ? .09 : .11, n = AC.createBufferSource(), f = AC.createBiquadFilter(), g = out(1, p, L), e = AC.createGain(); n.buffer = noise; f.type = k === 'zap' || k === 'bite' ? 'bandpass' : 'lowpass';
  f.frequency.setValueAtTime(k === 'die' ? 500 : k === 'zap' ? 3200 : k === 'bite' ? 1500 : k === 'step' ? 500 : 2400, t); f.frequency.exponentialRampToValueAtTime(k === 'zap' ? 600 : k === 'bite' ? 250 : 50, t + L); e.gain.setValueAtTime(v, t); e.gain.exponentialRampToValueAtTime(.0005, t + L);
  n.connect(f).connect(e).connect(g); n.start(t, Math.random() * .3, L); if (k === 'die' && s > 1 && BUF.pesado) sample('pesado', p, .7 * s * .5, .45);
}

// Vozes: cada unidade tem um arquivo com todas as suas falas; vozes.js diz onde cada uma começa.
// p: ficou pronta, t: entrou na fila, s: selecionada, o: ordem, a: ataque, c: construir, x: clicada demais
const VOZ = {}, vozUlt = {}; let vozAt = null, vozFim = 0, vozIni = 0, vozSel = '', vozN = 0;
function carregaVoz(k) { if (!AC || !FVV[k]) return null; return VOZ[k] || (VOZ[k] = { b: null, p: fetch('a/voz/' + k + '.mp3').then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(d => AC.decodeAudioData(d)).then(b => { VOZ[k].b = b; }).catch(() => { setTimeout(() => delete VOZ[k], 5000); }) }); }
function calaVoz() { if (!vozAt) return; const { s, m: g } = vozAt; vozAt = null; vozFim = 0; g.gain.setTargetAtTime(0, AC.currentTime, .015); try { s.stop(AC.currentTime + .08); } catch (e) {} }
// Onde se ouve: dentro da unidade em primeira pessoa, ou o centro da tela a partir da altura da câmera
const ouvido = (x, z) => fp ? Math.hypot(x - fp.x, z - fp.z) : Math.hypot(x - C.x, z - C.z, C.h * .6), pv = V();
function lado(x, y, z) { pv.set(x, y, z).applyMatrix4(cam.matrixWorldInverse); return clamp(pv.x * 1.3 / (Math.abs(pv.z) + Math.abs(pv.x) + 6), -.85, .85); }
const pedras = (x, z) => Math.min(1, ROCKS.reduce((s, r) => s + clamp(1 - (Math.hypot(x - r[0], z - r[1]) - r[2]) / 14, 0, 1), 0)); // 0 em campo aberto, 1 junto das rochas
let eco = null;
function ecoar() { // eco das rochas: ruído que se apaga em pouco mais de um segundo
  if (eco) return eco; const n = AC.sampleRate * 1.3 | 0, b = AC.createBuffer(2, n, AC.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { l += (Math.random() * 2 - 1 - l) * .35; d[i] = i < AC.sampleRate * .03 ? 0 : l * (1 - i / n) ** 3; } }
  eco = AC.createConvolver(); eco.buffer = b; eco.connect(AC.destination); return eco;
}
// A voz acompanha a unidade enquanto ela fala. No comando há um volume mínimo, para a resposta de longe não sumir.
function posVoz(ja) {
  if (!vozAt || !AC) return; const { e, g, p, f, w } = vozAt, t = AC.currentTime, meu = !e || (fp && fp.id === e.id), d = meu ? 0 : ouvido(e.x, e.z), set = (a, v) => ja ? a.setValueAtTime(v, t) : a.setTargetAtTime(v, t, .06);
  const v = meu ? 1 : fp ? Math.max(.2, clamp(1 - d / 75, 0, 1) ** 1.5) : clamp(1.15 - d / 130, .45, 1); set(g.gain, .8 * v); set(f.frequency, meu ? 16000 : 2600 + 13000 * clamp(1 - d / 90, 0, 1)); if (p) set(p.pan, meu ? 0 : lado(e.x, e.y + 1, e.z)); set(w.gain, e ? .05 + .55 * pedras(e.x, e.z) : .05);
}
function fala(t, c, e, tentou) {
  const k = team + t, F = FVV[k] && FVV[k][c]; if (!AC || !F || muted || mode === 'menu' || document.hidden) return; const v = carregaVoz(k), now = AC.currentTime;
  if (!v.b) { if (!tentou) { const m = performance.now(); v.p.then(() => { if (v.b && performance.now() - m < 1200) fala(t, c, e, 1); }); } return; }
  if (c === 'p' ? now < vozFim : now - vozIni < .35 && now < vozFim) return; // "pronto" não corta outra fala; cliques em rajada não se atropelam
  calaVoz(); let i = Math.random() * F.length | 0; if (F.length > 1 && i === vozUlt[k + c]) i = (i + 1) % F.length; vozUlt[k + c] = i;
  const s = AC.createBufferSource(), m = AC.createGain(), g = AC.createGain(), f = AC.createBiquadFilter(), w = AC.createGain(), p = AC.createStereoPanner ? AC.createStereoPanner() : null; s.buffer = v.b; f.type = 'lowpass'; s.connect(m).connect(f).connect(g); if (p) g.connect(p).connect(AC.destination); else g.connect(AC.destination); g.connect(w).connect(ecoar()); s.onended = () => { w.disconnect(); };
  vozAt = { s, m, g, p, f, w, e }; posVoz(1); s.start(0, F[i][0], F[i][1] + .1); vozIni = now; vozFim = now + F[i][1];
}
// Num grupo, quem responde é a unidade mais cara
function falaDe(ids, c) { const e = ids.map(i => E.get(i)).filter(Boolean).sort((a, b) => b.D.cost - a.D.cost)[0]; if (e) fala(e.t, c, e); }
function falaSel() { const ids = units().filter(i => E.get(i).team === team), k = ids.join(); if (!ids.length) { vozSel = ''; return; } vozN = k === vozSel ? vozN + 1 : 1; vozSel = k; falaDe(ids, vozN > 4 ? 'x' : 's'); }

// Som do cenário, todo sintetizado: vento, água, lava e máquinas. Cada camada vem do ponto mais próximo de quem ouve.
let CEN = null, cenT = 0, bolhaT = 0, obraT = 0;
const perto = (d, R) => clamp(1 - d / R, 0, 1) ** 2;
function montaCenario() {
  const n = AC.sampleRate * 7, b = AC.createBuffer(1, n, AC.sampleRate), x = b.getChannelData(0); for (let i = 0; i < n; i++) x[i] = Math.random() * 2 - 1;
  const m = AC.createGain(); m.gain.value = 0; m.connect(AC.destination); CEN = { m };
  const camada = (nome, filtros, osc) => { const g = AC.createGain(), p = AC.createStereoPanner ? AC.createStereoPanner() : null, fs = filtros.map(([tipo, hz, q]) => { const f = AC.createBiquadFilter(); f.type = tipo; f.frequency.value = hz; f.Q.value = q || .5; return f; }); g.gain.value = 0; fs.forEach((f, i) => f.connect(fs[i + 1] || g));
    if (osc) for (const [tipo, hz] of osc) { const o = AC.createOscillator(); o.type = tipo; o.frequency.value = hz; o.connect(fs[0]); o.start(); } else { const s = AC.createBufferSource(); s.buffer = b; s.loop = true; s.connect(fs[0]); s.start(0, Math.random() * 6); }
    if (p) g.connect(p).connect(m); else g.connect(m); CEN[nome] = { g, p, f: fs[0] }; };
  camada('vento', [['bandpass', 380, .7]]); camada('agua', [['lowpass', 900], ['highpass', 260]]); camada('lava', [['lowpass', 150, .8]]); camada('base', [['lowpass', 210]], [['sawtooth', 55], ['triangle', 82.7], ['sine', 110.6]]);
}
function estalo(x, y, z, R, k, faz) { const v = perto(ouvido(x, z), R) * k; if (v < .003) return; const g = AC.createGain(), p = AC.createStereoPanner ? AC.createStereoPanner() : null; if (p) { p.pan.value = lado(x, y, z); g.connect(p).connect(CEN.m); } else g.connect(CEN.m); faz(g, v, AC.currentTime); }
function cenario(dt, now) {
  if (!AC) return; const on = mode !== 'menu' && !muted && !ended && S; if (!CEN) { if (!on) return; montaCenario(); }
  if ((cenT += dt) < .08) return; const passo = cenT; cenT = 0; const t = AC.currentTime, vai = (a, v, s = .25) => a.setTargetAtTime(v, t, s); vai(CEN.m.gain, !on ? 0 : t < vozFim ? .55 : 1, on ? .15 : .05); if (!on) return; // abaixa enquanto alguém fala
  const x0 = fp ? fp.x : C.x, z0 = fp ? fp.z : C.z, s = now / 1000, por = (nome, v, x, y, z) => { const c = CEN[nome]; vai(c.g.gain, v); if (c.p) vai(c.p.pan, v > .001 ? lado(x, y, z) : 0); };
  // vento: rajadas lentas; sopra mais no alto e menos entre as rochas
  const raj = .5 + .3 * Math.sin(s * .37) + .2 * Math.sin(s * .91 + 2), alto = clamp((fp ? fp.y || 0 : C.h) / 60, 0, 1); vai(CEN.vento.g.gain, (.09 + .12 * raj) * (.75 + .6 * alto) * (1 - .45 * pedras(x0, z0)), .5); vai(CEN.vento.f.frequency, 260 + 330 * raj, .6);
  // água: rio, mais forte e grave na cheia, ou lago mais próximo
  const [, rx, rz] = rioPerto(x0, z0), nv = rioNivel(S.t, !!S.m); let av = perto(Math.max(0, ouvido(rx, rz) - rioLargura(nv)), 60 + nv * 50) * (.26 + .24 * nv), ax = rx, az = rz;
  for (const [x, z, r] of LAGOS) { const v = perto(Math.max(0, ouvido(x, z) - r), 40) * .1; if (v > av) { av = v; ax = x; az = z; } } por('agua', av * (.9 + .1 * Math.sin(s * 1.7)), ax, 0, az); vai(CEN.agua.f.frequency, 1100 - 450 * nv);
  // lava: ronco contínuo e bolhas
  const l = POCAS.reduce((a, b) => Math.hypot(a[0] - x0, a[1] - z0) - a[2] < Math.hypot(b[0] - x0, b[1] - z0) - b[2] ? a : b); por('lava', perto(Math.max(0, ouvido(l[0], l[1]) - l[2]), 55) * .5, l[0], 0, l[1]);
  if ((bolhaT -= passo) < 0) { bolhaT = .12 + Math.random() * .5; estalo(l[0] + RN(l[2]), 0, l[1] + RN(l[2]), 55, .22, (g, v, t) => { const o = AC.createOscillator(), f = 70 + Math.random() * 90; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 2.6, t + .13); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .03); g.gain.exponentialRampToValueAtTime(.0005, t + .16); o.connect(g); o.start(t); o.stop(t + .18); }); }
  // base: zumbido do prédio pronto mais próximo e marteladas nas obras em andamento
  let bp = null, bd = 1e9; const obras = []; for (const e of E.values()) if (e.D.b && e.t !== 'alvo') { const d = Math.max(0, ouvido(e.x, e.z) - e.D.r); if (e.st >= 1) { if (d < bd) { bd = d; bp = e; } } else if (e.team === team && e.x2 && e.x2[2]) obras.push(e); }
  por('base', bp ? perto(bd, 48) * (bp.t === 'fabrica' || bp.t === 'central' ? .04 : .026) : 0, bp ? bp.x : 0, 2, bp ? bp.z : 0);
  if ((obraT -= passo) < 0) { obraT = .28 + Math.random() * .4; if (obras.length) { const e = obras[Math.random() * obras.length | 0]; estalo(e.x, 1, e.z, 70, .16, (g, v, t) => { const f = 900 + Math.random() * 700; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0005, t + .16); for (const k of [1, 2.76]) { const o = AC.createOscillator(); o.type = 'triangle'; o.frequency.value = f * k; o.connect(g); o.start(t); o.stop(t + .18); } }); } }
}
document.addEventListener('visibilitychange', () => { if (AC) document.hidden ? AC.suspend() : AC.resume(); }); // aba escondida: silêncio total

// ───────── Primeira pessoa ─────────
const view = new THREE.Group(); cam.add(view); view.visible = false;
const vmMesh = new THREE.Mesh(new THREE.BufferGeometry(), mats.metal); view.add(vmMesh);
const DY = .125, SIGHT = [.091, .052, .085, .067]; let keyT = 0, zoom = 0, aiming = false, want = 0, recP = 0, recY = 0, bloomC = 0;
function setGun(i) { fp.arma = i; want = i; fp.sw = 1; vmMesh.geometry = VM[fp.t === 'soldado' ? 'soldado' + i : fp.t][team]; vmMesh.material = matOf(team); $('wp').hidden = fp.t !== 'soldado'; $('wp').lastElementChild.querySelectorAll('span').forEach((x, k) => x.className = k === i ? 'on' : ''); }
function pickGun(i) { if (fp && fp.t === 'soldado' && i !== want) { want = i; click(0, 700); } }
function setFP(on) { zoom = 0; aiming = false; recP = recY = 0; $('tip').classList.toggle('low', on); document.body.style.cursor = on ? 'none' : ''; $('fp').hidden = !on; $('card').hidden = on; $('map').hidden = false; }
function enter(id) {
  const e = E.get(id); if (!e || e.team !== team || e.D.b || ended) return;
  net.send({ k: 'possess', id }); const was = fp; fp = { id, t: e.t, D: e.D, x: e.x, y: e.y, z: e.z, yaw: e.yaw, aim: e.aim, pitch: 0, born: performance.now() }; yaw = e.aim; pitch = e.D.air ? -.25 : 0; mode = 'fp'; place = null; amove = false; drag = null;
  trans = { p: cam.position.clone(), q: cam.quaternion.clone(), t: 0, d: calm ? .01 : was ? .35 : .7 };
  setGun(0); setFP(true); tip('');
  $('fpn').textContent = nome(e.t, team); $('fpk').innerHTML = ({ soldado: '1 a 4: arma &nbsp; R: recarregar &nbsp; Espaço: pular<br>Botão direito: mirar &nbsp; Shift: correr<br>N: visão noturna na luneta da Agulha', cria: 'Corra e morda de perto', bruto: 'Golpes pesados de perto', tanque: 'A e D: girar o casco, mouse: torre', caca: 'Espaço sobe, C desce', moto: 'W acelera, S freia, Shift turbo<br>O mouse guia a moto e mira', coletor: 'Broca de curto alcance' })[e.t] + '<br>Q: tropa próxima ataca onde você mira<br>Tab: próxima unidade &nbsp; V: câmera &nbsp; F: lanterna<br>E ou Esc: voltar ao comando &nbsp; F1: esta ajuda';
  $('fpk').hidden = false; keyT = 9; if (!document.pointerLockElement) { try { const p = $('gl').requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (x) {} }
}
function leave(dead) {
  if (!fp) return; if (!dead) net.send({ k: 'release' }); C.x = fp.x; C.z = fp.z + 4; sel.clear(); if (!dead) sel.add(fp.id); const e = E.get(fp.id); if (e) e.m.visible = true;
  trans = { p: cam.position.clone(), q: cam.quaternion.clone(), t: 0, d: calm ? .01 : .55 }; fp = null; mode = 'rts'; firing = false; view.visible = false; setFP(false); if (document.pointerLockElement) document.exitPointerLock();
}
document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) { if (fp) lockOk = true; else document.exitPointerLock(); } else if (fp && lockOk) { lockOk = false; leave(); } else lockOk = false; });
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
function pick(x, y) { let b = null, bd = 1e9; for (const e of E.values()) { const [a, c] = proj(e.x, e.y + (e.D.b ? 1.5 : .8), e.z), [a2] = proj(e.x + e.D.r, e.y, e.z), r = Math.max(15, Math.abs(a2 - a) * 1.25), d = Math.hypot(a - x, c - y); if (d < r && d - (e.D.b ? 0 : 20) < bd) { bd = d - (e.D.b ? 0 : 20); b = e; } } return b; }
const ringG = new THREE.RingGeometry(.9, 1, 40);
const units = () => [...sel].filter(i => E.has(i) && !E.get(i).D.b), bld = () => { const e = sel.size === 1 && E.get([...sel][0]); return e && e.D.b && e.team === team ? e : null; };
function order(x, z, t, atk) {
  const ids = units(), b = bld(); if (b) { net.send({ k: 'rally', id: b.id, x, z }); ping(x, z, '#fff1da'); return; } if (!ids.length) return;
  if (t && t.team !== team) { net.send({ k: 'attack', ids, t: t.id }); ping(t.x, t.z, '#ff5a3c'); falaDe(ids, 'a'); return; }
  if (t && t.D.b && t.st < 1 && !atk && ids.some(i => E.get(i).t === 'coletor')) { if (!t.x2[2]) { net.send({ k: 'obra', id: t.id, ids }); falaDe(ids.filter(i => E.get(i).t === 'coletor'), 'c'); } ping(t.x, t.z, '#8ff0c8'); return; }
  const n = NODES.findIndex((n, i) => S.n[i] > 0 && Math.hypot(n[0] - x, n[1] - z) < 2.4); if (n >= 0 && !atk) { net.send({ k: 'gather', ids, n }); ping(NODES[n][0], NODES[n][1], '#8ff0c8'); falaDe(ids, 'o'); return; }
  net.send({ k: atk ? 'amove' : 'move', ids, x, z }); ping(x, z, atk ? '#ff5a3c' : '#fff1da'); falaDe(ids, atk ? 'a' : 'o');
}
const okPlace = (t, x, z) => Math.max(Math.abs(x), Math.abs(z)) < HALF - DEF[t].r - 2 && rioPerto(x, z)[0] > RIO_CHEIO + DEF[t].r + 2 && POCAS.every(l => Math.hypot(l[0] - x, l[1] - z) > l[2] + DEF[t].r + 2) && solids.every(s => Math.hypot(s[0] - x, s[1] - z) > s[2] + DEF[t].r + 2.5);
const gl = $('gl');
gl.addEventListener('mousedown', ev => {
  audio(); window.focus(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); if (mode === 'fp') { if (ev.button === 0) firing = true; if (ev.button === 2) aiming = true; if (!document.pointerLockElement) { try { const p = gl.requestPointerLock(); p && p.catch && p.catch(() => {}); } catch (x) {} } return; } if (mode !== 'rts' || ended) return;
  const p = ground(ev.clientX, ev.clientY);
  if (ev.button === 2) { if (place || amove) { place = null; amove = false; return; } order(p.x, p.z, pick(ev.clientX, ev.clientY)); }
  else if (ev.button === 1) { ev.preventDefault(); drag = { pan: 1, x: ev.clientX, y: ev.clientY }; }
  else if (place) { if (okPlace(place, p.x, p.z)) { net.send({ k: 'build', ids: units(), t: place, x: p.x, z: p.z }); falaDe(units(), 'c'); ping(p.x, p.z, '#8ff0c8'); place = null; } else tip('Não dá para construir aqui', 2); }
  else if (amove) { order(p.x, p.z, pick(ev.clientX, ev.clientY), true); amove = false; }
  else drag = { x: ev.clientX, y: ev.clientY };
});
addEventListener('mousemove', ev => {
  if (mode === 'fp') { look(ev.movementX, ev.movementY); mouse.x = ev.clientX; mouse.y = ev.clientY; return; }
  mouse = { x: ev.clientX, y: ev.clientY, in: 1 }; if (drag && drag.pan) { const k = C.h / H * 1.3; C.x -= (ev.clientX - drag.x) * k; C.z -= (ev.clientY - drag.y) * k; drag.x = ev.clientX; drag.y = ev.clientY; }
});
document.addEventListener('mouseleave', () => mouse.in = 0);
addEventListener('mouseup', ev => {
  if (ev.button === 0) firing = false; if (ev.button === 2) aiming = false; if (!drag || mode !== 'rts') { drag = null; return; } const d = drag; drag = null; if (d.pan || ev.button !== 0) return;
  const x0 = Math.min(d.x, ev.clientX), x1 = Math.max(d.x, ev.clientX), y0 = Math.min(d.y, ev.clientY), y1 = Math.max(d.y, ev.clientY); if (!ev.shiftKey) sel.clear();
  if (x1 - x0 < 6 && y1 - y0 < 6) { const e = pick(ev.clientX, ev.clientY); if (e) { if (ev.detail > 1 && e.team === team) { for (const o of E.values()) if (o.t === e.t && o.team === team) { const [x, y] = proj(o.x, o.y, o.z); if (x > 0 && y > 0 && x < W && y < H) sel.add(o.id); } } else if (e.team === team || !sel.size) sel.add(e.id); } }
  else for (const e of E.values()) if (e.team === team && !e.D.b) { const [x, y] = proj(e.x, e.y + .8, e.z); if (x > x0 && x < x1 && y > y0 && y < y1) sel.add(e.id); }
  ui(); falaSel();
});
addEventListener('contextmenu', e => { if (mode !== 'menu') e.preventDefault(); });
gl.addEventListener('wheel', ev => { ev.preventDefault(); if (fp) return pickGun((want + (ev.deltaY > 0 ? 1 : 3)) % 4); if (mode === 'rts') C.h = clamp(C.h * (1 + Math.sign(ev.deltaY) * .1), 16, 78); }, { passive: false });
const miniMap = $('map'); let mdown = 0;
const mm = ev => { const r = miniMap.getBoundingClientRect(); return [clamp((ev.clientX - r.left - 6) / (r.width - 12), 0, 1) * 2 * HALF - HALF, clamp((ev.clientY - r.top - 6) / (r.height - 12), 0, 1) * 2 * HALF - HALF]; };
miniMap.addEventListener('mousedown', ev => { if (mode !== 'rts') return; const [x, z] = mm(ev); if (ev.button === 2) order(x, z); else if (amove) { order(x, z, null, true); amove = false; } else { mdown = 1; C.x = x; C.z = z; } });
addEventListener('mousemove', ev => { if (mdown && ev.buttons & 1) [C.x, C.z] = mm(ev); else mdown = 0; });

addEventListener('keydown', ev => {
  if (mode === 'menu' || /INPUT/.test(ev.target.tagName)) return; const k = ev.code; if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) ev.preventDefault();
  if (ev.ctrlKey || ev.metaKey || ev.repeat) { if (!ev.repeat) return; } if (ev.repeat) return; keys[k] = 1; if (ended) return; audio();
  if (k === 'F1') { ev.preventDefault(); $('fpk').hidden = !$('fpk').hidden; keyT = 0; return; } if (k === 'KeyM') return $('snd').click(); if (k === 'Tab') return nextUnit();
  if (mode === 'fp') { if (k === 'KeyE' || k === 'Escape') leave(); else if (k === 'KeyV') { third = !third; try { localStorage.setItem('fv-3p', third ? '1' : '0'); } catch (x) {} } else if (k === 'KeyN') { nvOn = !nvOn; click(0, nvOn ? 3200 : 900); if (!(fp.t === 'soldado' && fp.arma === 2)) tip('Visão noturna ' + (nvOn ? 'ligada' : 'desligada') + ': funciona na luneta da Agulha (3)', 2.5); } else if (k === 'KeyQ') squad(); else if (k === 'KeyR') reload = 1; else if (k === 'KeyF') { lampOn = !lampOn; click(0, 1800); } else if (/^Digit[1-4]$/.test(k)) pickGun(k[5] - 1); return; }
  if (k === 'Escape') { if (place || amove) { place = null; amove = false; } else sel.clear(); ui(); }
  else if (k === 'KeyE') { const u = units(); if (u.length) enter(u.find(i => E.get(i).D.army) || u[0]); else if (M && M.h && E.has(M.h)) enter(M.h); else tip('Selecione uma unidade antes de apertar E', 3); }
  else if (k === 'KeyQ') act('amove'); else if (k === 'KeyH') act('stop'); else if (k === 'KeyF') { const b = BASE[team]; C.x = b[0]; C.z = b[1]; }
  else if (/^Key[ZXCVB]$/.test(k)) { const b = $('cmds').querySelectorAll('[data-h]')['ZXCVB'.indexOf(k[3])]; if (b) b.click(); }
  else if (/^Digit[1-9]$/.test(k)) { const g = k[5]; if (ev.shiftKey) { groups[g] = [...sel]; tip('Grupo ' + g + ' salvo', 1.5); } else if (groups[g]) { sel = new Set(groups[g].filter(i => E.has(i))); const e = E.get([...sel][0]); if (e && keys.lg === g && performance.now() - keys.lt < 400) { C.x = e.x; C.z = e.z; } keys.lg = g; keys.lt = performance.now(); ui(); falaSel(); } }
});
addEventListener('keyup', ev => { keys[ev.code] = 0; }); addEventListener('blur', () => { keys = {}; firing = aiming = false; });

// ───────── Missões ─────────
let feitas = []; try { feitas = JSON.parse(localStorage.getItem('fv-missoes') || '[]'); } catch (e) {}
function missionList() { $('miss').innerHTML = MISSOES.map((m, i) => `<button data-m="${i}"><b>${i + 1}. ${m.nome}</b><small>${feitas.includes(i) ? 'Concluída. ' : ''}${m.resumo}</small></button>`).join(''); }
$('miss').onclick = ev => { const b = ev.target.closest('button'); if (b) { audio(); b.blur(); play(+b.dataset.m); } };
function play(i) { start(new LocalNet(1, false, i)); mood(MISSOES[i].hora === 'noite' ? 1 : 0); tip(''); if (MISSOES[i].t) { try { const p = gl.requestPointerLock(); p && p.catch && p.catch(() => {}); } catch (e) {} } }
function missionSnap(m) {
  if (!M || M.n !== m.n) { $('obj').hidden = !m.txt; $('objt').textContent = m.txt; $('objn').textContent = `Objetivo ${Math.min(m.n + 1, m.de)} de ${m.de}`; if (M) { click(0, 1500); click(.12, 2100); } }
  document.body.classList.toggle('solo', !!m.so); $('objc').textContent = m.falta ? `Restam ${m.falta}` : ''; M = m; if (m.so && m.h && m.h !== heroi && E.has(m.h)) { heroi = m.h; enter(m.h); }
}

// ───────── Interface ─────────
let cardKey = '';
function tip(t, s = 4) { $('tip').textContent = t; $('tip').hidden = !t; tipT = t ? s : 0; }
const poor = t => S.ore < DEF[t].cost ? 'Falta minério' : S.gas < (DEF[t].gas || 0) ? 'Falta gás: mande coletores à fumarola verde' : '';
const price = t => `<i class="o">${DEF[t].cost}</i>${DEF[t].gas ? `<i class="g">${DEF[t].gas}</i>` : ''}`;
function act(a, t) {
  const ids = units(), b = bld();
  if (a === 'amove' && ids.length) { amove = true; place = null; tip('Clique no ponto de ataque', 3); falaDe(ids, 's'); } else if (a === 'stop') { net.send({ k: 'stop', ids }); falaDe(ids, 'o'); } else if (a === 'enter') { const i = ids.find(i => E.get(i).D.army) || ids[0]; enter(i); falaDe([i], 'o'); }
  else if (a === 'obra' && b) { const w = [...E.values()].filter(e => e.team === team && e.t === 'coletor').map(e => e.id); if (!w.length) return tip('Você não tem Coletor. Treine um na Central.', 3); net.send({ k: 'obra', id: b.id, ids: w }); const d = i => Math.hypot(E.get(i).x - b.x, E.get(i).z - b.z); fala('coletor', 'c', E.get(w.sort((i, j) => d(i) - d(j))[0])); }
  else if (a === 'build') { if (poor(t)) return tip(poor(t), 2); place = t; amove = false; tip('Clique no terreno para construir. Botão direito cancela.', 3); falaDe(ids, 's'); }
  else if (a === 'train' && b) { if (poor(t)) return tip(poor(t), 2); if (DEF[t].up && S.up[t] + b.x2[0].filter(q => q === t).length >= 3) return tip('Melhoria já está no nível máximo', 2); if (DEF[t].sup && S.s + DEF[t].sup > S.c) return tip('Limite de tropas. Construa mais um prédio para ampliar.', 3); net.send({ k: 'train', id: b.id, t }); fala(t, 't', b); } else if (a === 'cancel' && b) net.send({ k: 'cancel', id: b.id });
}
$('cmds').addEventListener('click', ev => { const b = ev.target.closest('button'); if (b) { audio(); act(b.dataset.a, b.dataset.t); b.blur(); } });
function ui() {
  if (!S) return; $('ore').textContent = S.ore; $('gas').textContent = S.gas; $('sup').textContent = S.s + '/' + S.c; const t = S.t | 0; $('clock').textContent = (t / 60 | 0) + ':' + String(t % 60).padStart(2, '0');
  { const p = S.t % RIO_CICLO, n = Math.ceil(150 - p), al = p >= 150 && p < 196; $('rio').hidden = !!S.m; $('rion').textContent = p < 150 ? 'cheia em ' + (n / 60 | 0) + ':' + String(n % 60).padStart(2, '0') : p < 165 ? 'alarme' : al ? 'cheia' : 'baixando'; $('rion').className = al ? 'low' : ''; }
  if (fp) { const e = E.get(fp.id); if (e) $('hpb').style.width = e.hp / e.D.hp * 100 + '%'; if (S.w) { $('mun').textContent = S.w[2] > 0 ? 'Recarregando' : S.w[1]; $('pen').textContent = S.w[2] > 0 ? '' : '/ ' + (S.w[3] < 0 ? '∞' : S.w[3]); $('mun').className = S.w[1] <= ARMAS[S.w[0]].pente * .25 || !S.w[3] ? 'low' : ''; } $('cdb').style.width = (1 - Math.min(1, S.cd / fp.D.cdt)) * 100 + '%'; return; }
  const L = [...sel].map(i => E.get(i)).filter(Boolean), b = bld(), own = L.length && L[0].team === team, btn = (a, n, s, h, t = '', dis = 0) => `<button data-a="${a}" data-t="${t}" ${h && 'ZXCVB'.includes(h) ? 'data-h' : ''} class="${a === 'enter' ? 'go' : t ? 'pic' : ''}" ${dis ? 'disabled' : ''}>${t ? `<img src="${ICON[team + t]}" alt="">` : ''}<span>${n}<small>${s}</small></span>${t ? `<kbd>${h}</kbd>` : ''}</button>`;
  let pic = '', info = '<b>Nada selecionado</b><span>Clique numa unidade ou arraste para pegar um grupo. F volta à base.</span>', cmds = '';
  if (L.length) {
    if (L.length === 1) { const e = L[0]; pic = ICON[e.team + e.t]; info = `<b>${nome(e.t, e.team)}${own ? '' : ' inimigo'}</b><span>Vida ${Math.max(0, e.hp)} de ${e.D.hp}`; if (e.D.b && e.st < 1) info += `, ${b && !b.x2[2] ? 'obra parada em' : 'em construção'} ${Math.round(e.st * 100)}%`; else if (b && b.x2[0].length) info += `<br>Treinando ${b.x2[0].map(q => nome(q, team)).join(', ')} (${Math.round(b.x2[1] * 100)}%)`; info += '</span>'; }
    else { pic = ICON[L[0].team + L[0].t]; const c = {}; for (const e of L) c[e.t] = (c[e.t] || 0) + 1; info = `<b>${L.length} unidades</b><span>${Object.entries(c).map(([t, n]) => n + '× ' + nome(t, L[0].team)).join(', ')}</span>`; }
    if (own) {
      if (b) { if (b.st >= 1) { cmds = b.D.makes.map((t, i) => btn('train', nome(t, team) + (DEF[t].up ? ' ' + Math.min(3, S.up[t] + 1) : ''), DEF[t].up && S.up[t] >= 3 ? 'nível máximo' : price(t), 'ZXCV'[i], t, b.x2[0].length >= 5 || (DEF[t].up && S.up[t] >= 3))).join(''); if (b.x2[0].length) cmds += btn('cancel', 'Cancelar', 'devolve o custo', ''); } else if (!b.x2[2]) cmds = btn('obra', 'Retomar obra', 'chama o ' + nome('coletor', team) + ' mais próximo', ''); }
      else { const has = t => [...E.values()].some(e => e.team === team && e.t === t && e.st >= 1); cmds = btn('enter', 'Entrar na unidade', 'primeira pessoa (E)', 'E') + btn('amove', 'Atacar', 'área (Q)', 'Q') + btn('stop', 'Parar', '(H)', 'H');
        if (L.every(e => e.t === 'coletor')) cmds += ['quartel', 'fabrica', 'hangar', 'torre', 'central'].map((t, i) => { const r = DEF[t].req, ok = !r || has(r); return btn('build', nome(t, team), ok ? price(t) : 'exige ' + nome(r, team), 'ZXCVB'[i], t, !ok); }).join(''); }
    }
  }
  if (info + cmds !== cardKey) { cardKey = info + cmds; $('info').innerHTML = info; $('pic').hidden = !pic; if (pic) $('pic').src = pic; if ($('cmds').dataset.c !== cmds) { $('cmds').innerHTML = cmds; $('cmds').dataset.c = cmds; } }
}
function finish(win, st) { if (fp) leave(); $('end').hidden = false; const mi = net.missao; $('endt').textContent = mi >= 0 ? 'Missão concluída' : win ? 'Vitória' : 'Derrota'; if (mi >= 0 && win) { if (!feitas.includes(mi)) feitas.push(mi); try { localStorage.setItem('fv-missoes', JSON.stringify(feitas)); } catch (e) {} missionList(); } $('prox').hidden = !(mi >= 0 && mi < MISSOES.length - 1); $('ends').textContent = st ? `${st[team].k} inimigos destruídos, ${st[team].l} perdas` : ''; if (ONLINE) me(); }
$('prox').onclick = () => play(net.missao + 1);
$('again').onclick = $('quit').onclick = () => { if (fp) leave(); start(new LocalNet(1, true)); if (ONLINE) me(); };
$('snd').onclick = () => { muted = !muted; if (muted) calaVoz(); $('snd').textContent = 'Som: ' + (muted ? 'desligado' : 'ligado'); $('snd').blur(); };
$('qual').onclick = () => { auto = 1; seen = 0; quality = (quality + 1) % 3; setQ(); $('qual').blur(); };
function setQ() { $('qual').textContent = 'Gráfico: ' + ['leve', 'médio', 'alto'][quality]; sun.castShadow = quality > 0; for (const k in mats) mats[k].needsUpdate = true; land.mesh.material.needsUpdate = true; bloom.enabled = quality > 0; resize(); }
$('lv').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; level = +b.dataset.l; for (const x of $('lv').children) x.setAttribute('aria-pressed', x === b); };
const btns = () => document.querySelectorAll('#play,#miss button'); btns().forEach(b => b.disabled = true);
FVM.loading.onProgress = (u, a, b) => { $('play').textContent = `Carregando ${a} de ${b}`; }; FVM.loading.onLoad = () => { $('play').textContent = 'Jogar contra o bot'; btns().forEach(b => b.disabled = false); }; FVM.loading.onError = u => console.warn('textura ausente', u);
$('play').onclick = () => { audio(); $('play').blur(); start(new LocalNet(level)); };
const inv = $('inv'), sens = $('sens'), saveOpt = () => { OPT = { sens: +sens.value, inv: inv.checked }; $('sensv').textContent = OPT.sens.toFixed(2).replace('.', ',') + '×'; try { localStorage.setItem('fv-mouse', JSON.stringify(OPT)); } catch (e) {} };
inv.checked = !!OPT.inv; sens.value = OPT.sens; inv.onchange = sens.oninput = saveOpt; saveOpt();
$('touch').hidden = !matchMedia('(pointer:coarse)').matches || matchMedia('(any-pointer:fine)').matches;

// ───────── Conta e partida online (só quando servido pelo servidor do jogo) ─────────
const msg = t => $('msg').textContent = t;
async function api(p, b) { const r = await fetch('/api/' + p, b ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) } : {}); const j = await r.json(); if (!r.ok) throw new Error(j.erro || 'Erro no servidor'); return j; }
async function me() {
  try { const j = await api('me'); $('auth').hidden = !!j.user; $('logged').style.display = j.user ? 'grid' : 'none'; $('logged').hidden = !j.user; if (j.user) $('who').textContent = `${j.user.nome}: ${j.user.v} vitórias, ${j.user.d} derrotas`;
    $('rank').replaceChildren(...j.ranking.map(r => { const l = document.createElement('li'); l.textContent = `${r.nome}: ${r.v} vitórias`; return l; })); } catch (e) { msg(e.message); }
}
async function auth(p) { try { await api(p, { nome: $('user').value, senha: $('pass').value }); $('pass').value = ''; msg(''); me(); } catch (e) { msg(e.message); } }
let wsq = null;
function find() {
  if (wsq) { wsq.onclose = null; wsq.close(); wsq = null; $('find').textContent = 'Jogar online'; return msg(''); } audio();
  const ws = wsq = new WebSocket(location.origin.replace('http', 'ws') + '/ws'); $('find').textContent = 'Cancelar busca'; msg('Conectando');
  const off = t => { wsq = null; $('find').textContent = 'Jogar online'; msg(t); };
  ws.onopen = () => ws.send(JSON.stringify({ k: 'queue', code: $('code').value.trim() }));
  ws.onmessage = ev => { const d = JSON.parse(ev.data); if (d.k === 'wait') msg('Procurando adversário'); else if (d.k === 'start') { off(''); start(new OnlineNet(ws, d.team)); tip(`${d.names[0]} contra ${d.names[1]}`, 4); } else if (d.k === 'snap') { if (net.ws === ws) onSnap(d.s); } else if (d.k === 'info') { mode === 'menu' ? msg(d.t) : tip(d.t, 5); } };
  ws.onclose = () => { if (net.ws === ws) { if (!ended) { start(new LocalNet(1, true)); msg('Conexão perdida. Clique em Jogar online para voltar à partida.'); } } else off('Conexão encerrada'); };
}
if (ONLINE) { $('online').hidden = false; $('auth').onsubmit = e => { e.preventDefault(); auth('login'); }; $('reg').onclick = () => auth('register'); $('logout').onclick = async () => { await api('logout', {}); me(); }; $('find').onclick = find; me(); }

// ───────── Quadro a quadro ─────────
const ov = $('ov'), X = ov.getContext('2d'), mx = miniMap.getContext('2d'), rings = [];
function resize() { W = innerWidth; H = innerHeight; const d = Math.min(devicePixelRatio || 1, [.8, 1.25, 2][quality]) * auto; R.setPixelRatio(d); R.setSize(W, H, false); comp.setPixelRatio(d); comp.setSize(W, H); bloom.setSize(W * d / 2, H * d / 2); fire.m.material.uniforms.h.value = smoke.m.material.uniforms.h.value = H * d; const o = Math.min(devicePixelRatio || 1, 2); ov.width = W * o; ov.height = H * o; X.setTransform(o, 0, 0, o, 0, 0); cam.aspect = W / H; cam.updateProjectionMatrix(); }
addEventListener('resize', resize);
const la = (a, b, t) => { let d = (b - a) % 6.28319; if (d > Math.PI) d -= 6.28319; if (d < -Math.PI) d += 6.28319; return a + d * t; };
let ghost = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, .4, 20), new THREE.MeshBasicMaterial({ transparent: true, opacity: .5 })), gt = null; scene.add(ghost);
let fogAt = 0, dem = 0;
function frame(dt, now) {
  net.update(dt); dem += dt;
  for (const e of E.values()) { // interpolação entre estados recebidos
    const t = clamp((now - e.at) / (net.iv * 1150), 0, 1), [a, b, c, d, g] = e.f, T = e.to; e.x = a + (T[0] - a) * t; e.y = b + (T[1] - b) * t; e.z = c + (T[2] - c) * t; e.yaw = la(d, T[3], t); e.aim = la(g, T[4], t);
    const isMe = fp && fp.id === e.id; if (isMe) { e.x = fp.x; e.y = fp.y; e.z = fp.z; e.yaw = fp.yaw; e.aim = fp.aim; }
    e.m.visible = !(isMe && !tpv); e.a += e.mov ? dt * 11 : 0; const bob = e.mov && e.t === 'soldado' ? Math.abs(Math.sin(e.a)) * .13 : e.D.air ? Math.sin(now / 500 + e.id) * .15 : 0;
    e.alt = e.D.air || e.D.b ? 0 : TER.alt(e.x, e.z); e.m.position.set(e.x, e.y + bob + e.alt, e.z); e.hull.rotation.y = e.yaw;
    if (e.alt < -.3 && e.mov && !calm && Math.random() < .3) smoke.emit({ x: e.x + RN(e.D.r), y: aguaY() + .05, z: e.z + RN(e.D.r), vx: RN(1.6), vy: 1 + Math.random() * 1.4, vz: RN(1.6), l: .5, a: .25, b: e.D.r + .5, c: [.72, .78, .78], o: .45, g: 5 }); // respingo if (e.D.air) { e.hull.rotation.x = (e.pitch || 0) * .8; e.hull.rotation.order = 'YXZ'; } e.kick = Math.max(0, (e.kick || 0) - dt * 4); if (e.tur) { e.tur.rotation.y = e.aim; const b = e.kick * e.kick * .5; e.tur.position.set(Math.sin(e.aim) * b, 0, Math.cos(e.aim) * b); }
    if (e.legs) { const c = e.t === 'cria', sp = c ? 1.7 : e.t === 'bruto' ? .6 : 1; e.legs.forEach((l, i) => { l.rotation.x = e.mov ? Math.sin(e.a * sp + (c ? (i < 2 ? 0 : 2.2) + (i % 2) * .5 : i * Math.PI)) * (c ? .95 : .7) : 0; }); if (c && e.mov) { e.m.position.y += Math.abs(Math.sin(e.a * sp * .5)) * .16; e.hull.rotation.x = Math.sin(e.a * sp) * .09; } else if (c) e.hull.rotation.x = 0; }
    if (e.D.melee && e.kick) { const l = Math.sin(e.kick * Math.PI) * e.D.r * .7; e.m.position.x -= Math.sin(e.yaw) * l; e.m.position.z -= Math.cos(e.yaw) * l; }
    if (0) ; if (e.t === 'soldado' && e.team) e.m.position.y += .12 + Math.sin(now / 420 + e.id) * .07; if (e.t === 'tanque' && e.team) e.hull.position.y = Math.sin(now / 600 + e.id) * .07; if (e.D.air || e.t === 'moto') { const r = la(e.oy === undefined ? e.yaw : e.oy, e.yaw, 1) - (e.oy === undefined ? e.yaw : e.oy); e.oy = e.yaw; e.bk = (e.bk || 0) * .9 + clamp(r / Math.max(dt, .01) * .25, -.7, .7) * .1; e.hull.rotation.z = e.t === 'moto' ? clamp(e.bk, -.45, .45) : e.bk; } // caça e moto inclinam na curva
    if (e.wheels) { const dx = e.x - (e.lx ?? e.x), dz = e.z - (e.lz ?? e.z), s = -Math.sin(e.yaw) * dx - Math.cos(e.yaw) * dz >= 0 ? 1 : -1, d = Math.hypot(dx, dz); for (const w of e.wheels) w.rotation.x -= s * d / w.r; e.lx = e.x; e.lz = e.z; }
    if (e.cr) { e.cr.visible = !!e.st; e.cr.geometry = e.st === 2 ? gasCan : crystal; e.cr.position.set(Math.sin(e.yaw) * .55, 1.95, Math.cos(e.yaw) * .55); } if (e.D.b) e.m.position.y = -(1 - e.st) * e.D.r * 1.5; if (e.spin) e.spin.rotation.y += dt * (e.team ? .25 : .8);
  }
  if ((amb += dt) > .07) { // ambiente: poeira, propulsores, dano, obras e gás
    amb = 0; for (const e of E.values()) { if (Math.abs(e.x - cam.position.x) > 90 || Math.abs(e.z - cam.position.z) > 110) continue; const s = Math.sin(e.yaw), c = Math.cos(e.yaw), me = fp && fp.id === e.id && !tpv;
      if (e.t === 'caca' && !me) for (const q of [-.62, .62]) fire.emit({ x: e.x + s * 2.3 + c * q, y: e.y, z: e.z + c * 2.3 - s * q, vx: s * 4, vz: c * 4, l: .25, a: .55, b: .15, c: e.team ? LAVA[0] : TEAL[0], d: e.team ? LAVA[1] : TEAL[1], o: .7 });
      else if (e.mov && (e.t === 'tanque' || e.t === 'coletor' || e.t === 'moto') && !me) puff(e.x + s * (e.t === 'moto' ? 1 : 2), .3, e.z + c * (e.t === 'moto' ? 1 : 2), e.t === 'tanque' ? 1.1 : e.t === 'moto' ? .5 : .6, DUST, 1.3, .4);
      if (e.team && !e.D.b && Math.random() < .3 && !me) fire.emit({ x: e.x + RN(1), y: e.y + 1.2, z: e.z + RN(1), vy: 1.2, l: .9, a: .12, b: .04, c: LAVA[0], d: LAVA[1] });
      if (e.D.b && e.st < 1) sparks(e.x + RN(e.D.r * 1.6), 1 + Math.random() * 2, e.z + RN(e.D.r * 1.6), 3, 5, HOT); else if (e.hp < e.D.hp * .5 && Math.random() < .6 && !me) { puff(e.x + RN(e.D.r), e.y + 1.5 + (e.D.b ? e.D.r * .5 : 0), e.z + RN(e.D.r), e.D.b ? 1.8 : .8, SMK, 2, .7); if (e.D.b) fire.emit({ x: e.x + RN(e.D.r), y: 2 + Math.random() * 2, z: e.z + RN(e.D.r), vy: 2, l: .6, a: 1.3, b: .4, c: HOT[0], d: HOT[1] }); }
      if (e.t === 'fabrica' && e.st >= 1 && Math.random() < .35) puff(e.x - 2.3, 6.3, e.z + 2.6, 1, e.team ? SMK : [.22, .2, .19], 2.6, .35); }
    NODES.forEach((n, i) => { if (n[3] && nodeMeshes[i].visible && Math.random() < .4) puff(n[0], .9, n[1], 1, [.10, .30, .09], 2.4, .4); });
    if (fp && Math.random() < .8) smoke.emit({ x: cam.position.x + RN(40), y: Math.random() * 6, z: cam.position.z + RN(40), vx: 2.5, vy: .1, vz: .8, l: 3, a: .05, b: .05, c: [.8, .55, .35], o: .6 });
  }
  if (mode === 'rts') {
    const v = C.h * 1.15 * dt; let a = 0, b = 0; if (keys.KeyA || keys.ArrowLeft) a--; if (keys.KeyD || keys.ArrowRight) a++; if (keys.KeyW || keys.ArrowUp) b--; if (keys.KeyS || keys.ArrowDown) b++;
    if (mouse.in && !drag && document.hasFocus()) { if (mouse.x < 6) a--; if (mouse.x > W - 7) a++; if (mouse.y < 4) b--; if (mouse.y > H - 5) b++; } C.x = clamp(C.x + a * v, 2 - HALF, HALF - 2); C.z = clamp(C.z + b * v, 4 - HALF, HALF);
  }
  let pos, q = new THREE.Quaternion(), fov = 50;
  if (fp) {
    const inp = { f: (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0), s: (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0), up: (keys.Space ? 1 : 0) - (keys.KeyC ? 1 : 0), run: !!(keys.ShiftLeft || keys.ShiftRight), yaw: yaw + recY, pitch: pitch + recP, fire: firing, mira: zoom > .6 };
    if (!document.pointerLockElement) { if (mouse.x < 30) yaw += 1.6 * dt; if (mouse.x > W - 30) yaw -= 1.6 * dt; } // sem captura do mouse, a borda gira a visão
    driveStep(fp, inp, dt, solids); const e = E.get(fp.id);
    if (e && now - fp.born > 250) { const dx = e.to[0] - fp.x, dy = fp.t === 'soldado' && Math.abs(e.to[1] - fp.y) < 3 ? 0 : e.to[1] - fp.y, dz = e.to[2] - fp.z, d = Math.hypot(dx, dy, dz), k = d > 6 ? 1 : Math.min(1, 2.5 * dt); fp.x += dx * k; fp.y += dy * k; fp.z += dz * k; if (d > 6) fp.yaw = e.to[3]; if (fp.t === 'tanque' || fp.t === 'moto') fp.yaw = la(fp.yaw, e.to[3], k); }
    if (now - lastDrive > 45) { lastDrive = now; net.send({ k: 'drive', ...inp, w: want, rec: reload }); reload = 0; }
    recP *= Math.exp(-7 * dt); recY *= Math.exp(-7 * dt); bloomC *= Math.exp(-6 * dt); crit = Math.max(0, crit - dt); const canAim = fp.t === 'soldado' && aiming && !fp.rl && !inp.run; zoom += ((canAim || (aiming && fp.t === 'tanque') ? 1 : 0) - zoom) * Math.min(1, dt * 13); fp.sw = Math.max(0, (fp.sw || 0) - dt * 4.5);
    const mv = inp.f || inp.s, wb = mv && !calm ? Math.sin(now / (inp.run ? 75 : 105)) : 0; q.setFromEuler(EU.set(pitch + recP, yaw + recY, fp.D.air ? -inp.s * .06 : fp.t === 'moto' ? clamp(la(0, yaw - fp.yaw, 1), -1, 1) * .14 * Math.min(1, Math.abs(fp.v || 0) / 10) : 0, 'YXZ')); /* a moto inclina a visão na curva */ fp.ah = fp.ah === undefined ? TER.alt(fp.x, fp.z) : fp.ah + (TER.alt(fp.x, fp.z) - fp.ah) * Math.min(1, dt * 10); pos = V(fp.x, fp.y + fp.ah + fp.D.eye + (fp.t === 'soldado' ? wb * .05 : 0), fp.z); fov = 74 - zoom * (fp.arma === 2 && fp.t === 'soldado' ? 54 : 24) + (fp.t === 'moto' ? Math.min(9, Math.abs(fp.v || 0) * .45) : 0); // velocidade abre o campo de visão
    // Terceira pessoa: atrás do ombro do soldado; ao mirar volta à primeira pessoa; a câmera não atravessa rochas e prédios
    tpk += ((third && !(fp.t === 'soldado' && zoom > .5) ? 1 : 0) - tpk) * (calm ? 1 : Math.min(1, dt * 12)); tpv = tpk > .35;
    if (tpk > .01) { const sol = fp.t === 'soldado', mo = fp.t === 'moto', d = V(sol ? .55 : 0, sol ? .75 : mo ? 1.3 : 2.2, sol ? 3.6 : mo ? 5.5 : 9).applyQuaternion(q), L = d.length(); d.divideScalar(L); pos.addScaledVector(d, camRoom(pos, d, L) * tpk); pos.y = Math.max(.6, pos.y); }
    nvK += ((nvOn && fp.t === 'soldado' && fp.arma === 2 && zoom > .85 ? 1 : 0) - nvK) * Math.min(1, dt * 14);
    if (firing && fp.t === 'soldado' && S && S.w && !S.w[1] && !S.w[2] && !S.w[3] && now - dryT > 380) { dryT = now; click(0, 2700); tip('Sem munição. Pegue uma caixa amarela ou volte à base.', 2.5); }
    if (shake > 0 && !calm) pos.add(V((Math.random() - .5) * shake * .3, (Math.random() - .5) * shake * .3, 0));
    if (fp.t === 'soldado') { // mira, balanço, coice e recarga da arma
      const R0 = ARMAS[fp.arma].rec, k = fp.rl ? clamp(1 - fp.rt / R0, 0, 1) : 0, rl = fp.rl ? Math.sin(Math.min(1, k * 3) * Math.PI / 2) * Math.min(1, (1 - k) * 5) : 0, run = inp.run && mv ? 1 : 0; fp.run = (fp.run || 0) + (run - (fp.run || 0)) * Math.min(1, dt * 8); const z = zoom, sw = fp.sw;
      view.position.set(-.11 * z + wb * .006 * (1 - z * .8), (DY - SIGHT[fp.arma]) * z + Math.abs(wb) * .007 * (1 - z * .8) - rl * .07 - sw * .18 - fp.run * .05 + Math.sin(now / 900) * .0015, kick * .045 - z * .03 + fp.run * .02); view.rotation.set(kick * .05 * (1 - z * .6) - rl * .28 - sw * .6 - fp.run * .18, fp.run * .5 + rl * .18, rl * .5 + wb * .006);
      if (mv && Math.floor(now / (inp.run ? 280 : 380)) !== fp.st) { fp.st = Math.floor(now / (inp.run ? 280 : 380)); sound('step', cam.position); }
    } else { view.rotation.set(0, 0, 0); view.position.set(wb * .012, 0, kick * (fp.t === 'tanque' ? .5 : .12)); } kick = Math.max(0, kick - dt * 6); shake = Math.max(0, shake - dt * 2); view.visible = !tpv && !(fp.t === 'soldado' && fp.arma === 2 && zoom > .85) && !(trans && trans.t < trans.d * .8);
  lamp.intensity = night && lampOn ? 7 : 0;
  } else if (mode === 'menu') { const a = calm ? -.7 : -.7 + Math.sin(dem * .08) * .45; const w = W > 900 ? 12 : 0, tx = MENU[0] - Math.sin(a) * w, tz = MENU[1] + Math.cos(a) * w; pos = V(tx + Math.cos(a) * 38, 12, tz + Math.sin(a) * 40); q.setFromRotationMatrix(M4.lookAt(pos, V(tx, 3, tz), V(0, 1, 0))); }
  else { pos = V(C.x, C.h, C.z + C.h * .62); q.setFromRotationMatrix(M4.lookAt(pos, V(C.x, 0, C.z), V(0, 1, 0))); }
  if (!fp) { lamp.intensity = 0; tpk = nvK = 0; tpv = false; } motor();
  for (const c of CR.values()) { c.rotation.y += dt * .8; c.position.y = .42 + Math.sin(now / 420 + c.n) * .07; }
  if (trans) { trans.t += dt; const k = clamp(trans.t / trans.d, 0, 1), s = k * k * (3 - 2 * k); cam.position.lerpVectors(trans.p, pos, s); cam.quaternion.copy(trans.q).slerp(q, s); cam.fov += (fov - cam.fov) * s; if (k >= 1) trans = null; } else { cam.position.copy(pos); cam.quaternion.copy(q); cam.fov = fov; }
  cam.updateProjectionMatrix(); cam.updateMatrixWorld(); posVoz(); cenario(dt, now); scene.fog.near = fp ? 30 : 90; scene.fog.far = fp ? 330 : 420; sky.position.copy(cam.position);
  const sx = fp ? fp.x : mode === 'menu' ? MENU[0] : C.x, sz = fp ? fp.z : mode === 'menu' ? MENU[1] : C.z, sr = fp ? 45 : mode === 'menu' ? 70 : Math.min(85, C.h * 1.25 + 8), sh = sun.shadow.camera;
  sun.position.copy(FVM.SUN).multiplyScalar(130).add(V(sx, 0, sz)); sun.target.position.set(sx, 0, sz); if (sh.right !== sr) { sh.left = sh.bottom = -sr; sh.right = sh.top = sr; sh.near = 5; sh.far = 290; sh.updateProjectionMatrix(); }
  fx = fx.filter(f => { f.t += dt; if (f.t >= f.life) { scene.remove(f.m); if (f.line) { const p = f.end; sparks(p.x, p.y, p.z, f.big ? 0 : 5, 7, f.pal); if (f.big) boom(p.x, p.y, p.z, .75, f.pal); else { fire.emit({ x: p.x, y: p.y, z: p.z, l: .12, a: .4, b: 1, c: f.pal[0], d: f.pal[1] }); if (p.y < .2) puff(p.x, .2, p.z, .5, DUST, .7, .5); } } return false; }
    if (f.deb) { const p = f.m.position; f.vel.y -= f.g * dt; if (p.y < .12 && f.vel.y < 0) { p.y = .12; f.vel.set(f.vel.x * .35, -f.vel.y * .25, f.vel.z * .35); f.spin *= .4; } f.m.rotation.x += f.spin * dt; f.m.rotation.z += f.spin * .6 * dt; if (p.y > .4 && Math.random() < .3) { if (f.k) fire.emit({ x: p.x, y: p.y, z: p.z, l: .5, a: .25, b: .05, c: LAVA[0], d: LAVA[1] }); else puff(p.x, p.y, p.z, .3, SMK, 1, .45); } if (f.t > f.life - 2.5) p.y -= dt * .25; }
    if (f.vel) f.m.position.addScaledVector(f.vel, dt); if (f.grow) f.m.scale.setScalar(Math.max(.01, f.s + f.grow * f.t)); return true; });
  fire.step(dt); smoke.step(dt); for (const l of flashes) l.intensity *= Math.exp(-11 * dt);
  // anéis de seleção e fantasma de construção
  let i = 0; if (mode === 'rts') for (const id of sel) { const e = E.get(id); if (!e) continue; const r = rings[i] || (rings[i] = scene.add(new THREE.Mesh(ringG, fm('#fff1da', 1.5))) && scene.children[scene.children.length - 1]); r.visible = true; r.material = fm(e.team === team ? '#7dfff6' : '#ff5a3c', 1.6); r.rotation.x = -Math.PI / 2; r.position.set(e.x, .16, e.z); r.scale.setScalar(e.D.r * 1.35 + .35); i++; } for (; i < rings.length; i++) rings[i].visible = false;
  ghost.visible = !!place && mode === 'rts'; if (ghost.visible) { const p = ground(mouse.x, mouse.y); ghost.position.set(p.x, .3, p.z); ghost.scale.set(DEF[place].r, 1, DEF[place].r); ghost.material.color.set(okPlace(place, p.x, p.z) ? '#8ff0c8' : '#ff5a3c'); gl.style.cursor = 'none'; } else gl.style.cursor = amove ? 'crosshair' : '';
  rio(dt);
  if (!calm) for (const [x, z, r] of POCAS) { if (Math.hypot(x - cam.position.x, z - cam.position.z) > 170) continue; if (Math.random() < .5) { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * r; fire.emit({ x: x + Math.cos(a) * d, y: -.1, z: z + Math.sin(a) * d, vx: RN(1), vy: 1.5 + Math.random() * 3, vz: RN(1), l: .6 + Math.random() * .9, a: .14, b: .03, c: [6, 2.2, .3], d: [2.5, .4, .05], g: 1.5, f: .5 }); } if (Math.random() < .07) puff(x + RN(r), .3, z + RN(r), 1.4, [.07, .05, .045], 3.5, .35); }
  if (mode !== 'menu' && S && now - fogAt > 160) { fogAt = now; drawFog(); drawMap(); } fogM.visible = mode === 'rts';
  if (keyT > 0 && (keyT -= dt) <= 0) $('fpk').hidden = true;
  if (tipT > 0 && (tipT -= dt) <= 0) $('tip').hidden = true;
  hud(now, dt); hurtV = Math.max(0, hurtV - dt * 2.2); FVM.U.uT.value = now / 1000 % 1000; grade.uniforms.uT.value = now % 1000 / 1000; grade.uniforms.hurt.value = fp ? hurtV * .6 : 0; grade.uniforms.nv.value = nvK; comp.render();
}
// Rio: nível suavizado para o shader, aviso de cheia com sirene
function rio(dt) {
  const calmo = !S || !!S.m, alvo = calmo ? 0 : rioNivel(S.t, false); lvS += (alvo - lvS) * Math.min(1, dt * 2.5); TER.nivel(lvS);
  const p = S ? S.t % RIO_CICLO : 0, fase = calmo ? 0 : p < 150 ? 0 : p < 165 ? 1 : p < 196 ? 2 : 0;
  if (fase !== faseRio) { if (mode !== 'menu') { if (fase === 1) { tip('Alarme de cheia: o rio vai encher. Tire as tropas do leito ou atravesse pelas pontes.', 6); sirene(); } else if (fase === 2) tip('Cheia! Quem ficar no leito se afoga.', 4); else if (faseRio === 2) tip('O rio baixou. Dá para atravessar de novo.', 3); } faseRio = fase; }
}
function sirene() { if (!AC || muted) return; const t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain(); o.type = 'triangle'; for (let i = 0; i < 3; i++) { o.frequency.setValueAtTime(480, t + i * 1.1); o.frequency.linearRampToValueAtTime(820, t + i * 1.1 + .55); o.frequency.linearRampToValueAtTime(480, t + i * 1.1 + 1.1); } g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.05, t + .25); g.gain.setValueAtTime(.05, t + 3); g.gain.linearRampToValueAtTime(0, t + 3.3); o.connect(g).connect(AC.destination); o.start(t); o.stop(t + 3.4); }
function drawFog() {
  fogX.globalCompositeOperation = 'source-over'; fogX.clearRect(0, 0, FOGN, FOGN); fogX.fillStyle = 'rgba(4,14,18,.62)'; fogX.fillRect(0, 0, FOGN, FOGN); fogX.globalCompositeOperation = 'destination-out'; const fk = FOGN / (2 * HALF);
  for (const e of E.values()) if (e.team === team) { const x = (e.x + HALF) * fk, y = (e.z + HALF) * fk, r = e.D.vis * fk, g = fogX.createRadialGradient(x, y, r * .82, x, y, r); g.addColorStop(0, '#000'); g.addColorStop(1, '#0000'); fogX.fillStyle = g; fogX.fillRect(x - r, y - r, r * 2, r * 2); } fogT.needsUpdate = true;
}
function drawMap() {
  const k = 184 / (2 * HALF), p = v => (v + HALF) * k, c = (x, z, r, f) => { mx.fillStyle = f; mx.beginPath(); mx.arc(p(x), p(z), r, 0, 7); mx.fill(); }; mx.fillStyle = '#8a5638'; mx.fillRect(0, 0, 184, 184);
  mx.lineCap = mx.lineJoin = 'round'; mx.strokeStyle = lvS > .5 ? '#5f9296' : '#2f6468'; mx.lineWidth = Math.max(3, 2 * rioLargura(lvS) * k); mx.beginPath(); RIO.forEach(([x, z], i) => mx[i ? 'lineTo' : 'moveTo'](p(x), p(z))); mx.stroke();
  for (const l of LAGOS) c(l[0], l[1], l[2] * k, '#2f6468'); for (const l of POCAS) c(l[0], l[1], l[2] * k, '#ff6a20');
  mx.strokeStyle = '#e0d2b0'; mx.lineWidth = 3.5; for (const b of PONTES) { mx.beginPath(); mx.moveTo(p(b.x - b.tz * b.L), p(b.z + b.tx * b.L)); mx.lineTo(p(b.x + b.tz * b.L), p(b.z - b.tx * b.L)); mx.stroke(); }
  for (const r of ROCKS) c(r[0], r[1], r[2] * k, '#3f2721'); NODES.forEach((n, i) => S.n[i] > 0 && c(n[0], n[1], 2.2, n[3] ? '#7dff7a' : '#9fefff')); mx.drawImage(fogC, 0, 0, 184, 184);
  for (const c of CR.values()) { mx.fillStyle = c.k ? '#ffd77a' : '#8dff8a'; mx.fillRect(p(c.position.x) - 2, p(c.position.z) - 2, 4, 4); }
  for (const e of E.values()) { mx.fillStyle = e.team === team ? TEAM[team] : TEAM[e.team]; if (e.D.b) { const s = e.D.r * k * 1.6; mx.fillRect(p(e.x) - s / 2, p(e.z) - s / 2, s, s); } else c(e.x, e.z, e.t === 'soldado' || e.t === 'coletor' ? 2 : 3, mx.fillStyle); }
  mx.strokeStyle = '#fff1da'; mx.lineWidth = 1.5; mx.beginPath(); if (fp) { mx.moveTo(p(fp.x), p(fp.z)); for (const a of [-.6, .6]) { mx.lineTo(p(fp.x - Math.sin(yaw + a) * 22), p(fp.z - Math.cos(yaw + a) * 22)); } mx.closePath(); } else [[0, 0], [W, 0], [W, H], [0, H]].forEach(([x, y], i) => { const g = ground(x, y); mx[i ? 'lineTo' : 'moveTo'](p(g.x), p(g.z)); }), mx.closePath(); mx.stroke();
}
function hud(now, dt) {
  X.clearRect(0, 0, W, H); if (mode === 'menu') return;
  for (const e of E.values()) {
    if (fp && e.id === fp.id) continue; const s = sel.has(e.id) && !fp, hurt = e.hp < e.D.hp && (now - (e.hitAt || 0) < 4000 || e.D.b); if (!s && !hurt) continue; if (fp && Math.hypot(e.x - fp.x, e.z - fp.z) > 70) continue;
    const [x, y, z] = proj(e.x, e.y + (e.D.b ? e.D.r * 1.5 : { soldado: 2.4, cria: 1.7, bruto: 4.8, moto: 2.3 }[e.t] || 3), e.z); if (z > 1 || x < -50 || x > W + 50) continue; const w = e.D.b ? 60 : e.t === 'tanque' ? 36 : 26; X.fillStyle = '#061417'; X.fillRect(x - w / 2 - 1, y - 1, w + 2, 6); X.fillStyle = e.team === team ? '#3fd6ce' : '#ff5a3c'; X.fillRect(x - w / 2, y, w * clamp(e.hp / e.D.hp, 0, 1), 4);
  }
  if (drag && !drag.pan) { X.strokeStyle = '#fff1da'; X.lineWidth = 1.5; X.fillStyle = 'rgba(255,241,218,.14)'; const a = [drag.x, drag.y, mouse.x - drag.x, mouse.y - drag.y]; X.fillRect(...a); X.strokeRect(...a); }
  if (fp) {
    const x = W / 2, y = H / 2, sol = fp.t === 'soldado', esc = sol && fp.arma === 2 && zoom > .85; hitT = Math.max(0, hitT - dt);
    if (esc) { const q = Math.min(W, H) * .42; X.fillStyle = '#020405'; X.beginPath(); X.rect(0, 0, W, H); X.arc(x, y, q, 0, 6.3, true); X.fill(); X.strokeStyle = '#0a0d0e'; X.lineWidth = 2; X.beginPath(); X.moveTo(x - q, y); X.lineTo(x - 14, y); X.moveTo(x + 14, y); X.lineTo(x + q, y); X.moveTo(x, y - q); X.lineTo(x, y - 14); X.moveTo(x, y + 14); X.lineTo(x, y + q); X.stroke(); X.fillStyle = '#ff4a2c'; X.beginPath(); X.arc(x, y, 1.8, 0, 7); X.fill(); X.font = '600 15px "Saira Condensed",sans-serif'; X.textAlign = 'center'; X.fillStyle = nvOn ? '#8dff8a' : '#a9c3c3'; X.fillText('N  visão noturna: ' + (nvOn ? 'ligada' : 'desligada'), x, y + q - 18); }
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
missionList(); portraits(); resize(); setQ(); start(new LocalNet(1, true)); for (let i = 0; i < 1500; i++) net.S.step(.05); net.S.ev = []; // a abertura já mostra uma batalha em andamento
if (net.S.over) start(new LocalNet(1, true));
let last = performance.now(), run = true;
function loop(now) { if (!run) return; requestAnimationFrame(loop); const dt = clamp((now - last) / 1000, 0, .1); last = now; frame(dt, now);
  // Ajuste automático: se o quadro demora, reduz a resolução e depois o nível gráfico
  if (++seen > 40 && !document.hidden) { slow = slow * .96 + dt * 1000 * .04; if (slow > 27) { seen = 0; slow = 16; if (auto > .62) { auto *= .84; resize(); } else if (quality > 0) { quality--; auto = .85; setQ(); } } } }
requestAnimationFrame(loop);
// Gancho para testes automatizados
window.__fv = { R, scene, stop() { run = false; }, tick(n = 1, dt = .05) { for (let i = 0; i < n; i++) frame(dt, performance.now()); }, enter, leave, get s() { return { mode, fp, S, sel, E, C, net }; }, look(a, b) { yaw = a; pitch = b; }, fire(v) { firing = v; }, key(k, v) { keys[k] = v; } };
}
