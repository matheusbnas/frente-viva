/* Frente Viva: esqueletos e movimento das unidades.
   Os modelos chegam em repouso; aqui cada vértice é ligado aos ossos pela posição, uma vez só, quando a facção carrega.
   As pernas usam cinemática inversa de dois ossos: o pé fica plantado no chão enquanto o corpo passa por cima dele. */
(function (root) {
'use strict';
const { GEO, mats } = FVM, T = THREE, PI = Math.PI, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, fr = x => x - Math.floor(x), sin = Math.sin, cos = Math.cos;
const HUM = { soldado: 1, medico: 1, atirador: 1, incendiario: 1, guardiao: 1, granadeiro: 1 };

// ── Pernas: h quadril, k joelho, f pé, r grossura, o fase ──
const lados = f => [-1, 1].flatMap(f), radial = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const pata = (a, R, h, g, o) => { const x = -sin(a), z = -cos(a); return { h: [x * R * .22, h * .95, z * R * .22], k: [x * R, h * .9, z * R], f: [x * R * 1.08, 0, z * R * 1.08], r: g * 1.05, o, duro: 1 }; }; // laje de pedra do Basalto
const fina = (a, o) => ({ q: [.5, .8], h: [sin(a) * .15, 1.3, cos(a) * .2 + .1], k: [sin(a) * .55, 1.93, cos(a) * .5 + .1], f: [sin(a) * .95, .01, cos(a) * .9 + .1], r: .1, o });
const CRIA = k => [[-.24, -.34, 0], [.24, -.34, .12], [-.26, .38, .5], [.26, .38, .62]].map(([x, z, o]) => ({ h: [x, .82, z], k: [x, k === 3 ? .47 : .49, z + (k === 3 ? .03 : .1)], f: [x, .06, z - .07], r: .2, o, peca: 'cria_perna' }));
const humanas = () => lados(q => [{ h: [q * .1, .9, 0], k: [q * .1, .48, 0], f: [q * .1, .067, .075], r: .2, o: q < 0 ? 0 : .5, humana: 1 }]);
const gigante = () => lados(q => [{ h: [q * .7, 1.4, 0], k: [q * .7, .72, -.1], f: [q * .7, .04, 0], r: .8, o: q < 0 ? 0 : .5, peca: 'bruto_perna' }]);
// passo: distância que o pé cobre no chão; no: fração do ciclo no chão; sobe: altura do pé no ar; max: ciclos por segundo
const elipse = (cx, cy, cz, a, b, c, rz = 0) => { const s = sin(rz), k = cos(rz); return (x, y, z) => { x -= cx; y -= cy; z -= cz; const u = x * k + y * s, v = y * k - x * s; return (u / a) ** 2 + (v / b) ** 2 + (z / c) ** 2 < 1; }; };
const aro = (cy, R, g, rx = 0, ry = 0, cz = 0) => { const n = V(0, 0, 1).applyEuler(new T.Euler(rx, ry, 0)); return (x, y, z) => { y -= cy; z -= cz; const h = x * n.x + y * n.y + z * n.z, d = Math.sqrt(Math.max(0, x * x + y * y + z * z - h * h)); return Math.hypot(h, d - R) < g; }; };
const gira = (eixo, v, extra) => (b, e, c) => { b.rotation[eixo] = c.s * v + e.id * 1.7; if (extra) extra(b, e, c); };
// Lâminas da Auréola: abrem quando atira, ondulam no ar, recolhem quando corre
const lamina = (q, i, cy, cz, L, e0, G, a = 1) => { const r = [.55, 0, -.55][i] * (a === 1 ? .909 : 1), y = cy + r * (a === 1 ? .25 : .7); return { x: 0, y, z: cz, t: (() => { const f1 = elipse(q * L * cos(r), y + L * sin(r), cz, e0, G, G * 2.4, q * r), f2 = elipse(q * L * 1.5 * cos(r), y + L * 1.5 * sin(r), cz, e0 * .5, G, G * 2, q * r); return (x, yy, z) => f1(x, yy, z) || f2(x, yy, z); })(),
  a: (b, e, c) => { const w = sin(c.s * 2.1 + i * .9 + e.id) * .08; b.rotation.z = q * (w + c.tiro * .22 * (1 - i) - c.amt * .16 * (1 - i)); b.rotation.y = q * (-c.amt * .42 - c.tiro * .2 + w * .7); b.position.x = q * c.tiro * .1; } }; };

const ESQ = {
  soldado: [{ hum: 1 },
    { cy: .95, passo: .52, no: .66, sobe: .2, max: 2.6, pernas: radial(3, i => pata([0, 2.1, 4.2][i] + PI, .62, .8, .2, i / 3)), partes: [{ x: 0, y: 1.5, z: .1, t: (x, y) => y > 1.5, a: (b, e, c) => { b.rotation.y = c.mira * .8 + sin(c.s * .8 + e.id) * .1; b.position.y = 1.5 + sin(c.s * 1.6 + e.id) * .035 + c.tiro * .05; const k = 1 + c.tiro * .1; b.scale.set(k, 1, k); } }, { x: 0, y: 1.02, z: -.2, t: (x, y, z) => z < -.3 && y > .88 && y < 1.16 && Math.abs(x) < .16, a: (b, e, c) => { b.position.z = -.2 + c.tiro * .16; } }] },
    { cy: .7, passo: .5, no: .55, sobe: .17, max: 3.4, pernas: lados(q => [-.12, .3, .75].map((z, i) => ({ h: [q * .15, .6, z], k: [q * .5, .9, z - .05], f: [q * .68, .02, z - .16], r: .1, o: (i + (q < 0 ? 0 : 1)) % 2 * .5 }))), partes: [{ x: 0, y: 1.0, z: -.36, t: (x, y, z) => z < -.18 && y > .95 ? sst(.95, 1.15, y) : 0, a: (b, e, c) => { b.rotation.x = sin(c.s * 1.7 + e.id) * .06 - c.tiro * .3 - c.amt * .1; b.rotation.y = c.mira * .7 + sin(c.s * 1.1 + e.id) * .08; const k = 1 + sin(c.s * 2.3 + e.id) * .03 + c.tiro * .22; b.scale.set(k, k, 1); } }] },
    { cy: 1.35, voa: 1, partes: [{ x: 0, y: 1.35, z: 0, t: aro(1.35, .42, .036, .5), a: gira('y', 1.3) }, { x: 0, y: 1.35, z: 0, t: aro(1.35, .36, .024, -.7, .5), a: gira('x', -1.7) }, { x: 0, y: 1.35, z: 0, t: aro(1.35, .5, .03, PI * .4), a: gira('z', .9) }, ...lados(q => [0, 1, 2].map(i => lamina(q, i, 1.35, .06, .62, .36, .075)))] }],
  medico: [{ hum: 1 },
    { cy: 1.3, voa: 1, partes: [{ x: 0, y: 1.3, z: 0, t: (x, y, z) => Math.hypot(x, z) > .44 && y > .95 && y < 1.65, a: gira('y', .7, (b, e, c) => { b.position.y = 1.3 + sin(c.s * 1.3 + e.id) * .06; const k = 1 + c.agir * .25; b.scale.set(k, 1, k); }) }, { x: 0, y: .5, z: 0, t: (x, y) => y < .59, a: gira('y', -1.6, (b, e, c) => { b.position.y = .5 + sin(c.s * 2 + e.id) * .05; }) }] },
    { cy: 1.4, voa: 1, tentaculos: 1, pernas: radial(9, i => { const a = i / 9 * 2 * PI, R = i % 3 ? .42 : .2, h = i % 3 ? .55 : .25, x = sin(a), z = cos(a); return { h: [x * R, 1.42, z * R], k: [x * (R + .02), .92, z * (R + .02)], f: [x * (R + .06), h - .03, z * (R + .06)], r: .085, o: i / 9 }; }), partes: [{ x: 0, y: 1.5, z: 0, t: (x, y, z) => Math.hypot(x, z) > .25 && y > 1.36 ? sst(.25, .6, Math.hypot(x, z)) : 0, a: (b, e, c) => { const p = sin(c.s * 2.4 + e.id), k = 1 + p * .06 + c.agir * .12; b.scale.set(k, 1 - p * .1, k); b.position.y = 1.5 - p * .02; } }] },
    { cy: 1.3, voa: 1, partes: [{ x: 0, y: .72, z: 0, t: (x, y, z) => y < .9 && Math.hypot(x, z) > .5, a: gira('y', 1.1, (b, e, c) => { b.position.y = .72 + sin(c.s * 1.9 + e.id) * .05 - c.agir * .08; const k = 1 + c.agir * .3; b.scale.set(k, 1, k); }) }, { x: 0, y: 1.45, z: 0, t: aro(1.45, .42, .024, PI / 2 + .25), a: gira('y', -1.4) }, { x: 0, y: 1.95, z: 0, t: (x, y) => y > 1.85, a: gira('y', .9) }] }],
  atirador: [{ hum: 1 },
    { cy: 1.05, passo: .6, no: .62, sobe: .24, max: 2.4, pernas: radial(4, i => pata([.75, 2.4, 3.9, 5.5][i], .75, .95, .17, i % 2 * .5)), partes: [{ x: 0, y: 1.34, z: -.1, t: (x, y, z) => z < -.12 && y > 1.12 && Math.abs(x) < .22, a: (b, e, c) => { b.position.z = -.1 + c.tiro * .34; b.rotation.x = -c.tiro * .07; } }] },
    { cy: 1.32, passo: .78, no: .68, sobe: .34, max: 2.2, pernas: [.3, 2.4, 3.9].map((a, i) => fina(a, i / 3)), partes: [{ x: 0, y: 1.32, z: .45, t: (x, y, z) => z > .42 && Math.abs(x) < .14 && y > 1.2 ? sst(.42, .6, z) : 0, a: (b, e, c) => { b.rotation.x = sin(c.s * 1.8 + e.id) * .12 + c.tiro * .5; b.rotation.y = sin(c.s * 1.1 + e.id) * .16; } }, { x: 0, y: 1.24, z: 0, t: (x, y, z) => z < -.42 && Math.abs(x) < .17, a: (b, e, c) => { b.position.z = c.tiro * .3; } }] },
    { cy: 1.4, voa: 1, partes: [{ x: 0, y: 1.4, z: 0, t: (x, y, z) => { const r = Math.hypot(x, y - 1.4); return r > .52 && z > -.08; }, a: gira('z', .8, (b, e, c) => { const k = 1 + c.tiro * .3; b.scale.set(k, k, 1); }) }, ...[-.5, -.95, -1.4].map((z, i) => ({ x: 0, y: 1.4, z, t: (x, y, zz) => Math.abs(zz - z) < .06 && Math.hypot(x, y - 1.4) > .035, a: (b, e, c) => { b.position.z = z + c.tiro * (.3 - i * .06); const k = 1 + c.tiro * .5; b.scale.set(k, k, 1); } }))] }],
  incendiario: [{ hum: 1 },
    { cy: .95, passo: .42, no: .62, sobe: .16, max: 2.8, pernas: radial(4, i => pata([.8, 2.35, 3.93, 5.48][i], .72, .55, .26, i % 2 * .5)), partes: [{ x: 0, y: 1.0, z: .1, t: (x, y) => y > 1.22, a: (b, e, c) => { b.rotation.x = -c.tiro * .12 + sin(c.s * 1.4 + e.id) * .02; b.position.y = 1 + c.tiro * .07; } }] },
    { cy: .6, passo: .4, no: .55, sobe: .16, max: 3, pernas: lados(q => [[.3, .42], [-.3, -.5]].map(([z, z1], i) => ({ h: [q * .4, .5, z], k: [q * .62, .4, (z + z1) / 2], f: [q * .72, .05, z1], r: .2, o: (i + (q < 0 ? 0 : 1)) % 2 * .5 }))), partes: [{ x: 0, y: .95, z: .2, t: (x, y) => sst(.95, 1.12, y), a: (b, e, c) => { const p = sin(c.s * 2.2 + e.id), k = 1 + p * .05 + c.tiro * .16; b.scale.set(k, 1 + p * .07, k); } }] },
    { cy: 1.3, voa: 1, partes: [{ x: 0, y: 1.3, z: 0, t: (x, y, z) => Math.hypot(x, y - 1.3) > .49 && z > -.2 && !(y < .9 && Math.abs(x) > .25), a: gira('z', 1.1, (b, e, c) => { const k = 1 + c.tiro * .22 + sin(c.s * 3 + e.id) * .02; b.scale.set(k, k, 1); }) }, { x: 0, y: .9, z: 0, t: (x, y, z) => z < -.18 && y < .98 && Math.abs(x) > .2, a: (b, e, c) => { b.rotation.y = c.tiro > .05 ? 0 : sin(c.s * .9 + e.id) * .7; b.position.y = .9 + sin(c.s * 2.3 + e.id) * .05; } }] }],
  guardiao: [{ hum: 1, escudo: 1 },
    { cy: 1.0, passo: .46, no: .64, sobe: .16, max: 2.4, pernas: radial(4, i => pata([.7, 2.4, 3.9, 5.6][i], .78, .7, .26, i % 2 * .5)), partes: [{ x: 0, y: 1.1, z: -.4, t: (x, y, z) => z < -.28 && y > .35 && Math.abs(x) < .95, a: (b, e, c) => { b.position.z = -.4 - c.tiro * .16; b.rotation.x = -.05 - c.luta * .06 + sin(c.s * 1.3 + e.id) * .012; } }] },
    { cy: .9, passo: .42, no: .6, sobe: .16, max: 2.6, pernas: lados(q => [-.15, .45].map((z, i) => ({ h: [q * .3, .5, z], k: [q * .62, .62, z], f: [q * .7, .05, z + (z > 0 ? .2 : -.25)], r: .14, o: (i + (q < 0 ? 0 : 1)) % 2 * .5 }))), partes: [{ x: 0, y: 1.0, z: -.2, t: (x, y, z) => z < -.3 && y > .45 ? sst(-.3, -.42, z) : 0, a: (b, e, c) => { const k = 1 + c.luta * .1 + sin(c.s * 1.6 + e.id) * .015; b.scale.set(k, k, 1); b.position.z = -.2 - c.tiro * .12; } }] },
    { cy: 1.25, voa: 1, partes: [{ x: 0, y: 1.25, z: -.5, t: (x, y, z) => z < -.36, a: gira('z', .35, (b, e, c) => { b.position.z = -.5 - c.tiro * .18 - c.luta * .06; }) }, ...lados(q => [{ x: q * .48, y: 1.3, z: .28, t: (x, y) => x * q > .36 && y > .9, a: (b, e, c) => { b.rotation.z = q * (sin(c.s * 1.5 + e.id) * .1 - c.amt * .3); } }])] }],
  granadeiro: [{ hum: 1 },
    { cy: 1.0, passo: .5, no: .64, sobe: .18, max: 2.5, pernas: radial(3, i => pata([0, 2.1, 4.2][i] + PI, .8, .72, .27, i / 3)), partes: [{ x: 0, y: 1.0, z: 0, t: (x, y) => y > 1.05, a: (b, e, c) => { const k = 1 + sin(c.s * 1.9 + e.id) * .02 + c.tiro * .14; b.scale.set(k, 1 + c.tiro * .2, k); b.position.y = 1.0 - c.tiro * .1; } }] },
    { cy: .8, passo: .42, no: .55, sobe: .16, max: 3, pernas: lados(q => [[.3, .42], [-.3, -.45]].map(([z, z1], i) => ({ h: [q * .3, .6, z], k: [q * .66, .66, (z + z1) / 2], f: [q * .74, .04, z1], r: .13, o: (i + (q < 0 ? 0 : 1)) % 2 * .5 }))), partes: [{ x: 0, y: .9, z: 0, t: (x, y) => sst(.8, 1.05, y), a: (b, e, c) => { const p = sin(c.s * 2 + e.id), k = 1 + p * .04 - c.tiro * .16; b.scale.set(k, 1 + p * .05 + c.tiro * .3, k); } }] },
    { cy: 1.2, voa: 1, partes: [{ x: 0, y: 1.5, z: 0, t: (x, y, z) => Math.hypot(x, z) > .485 && y > 1.2, a: gira('y', 1.5, (b, e, c) => { const k = 1 + c.tiro * .35; b.scale.set(k, 1, k); b.position.y = 1.5 + sin(c.s * 1.7 + e.id) * .05; }) }] }],
  cria: [0, 1, 2, 3].map(k => ({ cy: .85, passo: .72, no: .45, sobe: .24, max: 4.6, galope: 1, pernas: CRIA(k), partes: [{ x: 0, y: .9, z: -.36, t: (x, y, z) => sst(-.34, -.48, z), a: (b, e, c) => { b.rotation.x = c.bote * .55 + sin(c.s * 2 + e.id) * .05; b.rotation.y = sin(c.s * 1.3 + e.id * 2) * .14 * (1 - c.amt); } }] })),
  bruto: [...[0, 1].map(k => ({ cy: 1.7, passo: 1.25, no: .6, sobe: .36, max: 1.5, pesado: 1, pernas: gigante(), partes: lados(q => [{ x: q * 1.3, y: 3, z: 0, t: (x, y, z) => x * q > 1.05 && y < 3.7 ? sst(1.05, 1.3, x * q) : 0, a: (b, e, c) => { const g = sin(e.fase * 2 * PI + (q < 0 ? PI : 0)); b.rotation.x = g * .38 * c.amt + sin(c.s * 1.2 + e.id) * .03 - (q > 0 ? 1.5 : .9) * Math.sin(Math.min(1, c.bote * 1.4) * PI); b.rotation.z = q * (.04 + .05 * c.amt); } }]) })),
    { cy: 2.1, passo: 1.35, no: .64, sobe: .5, max: 1.3, pesado: 1, pernas: lados(q => [-1, 1].map((d, i) => ({ h: [q * .85, 2.0, d * .75], k: [q * 1.35, 1.3, d * 1.0], f: [q * 1.25, .1, d * 1.3], r: .5, o: (i + (q < 0 ? 0 : 1)) % 2 * .5 }))), partes: [{ x: 0, y: 2.1, z: -1.1, t: (x, y, z) => sst(-1.15, -1.5, z) * (y > 1.2 ? 1 : 0), a: (b, e, c) => { b.rotation.x = c.bote * .7 + sin(c.s * 1.1 + e.id) * .07; b.rotation.y = sin(c.s * .8 + e.id) * .12; const k = 1 + c.bote * .2; b.scale.set(k, k, 1); } }] },
    { cy: 2.5, voa: 1, partes: [{ x: 0, y: 2.5, z: .1, t: aro(2.5, 1.35, .115, 0, 0, .1), a: gira('z', .5) }, { x: 0, y: 2.5, z: 0, t: aro(2.5, 1.0, .085, PI * .4), a: gira('y', -.9) }, { x: 0, y: 2.5, z: .1, t: aro(2.5, 1.18, .055, 0, 0, .1), a: gira('x', .7) }, ...lados(q => [0, 1, 2].map(i => lamina(q, i, 2.5, .15, 1.75, 1.0, .16, 2)))] }],
  moto: [null, null, { cy: .62, passo: .62, no: .5, sobe: .16, max: 4.4, pernas: lados(q => [-.8, -.3, .2, .7].map((z, i) => ({ h: [q * .2, .55, z], k: [q * .52, .62, z - .06], f: [q * .6, .05, z + .1], r: .075, o: (i + (q < 0 ? 0 : 1)) % 2 * .5 + i * .06 }))), partes: [{ x: 0, y: .65, z: .5, t: (x, y, z) => sst(.45, .8, z), a: (b, e, c) => { b.rotation.y = sin(c.s * (3 + c.amt * 9)) * (.06 + .12 * c.amt); } }, { x: 0, y: .7, z: -.85, t: (x, y, z) => sst(-.85, -1.05, z), a: (b, e, c) => { b.rotation.y = sin(c.s * 1.4 + e.id) * .1; b.rotation.x = -c.tiro * .2; } }] }],
  tanque: [null, null, { cy: .95, passo: .8, no: .62, sobe: .24, max: 2, pesado: 1, pernas: lados(q => [1.1, 0, -1.1].map((z, i) => ({ h: [q * 1.0, .9, z], k: [q * 1.4, .66, z], f: [q * 1.45, .08, z], r: .38, o: (i + (q < 0 ? 0 : 1)) % 2 * .5 }))), partes: [] }],
  caca: [null, null, { cy: 0, voa: 1, ar: 1, partes: lados(q => [{ x: q * .45, y: .1, z: 0, t: (x, y, z) => x * q > .42 ? sst(.42, .8, x * q) : 0, a: (b, e, c) => { b.rotation.z = q * (sin(c.s * (7 + c.amt * 5) + e.id) * (.3 + .14 * c.amt) + .05); b.rotation.x = cos(c.s * (7 + c.amt * 5) + e.id) * .1; } }]).concat([{ x: 0, y: -.1, z: .5, t: (x, y, z) => z > .62 && y < 0 && Math.abs(x) < .7 ? sst(.62, 1, z) : 0, a: (b, e, c) => { b.rotation.x = .1 + sin(c.s * 3 + e.id) * .16 - c.amt * .1; b.rotation.y = sin(c.s * 2.1 + e.id) * .12; } }]) },
    { cy: 0, voa: 1, ar: 1, partes: [{ x: 0, y: 0, z: .5, t: aro(0, 1.0, .08, 0, 0, .5), a: gira('x', 1.6) }, { x: 0, y: 0, z: .5, t: aro(0, .86, .05, 0, 0, .5), a: gira('y', -2.2) }] }],
  coletor: [null, null, null, { cy: .95, voa: 1, partes: [{ x: 0, y: .95, z: 0, t: aro(.95, .82, .09, PI / 2), a: (b, e, c) => { b.rotation.z = sin(c.s * 1.3 + e.id) * .1; b.rotation.x = cos(c.s * 1.1 + e.id) * .08; } }] }]
};
// Gente da Colônia: quadril, tronco, cabeça e braços com a arma
const HUMANO = { cy: .95, passo: .84, no: .4, sobe: .26, max: 2.6, hum: 1, pernas: humanas(), partes: [
  { x: 0, y: 1.1, z: 0, t: (x, y) => sst(.98, 1.18, y), a: (b, e, c) => { const f = e.fase * 2 * PI; b.rotation.y = c.mira - sin(f) * .2 * c.amt; b.rotation.x = -.1 * c.amt * c.frente + c.tiro * .05 - c.agir * .16 + sin(c.s * 1.5 + e.id) * .012; b.rotation.z = sin(f) * -.035 * c.amt; } },
  { p: 1, x: 0, y: 1.5, z: .02, t: (x, y, z) => Math.abs(x) < .2 && z > -.24 ? sst(1.47, 1.55, y) : 0, a: (b, e, c) => { const f = e.fase * 2 * PI; b.rotation.y = sin(f) * .12 * c.amt + (1 - c.amt) * (1 - c.luta) * .5 * sin(c.s * .45 + e.id * 1.9) * sst(.2, .7, Math.abs(sin(c.s * .17 + e.id))); b.rotation.x = .1 * c.amt * c.frente + c.agir * .12; } },
  { p: 1, x: 0, y: 1.38, z: 0, t: (x, y, z) => y > .92 && y < 1.62 && z < .1 && !(y > 1.52 && Math.abs(x) < .16 && z > -.24) ? sst(.98, 1.5, Math.hypot(x / .24, Math.min(0, z - .02) / .2)) : 0, a: (b, e, c) => { const f = e.fase * 2 * PI, baixa = (1 - c.luta) * (.16 + .16 * c.amt); b.rotation.x = c.pitch - baixa + c.tiro * .07 + sin(f * 2) * .03 * c.amt + sin(c.s * 1.5 + e.id) * .008; b.rotation.y = (1 - c.luta) * .22 * c.amt + sin(f) * .06 * c.amt; b.position.z = c.tiro * .055; b.position.y = 1.38 + Math.abs(sin(f)) * .02 * c.amt; } }] };
// O Guardião é igual, mas o escudo inteiro segue o osso dos braços, mesmo abaixo da cintura
const noEscudo = (x, z) => x < -.03 && z < -.44, HUMANO_E = { ...HUMANO, pernas: humanas(), partes: HUMANO.partes.map((p, i) => ({ ...p, t: (x, y, z) => noEscudo(x, z) ? i !== 1 : p.t(x, y, z) })) };

// ── Montagem: pesos por vértice e geometria única (corpo e pernas numa malha só) ──
const A3 = (x, y, z, l) => { // distância ao segmento quadril-joelho-pé; devolve [distância, onde na coxa, onde na canela]
  const seg = (p, q) => { const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], L = dx * dx + dy * dy + dz * dz, t = clamp(((x - p[0]) * dx + (y - p[1]) * dy + (z - p[2]) * dz) / L, 0, 1); return [Math.hypot(x - p[0] - dx * t, y - p[1] - dy * t, z - p[2] - dz * t), t, Math.sqrt(L)]; }, a = seg(l.h, l.k), b = seg(l.k, l.f);
  return b[0] < a[0] ? [b[0], 1, .5 + b[1] * b[2] / (l.r * 1.6)] : [a[0], a[1], .5 - (1 - a[1]) * a[2] / (l.r * 1.6)];
};
const nP = d => 1 + (d.partes || []).length; // corpo e partes vêm antes das pernas
function pesos(d, x, y, z, fixa) { // até quatro ossos: corpo, parte, coxa e canela
  const w = [1, 0, 0, 0], b = [0, 0, 0, 0]; let P = d.partes || [];
  if (fixa === undefined) { let i = 0; for (const p of P) { i++; const t = +p.t(x, y, z) || 0; if (t <= 0) continue; if (p.p) { w[2] = w[1] * t; b[2] = i; w[1] *= 1 - t; if (t > .001) break; } else { b[1] = i; w[1] = Math.min(1, t); w[0] = 1 - w[1]; if (!d.hum) break; } } }
  if (d.hum && fixa === undefined) return [b, w];
  let m = null, ml = -1; (d.pernas || []).forEach((l, i) => { if (fixa !== undefined && fixa !== i) return; const q = A3(x, y, z, l); if (!m || q[0] < m[0]) { m = q; ml = i; } });
  if (m && (fixa !== undefined || !w[1] || d.tentaculos)) { const l = d.pernas[ml], k = fixa !== undefined ? 1 : (1 - sst(l.r, l.r * 1.5, m[0])) * (l.duro ? sst(.12, .3, m[1]) : sst(...(l.q || [.02, .45]), m[1])), c = clamp(m[2], 0, 1), s = c * c * (3 - 2 * c); if (k > 0) { const base = nP(d) + ml * 2; b[2] = base; b[3] = base + 1; w[2] = k * (1 - s); w[3] = k * s; w[0] *= 1 - k; w[1] *= 1 - k; } }
  return [b, w];
}
function junta(partes) { // [geometria, matriz ou null, perna fixa ou undefined]
  const nv = partes.reduce((a, p) => a + p[0].attributes.position.count, 0), ni = partes.reduce((a, p) => a + p[0].index.count, 0), g = new T.BufferGeometry(), out = {}; const I = nv < 65536 ? new Uint16Array(ni) : new Uint32Array(ni), fixa = new Int8Array(nv).fill(-1); let v = 0, i = 0; const p = V(), n = V();
  for (const [q, M, f] of partes) {
    const c = q.attributes.position.count; for (const a in q.attributes) { if (a === 'skinIndex' || a === 'skinWeight') continue; const A = q.attributes[a]; (out[a] = out[a] || { d: new A.array.constructor(nv * A.itemSize), s: A.itemSize, n: A.normalized }).d.set(A.array, v * A.itemSize); }
    if (M) { const P = out.position.d, N = out.normal.d, s = out.normal.s; for (let j = v; j < v + c; j++) { p.fromArray(P, j * 3).applyMatrix4(M).toArray(P, j * 3); n.set(N[j * s], N[j * s + 1], N[j * s + 2]).transformDirection(M); N[j * s] = n.x * 127; N[j * s + 1] = n.y * 127; N[j * s + 2] = n.z * 127; } }
    if (f !== undefined) fixa.fill(f, v, v + c); const J = q.index.array; for (let j = 0; j < J.length; j++) I[i++] = J[j] + v; v += c;
  }
  g.setIndex(new T.BufferAttribute(I, 1)); for (const a in out) g.setAttribute(a, new T.BufferAttribute(out[a].d, out[a].s, out[a].n)); g.fixa = fixa; return g;
}
function liga(g, d) {
  const P = g.attributes.position, n = P.count, bi = new Uint8Array(n * 4), bw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const f = g.fixa && g.fixa[i] >= 0 ? g.fixa[i] : undefined, [b, w] = pesos(d, P.getX(i), P.getY(i), P.getZ(i), f); bi.set(b, i * 4); bw.set(w, i * 4); }
  g.setAttribute('skinIndex', new T.BufferAttribute(bi, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(bw, 4)); g.computeBoundingSphere(); g.boundingSphere.radius *= 1.25; delete g.fixa;
}
// Cria da Colônia: a cauda e as patas vinham um pouco afastadas do corpo
function encosta(g) { const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); if (g.fixa[i] < 0) { if (z > .455 && Math.abs(x) < .07) P.setXYZ(i, x, y - .09, z - .17); } else if (y < .13) P.setXYZ(i, x, y + .035, z + .03); } }
const feito = {}, def = (t, k) => { const d = ESQ[t] && ESQ[t][k]; return d && d.hum && !d.pernas ? d.escudo ? HUMANO_E : HUMANO : d || null; };
function prepara(d) { // ossos em repouso e contas fixas de cada perna
  if (d.ossos) return; const O = d.ossos = [[-1, 0, d.cy, 0]]; for (const p of d.partes || []) O.push([p.p || 0, p.x, p.y, p.z]);
  for (const l of d.pernas || []) { const H = V(...l.h), K = V(...l.k), F = V(...l.f), i = O.length; O.push([0, ...l.h], [i, ...l.k]); const u = F.clone().sub(H), a = K.clone().sub(H), b = F.clone().sub(K), A = a.length(), B = b.length(), C = u.length(); l.L = { H, F, i, A, B, u: u.clone().normalize(), m: u.clone().cross(a).normalize(), al: Math.acos(clamp((A * A + C * C - B * B) / (2 * A * C), -1, 1)), ga: Math.acos(clamp((A * A + B * B - C * C) / (2 * A * B), -1, 1)) }; }
  d.inv = O.map(([, x, y, z]) => new T.Matrix4().makeTranslation(-x, -y, -z)); d.loc = O.map(([p, x, y, z]) => p < 0 ? [x, y, z] : [x - O[p][1], y - O[p][2], z - O[p][3]]); d.abs = O;
}
function esqueletos(ks) {
  for (const k of ks) for (const t in ESQ) {
    const d = def(t, k); if (!d || feito[t + k]) continue; feito[t + k] = 1; prepara(d);
    for (const n of [t, t + '_l', ...(t === 'soldado' && !k ? ['soldado_g1', 'soldado_g2', 'soldado_g3'] : [])]) {
      let g = GEO[n] && GEO[n][k]; if (!g) continue; const leve = n.endsWith('_l') ? '_l' : '', L = [[g, null, undefined]], M = new T.Matrix4();
      if (d.hum) { const f = (t === 'medico' ? '_m' : '') + leve; d.pernas.forEach((l, i) => { const c = M.clone().makeTranslation(...l.h); L.push([GEO['perna' + f][0], c, i], [GEO['canela' + f][0], c.clone().multiply(new T.Matrix4().makeTranslation(0, -.42, 0)).multiply(new T.Matrix4().makeRotationX(-.18)), i]); }); }
      else if (d.pernas) d.pernas.forEach((l, i) => { if (l.peca) { const q = GEO[l.peca + leve] && GEO[l.peca + leve][k] || GEO[l.peca][k]; L.push([q, new T.Matrix4().makeTranslation(...l.h), i]); } });
      g = junta(L); if (t === 'cria' && !k) encosta(g); liga(g, d); GEO[n][k] = g;
    }
  }
}
const matS = (k, morto) => mats[['metal', 'pedra', 'pele', 'louca'][k] + (morto ? 'SM' : 'S')];

// ── Uma unidade viva ──
function novo(e) { // devolve a malha com ossos, ou null se a unidade não tem esqueleto
  const d = def(e.t, e.k); if (!d) return null; const m = new T.SkinnedMesh((HUM[e.t] && GEO[e.t + '_l'] || GEO[e.t])[e.k], matS(e.k)), B = d.loc.map(([x, y, z]) => { const b = new T.Bone(); b.position.set(x, y, z); return b; }); B.forEach((b, i) => (i ? B[d.abs[i][0]] : m).add(b)); m.bind(new T.Skeleton(B, d.inv), new T.Matrix4()); m.layers.set(1); m.castShadow = m.receiveShadow = true;
  e.rig = { d, B, amt: 0, luta: 0, dx: 0, dz: -1, vel: 0, inc: 0, lad: 0 }; e.fase = Math.random(); return m;
}
const q1 = new T.Quaternion(), q2 = new T.Quaternion(), v1 = V(), v2 = V(), Mi = new T.Matrix4(), c = {};
function ik(l, B, alvo) { // alvo já no espaço do corpo
  const L = l.L, d = v1.copy(alvo).sub(v2.fromArray(L.loc)), C = clamp(d.length(), Math.abs(L.A - L.B) + .02, L.A + L.B - .003), a = Math.acos(clamp((L.A * L.A + C * C - L.B * L.B) / (2 * L.A * C), -1, 1)), g = Math.acos(clamp((L.A * L.A + L.B * L.B - C * C) / (2 * L.A * L.B), -1, 1));
  q1.setFromUnitVectors(L.u, d.normalize()); B[L.i].quaternion.copy(q1).multiply(q2.setFromAxisAngle(L.m, a - L.al)); B[L.i + 1].quaternion.setFromAxisAngle(L.m, g - L.ga);
}
const alvo = V(), pes = [], pw = V();
// o: { esc: escala da malha, y: altura do pulo, solo(x, z, e): altura do chão sob um pé, caido: segundos desde a morte (só nos caídos) }
function anima(e, dt, now, o) {
  const r = e.rig, d = r.d, B = r.B, ID = o.caido === undefined ? e.id : e.id % 4 /* só quatro poses de caído: game.js junta os corpos iguais num desenho só */, s = o.caido === undefined ? now / 1000 : 0, esc = o.esc || 1; dt = Math.min(dt, .1);
  // direção e velocidade no referencial da unidade, tiradas do deslocamento de verdade
  const mx = e.x - (r.x ?? e.x), mz = e.z - (r.z ?? e.z), sy = sin(e.yaw), cy = cos(e.yaw); r.x = e.x; r.z = e.z; let dist = Math.hypot(mx, mz); if (dist > 4) dist = 0;
  const v = dist / Math.max(dt, .004); r.vel += (v - r.vel) * Math.min(1, dt * 10); const anda = r.vel > .35 && o.caido === undefined; if (dist > .002) { const lx = (mx * cy - mz * sy) / dist, lz = (mx * sy + mz * cy) / dist, k = Math.min(1, dt * 12); r.dx += (lx - r.dx) * k; r.dz += (lz - r.dz) * k; }
  r.amt += ((anda ? 1 : 0) - r.amt) * Math.min(1, dt * 9); const amt = r.amt; r.luta += ((now - (e.tiroAt || -1e9) < 1800 ? 1 : 0) - r.luta) * Math.min(1, dt * 8);
  // Mais rápido que o passo alcança: primeiro alonga a passada, depois encurta o tempo no chão (corrida). Assim o pé plantado não escorrega.
  const curto = clamp(r.vel / 3.5, .45, 1), ritmo = d.passo ? r.vel / esc * d.no / (d.passo * d.max) : 0, S = (d.passo || 0) * (d.hum ? curto : 1) * clamp(ritmo, 1, 1.2), no = r.no = d.passo ? d.no * clamp(1.2 / Math.max(ritmo, .01), .6, 1) : 0; if (S) e.fase = fr(e.fase + Math.min(dist / esc * no / S, d.max * 1.5 * dt));
  const kick = e.kick || 0; c.s = s; c.amt = amt; c.tiro = kick * kick; c.bote = e.D.melee ? kick : 0; c.agir = Math.max(0, 1 - (now - (e.agir || -1e9)) / 500); c.luta = r.luta; c.pitch = clamp(e.pitch || 0, -.9, .9); c.frente = -r.dz; { let m = (e.aim - e.yaw) % 6.28319; if (m > PI) m -= 6.28319; if (m < -PI) m += 6.28319; c.mira = d.hum || d.partes.length ? clamp(m, -1.1, 1.1) : 0; }
  // corpo: balanço, inclinação e peso
  const C0 = B[0], f2 = e.fase * 2 * PI; let y = d.cy, rx = 0, rz = 0, ry = 0, px = 0;
  if (d.hum) { y += -.075 * amt * curto + (.5 + .5 * cos(f2 * 2 + .6)) * .05 * amt + sin(s * 1.5 + e.id) * .004 * (1 - amt); ry = sin(f2) * .13 * amt; rx = -.07 * amt * curto * c.frente + c.tiro * .02; rz = cos(f2) * .035 * amt; px = cos(f2) * .02 * amt; }
  else if (d.voa) { rx = r.dz * .2 * amt * (d.ar ? 0 : 1); rz = -r.dx * .2 * amt; }
  else { const g = d.pesado ? .07 : d.galope ? .1 : .035; y += (d.galope ? sin(f2) * g : cos(f2 * 2) * g * .6) * amt + sin(s * 1.4 + e.id) * .018 * (1 - amt) - c.tiro * .03; rx = (d.galope ? cos(f2) * .13 : .02 * cos(f2 * 2)) * amt + c.tiro * .06 - c.bote * .12; rz = sin(f2) * (d.pesado ? .045 : .025) * amt; }
  if (o.y > .15 && d.hum) { rx -= .12; } // no ar, durante o pulo
  // Onde cada pé pisa: o passo mais a altura do chão naquele ponto. O quadril desce para o pé mais baixo alcançar.
  const pisa = o.solo && o.caido === undefined && !(o.y > .05) && !d.tentaculos && !d.voa; let baixo = 0, soma = 0, falta = 0; if (pisa) e.m.updateMatrix();
  if (!d.tentaculos) (d.pernas || []).forEach((l, i) => {
    const P = pes[i] || (pes[i] = V()), p = fr(e.fase + l.o); let k, up = 0; if (p < no) k = .5 - p / no; else { const q = (p - no) / (1 - no); k = -.5 + q * q * (3 - 2 * q); up = sin(q * PI) * d.sobe * (d.hum ? .55 + .6 * curto : 1); if (d.hum) up += Math.max(0, sin(q * PI * 1.0)) * .1 * curto; }
    P.copy(l.L.F); P.x += r.dx * k * S * amt; P.z += r.dz * k * S * amt; P.y += up * amt; if (d.hum) P.x += (l.h[0] > 0 ? .035 : -.035) * (1 - amt), P.z += (l.h[0] > 0 ? .1 : -.1) * (1 - amt);
    if (pisa) { pw.set((P.x * cy + P.z * sy) * esc, 0, (P.z * cy - P.x * sy) * esc).applyMatrix4(e.m.matrix); const h = clamp((o.solo(pw.x, pw.z, e) - pw.y) / esc, -.45 * d.cy, .45 * d.cy); P.y += h; baixo = Math.min(baixo, h); soma += h; }
    if (p < no) falta = Math.max(falta, l.L.H.y - P.y - Math.sqrt(Math.max(0, (l.L.A + l.L.B - .01) ** 2 - (P.x - l.L.H.x) ** 2 - (P.z - l.L.H.z) ** 2))); });
  const q0 = r.quadril || 0, q1 = pisa ? Math.max(Math.min(d.hum ? baixo : soma / d.pernas.length, -falta), -.3 * d.cy) : 0; r.quadril = q0 + (q1 - q0) * Math.min(1, dt * (q1 < q0 ? 30 : 5)); y += r.quadril; // desce logo e sobe devagar: não quica a cada passo
  let solta = 0; if (o.caido !== undefined) { const t = o.caido; solta = sst(0, .7, t); if (!d.hum && !d.voa) { y -= (d.cy - (d.solo || d.cy * .42)) * solta * solta; rz += (ID % 2 ? 1 : -1) * .3 * solta; rx += .12 * solta; } }
  C0.position.set(px, y, 0); C0.rotation.set(rx, ry, rz); r.bob = y - d.cy; C0.updateMatrix(); Mi.copy(C0.matrix).invert();
  (d.partes || []).forEach((p, i) => { const b = B[i + 1]; b.rotation.set(0, 0, 0); b.position.set(p.x, p.y, p.z); if (o.caido === undefined) { p.a(b, e, c); } const q = d.abs[p.p || 0]; b.position.x -= q[1]; b.position.y -= q[2]; b.position.z -= q[3];
    if (o.caido !== undefined) { const t = o.caido, a = ID * 1.3 + i * 2.4; if (d.voa && !d.ar) { const k = Math.min(1, t * 1.6); b.position.x += cos(a) * k * .55; b.position.z += sin(a) * k * .55; b.rotation.set(sin(a) * k * 1.4, a * k, cos(a) * k); } else if (d.hum) b.rotation.set([.18, .5, -.55][i] * solta, [.15, .5, .25][i] * solta * (ID % 2 ? 1 : -1), 0); else b.rotation.x = -.3 * solta; } });
  (d.pernas || []).forEach((l, i) => {
    const L = l.L; if (!L.loc) L.loc = [L.H.x - d.abs[0][1], L.H.y - d.abs[0][2], L.H.z - d.abs[0][3]];
    if (d.tentaculos) { const w = s * 2.2 + l.o * 6.3 + ID, k = .12 + .06 * amt; B[L.i].rotation.set(sin(w) * k + r.dz * -.35 * amt, 0, cos(w * .9) * k + r.dx * .35 * amt); B[L.i + 1].rotation.set(sin(w - 1.1) * k * 1.8 + r.dz * -.3 * amt, 0, cos(w * .9 - 1.1) * k * 1.8); return; }
    alvo.copy(pes[i]); if (o.y > .15 && d.hum) { alvo.y += .22; alvo.z += l.h[0] > 0 ? .16 : -.12; }
    if (solta) { if (d.hum) { alvo.y += (l.h[0] > 0 ? .3 : .12) * solta; alvo.z += (l.h[0] > 0 ? -.05 : .12) * solta; } else { const q = 1 + .22 * solta; alvo.x *= q; alvo.z *= q; alvo.y += (i % 2 ? .12 : .02) * solta * d.cy; } }
    alvo.applyMatrix4(Mi); ik(l, B, alvo);
  });
}
Object.assign(FVM, { esqueletos, rig: { novo, anima, tem: (t, k) => !!def(t, k), matS } });
{ const m0 = FVM.modelos; FVM.modelos = ks => m0(ks).then(() => esqueletos([...new Set([0, 1, ...ks])])); }
})(globalThis);
