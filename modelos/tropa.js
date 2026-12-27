/* Frente Viva: soldado, médico e armas, esculpidos com escultura.js.
   Cada figura tem duas versões: detalhada (de perto e na câmera atrás do ombro) e leve (vista de cima). O corpo olha para -z. */
(function (root) {
'use strict';
const { malha, perfil, ruido, smin, smax, elip, caixa, tubo, cilY, gira } = FVE, { P, C, GEO, VM, merge, mx, ARMB, pedraM, at } = FVM, X = Math.PI / 2, PI = Math.PI, M4 = THREE.Matrix4;
const V = (x, y, z) => new THREE.Vector3(x, y, z), mat = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => new M4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(s, s, s));
// Aplica uma transformação a uma lista de peças (a posição própria de cada peça entra junto)
const leva = (l, m) => l.map(([g0, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sy = 1]) => { const g = g0.clone(); if (g0.edge) g.setAttribute('ed', new THREE.Float32BufferAttribute(g0.edge.map(e => e * .8), 1)); g.applyMatrix4(new M4().multiplyMatrices(m, new M4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, sy, 1)))); return [g, c]; });
const espelho = g0 => { const g = (g0.index ? g0.toNonIndexed() : g0.clone()), a = g.attributes; for (const n of ['position', 'normal']) { const v = a[n].array; for (let i = 0; i < v.length; i += 9) { for (let k = 0; k < 9; k += 3) v[i + k] *= -1; for (let k = 0; k < 3; k++) { const t = v[i + 3 + k]; v[i + 3 + k] = v[i + 6 + k]; v[i + 6 + k] = t; } } } if (a.ed) { const v = a.ed.array; for (let i = 0; i < v.length; i += 3) { const t = v[i + 1]; v[i + 1] = v[i + 2]; v[i + 2] = t; } } return g; };
const par = (g, c) => [[g, c], [espelho(g), c]];
const cx = (x, y, z, w, h, d, c, r = .008, ...rot) => [P.b(w, h, d, r), c, x, y, z, ...rot];
const pino = (x, y, z, r, l, c) => [P.c(r, r, l, 10), c, x, y, z, 0, 0, X];
const roda = (pts, n = 20) => P.l(pts, n); // torno: [raio, comprimento]
const dobra = (x, y, z, k) => (ruido(x * 15 + 3, y * 34, z * 15) * .6 + ruido(x * 31, y * 60 + 9, z * 31) * .3) * k; // pregas do tecido, mais longas na horizontal

// Sulco raso entre chapas: afunda a superfície em vez de recortar, então nunca serrilha
const sulco = (t, w = .011, p = .008) => { const u = t / w; return u * u < 1 ? p * (1 - u * u) * (1 - u * u) : 0; };

// ── Luvas em primeira pessoa (coordenadas da arma: cano em x 0, -z é a frente) ──
const dedo = (x, y, z, pts, r) => { let d = 1e9; for (let i = 1; i < pts.length; i++) d = smin(d, tubo(x, y, z, pts[i - 1], pts[i], r * (1.08 - i * .06), r * (1.02 - i * .06)), .004); return d; };
const LD = [ // direita, no punho da arma
  [[.02, -.036, .092], [.03, -.03, .05], [.024, -.03, .012], [.01, -.036, -.006]], // indicador no gatilho
  ...[0, 1, 2].map(i => [[.026, -.056 - i * .021, .094 + i * .007], [.031, -.056 - i * .022, .054 + i * .007], [.012, -.058 - i * .022, .03 + i * .007], [-.018, -.058 - i * .022, .042 + i * .007]]),
  [[.012, -.045, .108], [-.016, -.026, .098], [-.027, -.024, .066], [-.024, -.03, .04]]];
const luvaD = c => { const f = (x, y, z) => { let d = smin(elip(x - .018, y + .078, z - .1, .024, .046, .032), tubo(x, y, z, [.02, -.085, .108], [.036, -.118, .152], .03, .031), .03); for (const l of LD) d = smin(d, dedo(x, y, z, l, .0108), .009); return d + ruido(x * 90, y * 90, z * 90) * .0006; }; return malha(f, [-.05, -.165, -.025], [.078, .0, .19], c); };
const luvaE = (z0, y0, c) => { const D = [-.034, -.0115, .011, .0335].map((q, i) => [[.0, y0 - .02, z0 + q], [.024, y0 - .012, z0 + q], [.0335, y0 + .009, z0 + q - .002], [.030, y0 + .03 - (i === 3 ? .006 : 0), z0 + q - .004]]); D.push([[-.018, y0 - .022, z0 + .035], [-.034, y0 - .002, z0 + .012], [-.0345, y0 + .018, z0 - .014], [-.031, y0 + .03, z0 - .032]]);
  const f = (x, y, z) => { let d = smin(elip(x + .008, y - y0 + .026, z - z0 - .004, .03, .019, .05), tubo(x, y, z, [-.012, y0 - .032, z0 + .04], [-.044, y0 - .058, z0 + .088], .026, .031), .03); for (const l of D) d = smin(d, dedo(x, y, z, l, .0112), .008); return d + ruido(x * 90, y * 90, z * 90) * .0006; }; return malha(f, [-.09, y0 - .11, z0 - .075], [.06, y0 + .055, z0 + .135], c); };
// Antebraço: manga com pregas, punho apertado e braçadeira blindada com visor
const manga = (a, b, c, placa, luz, lado) => {
  const d0 = V(...b).sub(V(...a)), comp = d0.length(), m = new M4().compose(V(...a), new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), d0.normalize()), V(1, 1, 1));
  const R = z => .034 + z * .06 + .004 * Math.sin(z * 60), cub = (x, y, z) => Math.max(L2(x, y * .94) - R(z), Math.abs(z - comp * .56) - comp * .5) + dobra(x, z, y, .006);
  const pl = (x, y, z) => { const k = L2(x, y * .94) - R(z) - .011, u = z / comp; let d = smax(k, Math.max(.24 - u, u - .72) * comp, .008); d = smax(d, -y - .012 + Math.abs(x) * .1, .008); return d + sulco((u - .34) * comp, .008, .005) + sulco((u - .62) * comp, .008, .005); };
  const q = .1; return leva([[malha(cub, [-q, -q, 0], [q, q, comp * 1.08], c * 1.7), 'TC'], [malha(pl, [-q, -q, comp * .2], [q, q, comp * .76], c), placa], [P.t(.039, .006, 24), 'CR', 0, 0, comp * .13], cx(0, .056, comp * .47, .034, .01, .05, 'PL', .003), [P.b(.026, .004, .036, .001), luz, 0, .0625, comp * .47], cx(.02 * lado, .058, comp * .56, .008, .006, .014, 'AC', .002)], m);
}, L2 = Math.hypot;
const bracoD = (c, pl = 'T2', luz = 'TG') => [[luvaD(c), 'GV'], [malha((x, y, z) => smax(elip(x - .026, y + .072, z - .104, .026, .036, .03), -(x - .028), .004), [0, -.12, .06], [.07, -.02, .15], c), 'AC'], ...manga([.034, -.113, .146], [.17, -.36, .56], c, pl, luz, 1)];
const bracoE = (z, y, c, pl = 'T', luz = 'TG') => [[luvaE(z, y, c), 'GV'], [malha((x, q, r) => smax(elip(x + .012, q - y + .03, r - z - .012, .031, .022, .04), q - y + .034, .004), [-.06, y - .07, z - .05], [.04, y - .02, z + .07], c), 'AC'], ...manga([-.036, y - .054, z + .078], [-.27, y - .27, z + .5], c, pl, luz, -1)];

// ── Armas. base: corpo; pente: o que sai na recarga; mov: ferrolho, bomba ou tambor; z, y: apoio da mão esquerda ──
const trilho = (z0, z1, y) => { const o = [cx(0, y - .004, (z0 + z1) / 2, .018, .006, z1 - z0, 'AC', .001)]; for (let z = z0 + .006; z < z1; z += .0165) o.push([P.b(.0215, .0055, .0095, .0012), 'AC', 0, y + .001, z]); return o; };
const cano = (r, z0, z1, c, y, n = 20) => [P.c(r, r, z1 - z0, n), c, 0, y, (z0 + z1) / 2, X];
const quadro = (w, h, t, d) => { const R = (a, b, r) => { const s = new THREE.Path(); s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b); return s; }; const s = new THREE.Shape(R(w + t, h + t, .008).getPoints(5)); s.holes.push(R(w, h, .006)); return new THREE.ExtrudeGeometry(s, { depth: d, bevelSize: .0012, bevelThickness: .0012, bevelSegments: 1, curveSegments: 5 }); };
const reflex = (y, z) => [cx(0, y - .003, z, .032, .012, .07, 'PL', .003), [quadro(.0175, .0165, .0032, .016), 'AC', 0, y + .025, z - .03], cx(0, y + .006, z + .014, .024, .012, .034, 'PL', .003), [P.b(.012, .002, .012, .0005), 'RD', 0, y + .0125, z + .02], pino(-.018, y + .002, z + .01, .005, .006, 'AC'), pino(.018, y + .002, z - .008, .006, .008, 'AC')];
const cabo = (z = 0, y = 0, c = 'PL') => [[perfil([[.032, -.028], [.08, -.03], [.086, -.05], [.107, -.125], [.102, -.137], [.062, -.14], [.055, -.128], [.052, -.09], [.04, -.05]], .031, .006), c, 0, y, z], ...[0, 1, 2, 3, 4].flatMap(i => mx([[P.b(.002, .003, .026, .0005), 'RB', .0158, y - .062 - i * .013, z + .073 + i * .004, .28]]))];
const guarda = (z = 0, y = 0) => [[perfil([[-.032, -.034], [.04, -.03], [.046, -.055], [.032, -.071], [-.014, -.07], [-.032, -.056]], .012, .0015, [[[-.025, -.036], [-.025, -.053], [-.011, -.064], [.028, -.065], [.038, -.054], [.035, -.034]]]), 'AC', 0, y, z], [perfil([[.002, -.034], [.012, -.034], [.009, -.05], [.001, -.06], [-.003, -.058], [.002, -.048]], .006, .001), 'MT', 0, y, z]];
const FUZIL = {
  coronha: [[perfil([[.1, .04], [.1, .004], [.145, -.004], [.252, -.078], [.276, -.078], [.276, .043], [.17, .043]], .03, .005, [[[.165, .004], [.25, -.052], [.25, .012], [.18, .018]]]), 'PL'], [perfil([[.274, -.083], [.288, -.08], [.292, -.02], [.29, .046], [.274, .048]], .035, .004), 'RB'], [perfil([[.12, .036], [.13, .05], [.25, .05], [.258, .036]], .034, .005), 'T2']],
  z: -.3, y: -.026, base: [
    [perfil([[-.17, 0], [-.17, -.03], [-.122, -.044], [-.117, -.062], [-.034, -.062], [-.03, -.04], [.02, -.034], [.09, -.034], [.103, -.015], [.103, .002]], .036, .004), 'PL'],
    [perfil([[-.2, -.004], [-.2, .042], [-.19, .05], [.06, .05], [.1, .038], [.104, -.004]], .042, .005), 'T2'], [perfil([[-.15, .006], [-.14, .032], [-.035, .032], [-.005, .006]], .0465, .002), 'T'], [perfil([[-.112, -.05], [-.112, -.066], [-.038, -.066], [-.038, -.05]], .041, .002), 'AC'],
    [perfil([[-.47, 0], [-.462, -.018], [-.44, -.024], [-.2, -.024], [-.2, .046], [-.455, .046], [-.47, .036]], .044, .007, [0, 1, 2, 3].map(i => [[-.435 + i * .057, .008], [-.425 + i * .057, .022], [-.39 + i * .057, .022], [-.4 + i * .057, .008]])), 'HU'], [perfil([[-.44, -.02], [-.43, -.029], [-.22, -.029], [-.21, -.02]], .034, .003), 'PL'],
    ...[0, 1, 2, 3].flatMap(i => mx([cx(.0195, -.013, -.41 + i * .057, .003, .008, .03, 'PL', .001)])), ...trilho(-.465, .06, .054),
    [roda([[.0105, -.17], [.0105, -.02], [.0125, 0], [.0125, .14]]), 'AC', 0, .016, -.5, X], [roda([[.0001, -.044], [.0065, -.044], [.0065, -.052], [.0135, -.052], [.0165, -.046], [.0165, .03], [.0135, .036], [.0105, .036]]), 'AC', 0, .016, -.676, X], ...[-.71, -.692, -.674].flatMap(z => mx([[P.b(.004, .015, .009, .001), 'RB', .0155, .016, z]])), ...[-.71, -.692].map(z => cx(0, .031, z, .014, .004, .008, 'RB', .001)), [P.c(.0062, .0062, .002, 14), 'RB', 0, .016, -.7225, X],
    cx(0, .03, -.482, .024, .03, .024, 'AC', .004), ...guarda(), ...cabo(),
    
    ...[[-.135, -.02], [.052, -.018], [.018, -.02], [.09, .01]].map(([z, y]) => pino(0, y, z, .0045, .0385, 'MT')), pino(-.02, -.016, .034, .007, .006, 'AC'), cx(-.0235, -.016, .026, .003, .006, .022, 'MT', .001, .35), cx(-.0195, -.03, -.022, .004, .012, .012, 'AC', .001),
    cx(.0215, .028, -.06, .002, .02, .075, 'RB', .0006), cx(.0245, .012, -.045, .005, .006, .06, 'AC', .001, .06),
    cx(-.0305, .024, -.4, .018, .024, .07, 'PL', .004), [P.c(.005, .005, .003, 12), 'RD', -.031, .029, -.436, X], [P.c(.0035, .0035, .004, 10), 'TG', -.031, .019, -.436, X], [new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-.036, .03, -.365), V(-.031, .043, -.32), V(-.027, .044, -.25), V(-.0225, .036, -.2)]), 14, .0022, 6), 'RB'],
    cx(-.0212, .018, .03, .002, .006, .02, 'TG', .0006), ...reflex(.066, -.02)],
  pente: [[perfil([[-.108, -.045], [-.046, -.045], [-.043, -.1], [-.055, -.155], [-.075, -.2], [-.134, -.186], [-.118, -.14], [-.109, -.095]], .025, .004), 'PL'], ...[0, 1, 2].map(i => [perfil([[-.108 - i * .007, -.092 - i * .026], [-.05 - i * .006, -.1 - i * .026], [-.051 - i * .006, -.106 - i * .026], [-.109 - i * .007, -.098 - i * .026]], .0285, .001), 'AC']), [perfil([[-.139, -.184], [-.07, -.2], [-.074, -.212], [-.142, -.196]], .03, .003), 'T'], cx(-.0128, -.12, -.082, .001, .05, .006, 'CU', .0003, .16)],
  mov: [cx(.0225, .03, -.06, .003, .013, .055, 'MT', .001), cx(0, .046, .088, .036, .008, .016, 'AC', .002), cx(-.022, .046, .092, .016, .009, .01, 'AC', .002)]
};
const ESCOPETA = {
  coronha: [[perfil([[.1, .026], [.1, -.024], [.16, -.04], [.27, -.086], [.29, -.086], [.294, .02], [.2, .03]], .036, .009), 'PL'], [perfil([[.15, .026], [.16, .042], [.26, .036], [.268, .02]], .034, .005), 'T2'], [perfil([[.29, -.092], [.306, -.088], [.31, .022], [.29, .026]], .04, .005), 'RB']],
  z: -.3, y: -.038, base: [
    [perfil([[-.2, .042], [-.2, -.03], [-.1, -.036], [-.02, -.036], [.06, -.03], [.1, -.02], [.11, .02], [.08, .04]], .046, .006), 'AC'], [perfil([[-.17, .006], [-.165, .03], [-.03, .03], [.02, .006]], .0505, .002), 'T2'], cano(.0155, -.6, -.14, 'AC', .022), cano(.0118, -.601, -.599, 'RB', .022), cano(.0135, -.54, -.16, 'PL', -.014), cano(.016, -.56, -.535, 'AC', -.014),
    [malha((x, y, z) => { const r = L2(x, y - .022), a = Math.atan2(x, y - .022); let d = Math.max(Math.abs(r - .0215) - .002, Math.abs(z + .36) - .15, .012 - y); const u = ((z + .5) % .036 + .036) % .036 - .018, w = Math.abs(((a + 9.6) % .7 + .7) % .7 - .35); return smax(d, -(L2(u * .62, w * .0215 - .0) - .0052), .001); }, [-.028, .005, -.52], [.028, .05, -.2], .0032), 'AC'],
    [perfil([[-.585, .035], [-.585, -.028], [-.565, -.028], [-.558, .035]], .03, .003), 'AC'], cx(0, .043, -.575, .005, .014, .016, 'AC', .001), [P.s(.0038, 1), 'TG', 0, .0505, -.578], ...mx([cx(.009, .05, .05, .004, .016, .012, 'AC', .001)]), cx(0, .043, .05, .022, .006, .02, 'AC', .001), ...trilho(-.12, .03, .044).slice(1),
    ...guarda(.012, 0), ...cabo(.01, .004, 'PL'),     cx(-.0255, -.002, -.04, .006, .03, .13, 'CR', .003), ...[0, 1, 2, 3, 4].flatMap(i => [[P.c(.0092, .0092, .042, 14), 'BR', -.0355, .002, .008 - i * .0235], [P.c(.0096, .0096, .013, 14), 'CU', -.0355, -.0235, .008 - i * .0235]]), cx(-.0372, -.002, -.039, .021, .009, .124, 'CR', .002),
    cx(.0235, .014, -.07, .002, .022, .08, 'RB', .0006), ...[[-.15, -.018], [.03, -.012]].map(([z, y]) => pino(0, y, z, .005, .0485, 'MT')), [new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, -.09, .28), V(-.03, -.13, .18), V(-.03, -.12, -.1), V(-.012, -.045, -.5)]), 30, .0035, 5), 'CR']],
  mov: [[malha((x, y, z) => { const r = L2(x * .95, (y + .016) * .92), g = .0018 * Math.cos(z * 210); return Math.max(smax(r - .0305 - (Math.abs(z + .3) < .065 ? g : 0), Math.abs(z + .3) - .085, .012), .0142 - L2(x, y + .014)); }, [-.04, -.055, -.4], [.04, .026, -.2], .004), 'PL'], cx(.0245, .016, -.07, .003, .015, .05, 'MT', .001)]
};
const AGULHA = {
  coronha: [[perfil([[.05, -.026], [.1, -.03], [.112, .034], [.27, .036], [.27, -.1], [.246, -.108], [.2, -.05], [.146, -.046], [.128, -.07], [.12, -.135], [.074, -.14], [.066, -.128], [.066, -.09]], .032, .007, [[[.142, -.022], [.2, -.026], [.236, -.05], [.236, -.008], [.15, -.004]]]), 'HU'], [perfil([[.268, -.106], [.284, -.1], [.288, .038], [.268, .042]], .038, .005), 'RB'], [perfil([[.12, .034], [.13, .054], [.23, .054], [.24, .034]], .034, .007), 'PL']],
  z: -.33, y: -.024, base: [
    [perfil([[-.2, .036], [-.2, -.03], [-.12, -.036], [-.03, -.036], [.02, -.032], [.1, -.03], [.12, .0], [.1, .036]], .042, .006), 'HU'], [perfil([[-.19, .002], [-.18, .026], [-.05, .026], [.0, .002]], .0465, .002), 'T'], [perfil([[-.5, .008], [-.49, -.018], [-.44, -.026], [-.2, -.028], [-.2, .036], [-.47, .036]], .042, .008, [0, 1, 2].map(i => [[-.45 + i * .078, -.004], [-.435 + i * .078, .016], [-.385 + i * .078, .016], [-.4 + i * .078, -.004]])), 'PL'],
    [roda([[.012, -.3], [.012, -.02], [.0155, 0], [.0155, .24]]), 'AC', 0, .014, -.62, X], ...[0, 1, 2, 3, 4].flatMap(i => [[roda([[.012, -.011], [.022, -.008], [.024, 0], [.022, .008], [.012, .011]], 22), 'AC', 0, .014, -.53 - i * .066, X], [P.t(.0165, .0036, 22), 'CU', 0, .014, -.512 - i * .066], [P.t(.0165, .0022, 22), 'TG', 0, .014, -.546 - i * .066]]), ...mx([cx(.0225, .014, -.66, .004, .007, .3, 'AC', .001)]),
    [roda([[.0001, -.05], [.0075, -.05], [.0075, -.056], [.019, -.056], [.023, -.046], [.023, .036], [.016, .05], [.012, .05]], 22), 'AC', 0, .014, -.945, X], ...[-.965, -.945, -.925].flatMap(z => mx([cx(.021, .014, z, .006, .02, .009, 'RB', .001)])),
    [roda([[.0001, -.16], [.0235, -.16], [.0235, -.156], [.0265, -.17], [.029, -.17], [.029, -.12], [.021, -.09], [.0165, -.075], [.0165, .055], [.02, .066], [.026, .076], [.026, .118], [.0235, .12], [.0235, .112], [.0001, .112]], 26), 'PL', 0, .085, -.02, X], [P.c(.0238, .0238, .002, 24), 'GL', 0, .085, -.182, X], [P.c(.0232, .0232, .002, 24), 'GL', 0, .085, .0935, X], [P.t(.0278, .0018, 26), 'TG', 0, .085, -.165],
    ...[-.075, .02].flatMap(z => [cx(0, .05, z, .026, .03, .018, 'AC', .003), [P.t(.0178, .0035, 20), 'AC', 0, .085, z], cx(0, .106, z, .014, .007, .012, 'AC', .001)]), [roda([[.0001, 0], [.011, 0], [.011, .012], [.009, .016], [.0001, .016]]), 'AC', 0, .1, -.028], pino(.022, .085, -.028, .0095, .016, 'AC'), ...trilho(-.19, .08, .04),
    cx(0, -.055, -.075, .03, .04, .07, 'PL', .004), ...guarda(.02, 0),     ...[[-.15, -.015], [.04, -.012], [.09, .012]].map(([z, y]) => pino(0, y, z, .0048, .044, 'MT')), cx(-.022, .012, .055, .002, .006, .05, 'TG', .0006), ...mx([[P.c(.0055, .0045, .2, 8), 'AC', .017, -.034, -.36, X], [P.s(.007, 1), 'RB', .017, -.034, -.255]]), cx(0, -.03, -.462, .04, .012, .022, 'AC', .003), cx(.022, .012, -.06, .002, .02, .08, 'RB', .0006)],
  pente: [[perfil([[-.106, -.05], [-.046, -.05], [-.046, -.105], [-.104, -.11]], .025, .003), 'PL'], [perfil([[-.11, -.108], [-.042, -.103], [-.043, -.113], [-.11, -.118]], .029, .002), 'T']],
  mov: [cx(.0225, .012, -.06, .003, .014, .066, 'MT', .001), [P.c(.0042, .0042, .046, 10), 'MT', .04, .002, -.02, 0, 0, 1.15], [P.s(.0095, 2), 'AC', .062, -.008, -.02]]
};
const MORTEIRO = {
  coronha: [[perfil([[.1, .03], [.1, .0], [.13, -.006], [.25, -.066], [.268, -.066], [.268, .03]], .03, .005, [[[.15, .0], [.245, -.045], [.245, .014], [.16, .014]]]), 'AC'], [perfil([[.266, -.072], [.284, -.068], [.286, .034], [.266, .036]], .042, .006), 'RB']],
  z: -.27, y: -.052, base: [
    [perfil([[-.13, .05], [-.13, .038], [-.02, .038], [-.02, -.05], [.03, -.036], [.1, -.03], [.115, .0], [.1, .036], [.02, .05]], .052, .006), 'T2'], [perfil([[-.13, -.052], [-.13, -.064], [-.02, -.064], [.0, -.045], [-.02, -.045]], .034, .004), 'AC'], [perfil([[-.005, .004], [.0, .03], [.075, .026], [.09, .004]], .0565, .002), 'T'],
    [roda([[.029, -.17], [.036, -.17], [.04, -.16], [.04, -.13], [.034, -.122], [.034, .11], [.04, .12], [.04, .15], [.029, .15]], 30), 'AC', 0, .012, -.3, X], [P.c(.029, .029, .29, 26, 1), 'RB', 0, .012, -.31, X], ...[-.36, -.33, -.3].flatMap(z => [0, 1, 2, 3].map(i => { const a = i * X + .785; return [P.b(.018, .003, .012, .001), 'RB', Math.sin(a) * .034, .012 + Math.cos(a) * .034, z, 0, 0, -a]; })), [P.t(.0375, .0035, 28), 'YL', 0, .012, -.41],
    [malha((x, y, z) => { const g = .0022 * Math.cos(z * 170); return smax(caixa(x, y + .036, z + .27, .026 + g, .024, .085, .016), .035 - L2(x, y - .012), .004); }, [-.036, -.07, -.37], [.036, .0, -.17], .0045), 'PL'],
    ...guarda(.012, 0), ...cabo(.01, 0),  ...reflex(.042, .02), ...trilho(-.12, .09, .036).slice(1),
    pino(0, .02, .05, .006, .056, 'MT'), cx(-.028, -.012, .03, .003, .006, .022, 'MT', .001, .3), cx(-.0268, .014, -.0, .002, .006, .02, 'TG', .0006)],
  // tambor de seis câmaras: gira em torno do próprio eixo (0, -.012, -.075)
  mov: [[malha((x, y, z) => { const r = L2(x, y), a = Math.atan2(x, y), s = PI / 3, t = ((a + s / 2 + 9 * s) % s) - s / 2, px = Math.sin(t) * r, py = Math.cos(t) * r; let d = smax(r - .056, Math.abs(z) - .048, .005); const t2 = ((a + 9 * s) % s) - s / 2; d = smax(d, -(L2(Math.sin(t2) * r, Math.cos(t2) * r - .062) - .0125), .004); return Math.max(d, -(Math.max(L2(px, py - .036) - .0155, -z - .03))); }, [-.062, -.062, -.054], [.062, .062, .054], .0034), 'AC'], ...[0, 1, 2, 3, 4, 5].map(i => [P.c(.0145, .0145, .012, 14), i ? 'YL' : 'BR', Math.sin(i * PI / 3) * .036, Math.cos(i * PI / 3) * .036, .04, X])], eixo: [0, -.012, -.075]
};
// Injetor do médico: dois cartuchos de gel verde, agulhas de contato e tela
const INJETOR = {
  z: -.22, y: -.034, base: [
    [perfil([[-.3, .02], [-.29, -.02], [-.24, -.032], [-.12, -.036], [-.02, -.036], [.06, -.03], [.09, -.01], [.09, .03], [.05, .046], [-.26, .04]], .046, .009), 'BC'], [perfil([[-.24, -.004], [-.23, .02], [.02, .02], [.05, -.004]], .0505, .003), 'T'], ...cabo(), ...guarda(),
    ...mx([[P.p(.0135, .0135, .11, 14), 'CV', .0165, .056, -.1, X], [P.c(.0155, .0155, .012, 16), 'AC', .0165, .056, -.165, X], [P.c(.0155, .0155, .012, 16), 'AC', .0165, .056, -.035, X], cx(.0165, .056, -.1, .004, .0305, .012, 'AC', .001)]), cx(0, .046, -.1, .05, .012, .16, 'AC', .003),
    [roda([[.0001, -.05], [.011, -.05], [.02, -.034], [.026, 0], [.026, .03], [.02, .036]], 24), 'AC', 0, .004, -.325, X], [P.t(.024, .004, 26), 'CV', 0, .004, -.33], [P.t(.0165, .003, 24), 'CV', 0, .004, -.362], ...[0, 1, 2].map(i => [P.c(.0022, .0036, .06, 8), 'MT', Math.sin(i * 2.094) * .013, .004 + Math.cos(i * 2.094) * .013, -.395, -X]),
    cx(0, .06, .035, .046, .008, .034, 'PL', .002, .5), [P.b(.038, .002, .026, .0005), 'CV', 0, .0645, .0372, .5], ...[[-.2, -.012], [.03, -.012]].map(([z, y]) => pino(0, y, z, .005, .049, 'MT')), [new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-.02, .05, -.03), V(-.036, .03, .02), V(-.03, -.0, .07), V(-.018, .0, .09)]), 16, .0036, 7), 'CV']]
};
// Lança-chamas: cano com chama piloto, tanque deitado e mangueira
const LANCA = {
  z: -.3, y: -.03, base: [
    [perfil([[-.2, .04], [-.2, -.03], [-.03, -.036], [.02, -.034], [.09, -.03], [.105, 0], [.09, .036]], .05, .007), 'AC'], [perfil([[-.17, .004], [-.16, .028], [.0, .028], [.03, .004]], .0545, .002), 'YL'], ...cabo(), ...guarda(),
    [malha((x, y, z) => { const r = L2(x, y - .012), a = Math.atan2(x, y - .012); let d = Math.max(Math.abs(r - .03) - .0026, Math.abs(z + .36) - .16); const u = ((z + .6) % .05 + .05) % .05 - .025, w = Math.abs(((a + 9.6) % .8 + .8) % .8 - .4); return smax(d, -(L2(u * .5, w * .03) - .0078), .0015); }, [-.036, -.024, -.53], [.036, .048, -.19], .0038), 'AC'], cano(.014, -.58, -.18, 'MT', .012),
    [roda([[.014, -.05], [.034, -.05], [.036, -.04], [.028, .01], [.016, .03]], 24), 'AC', 0, .012, -.575, X], [P.c(.026, .026, .003, 20), 'RB', 0, .012, -.624, X], [P.c(.004, .004, .1, 8), 'CU', 0, .054, -.56, X], [P.s(.0085, 2), 'LH', 0, .054, -.615], cx(0, .05, -.5, .012, .02, .02, 'AC', .003),
    [P.p(.034, .034, .15, 16), 'YL', 0, -.072, -.115, X], [P.t(.0345, .004, 20), 'AC', 0, -.072, -.16], [P.t(.0345, .004, 20), 'AC', 0, -.072, -.07], cx(0, -.035, -.115, .02, .02, .05, 'AC', .003), [new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-.02, -.07, -.03), V(-.045, -.03, .0), V(-.04, .02, -.06), V(-.026, .012, -.17)]), 18, .0052, 8), 'RB'],
    [P.c(.017, .017, .008, 18), 'MT', -.03, .018, .05, 0, 0, X], [P.b(.002, .012, .003, .0005), 'RD', -.035, .021, .05, .5], cx(0, .043, -.06, .016, .012, .09, 'PL', .003)],
  coronha: [[perfil([[.1, .026], [.1, -.02], [.24, -.05], [.262, -.05], [.262, .03]], .03, .007), 'PL']]
};
const ARMAS_M = [FUZIL, ESCOPETA, AGULHA, MORTEIRO, LANCA];

// ── Figura humana ──
const G = mat(.115, 1.285, -.34, 0, 0, 0, 1.16), noG = p => V(...p).applyMatrix4(G).toArray();
// tipo: '' soldado, 'medico', 'atirador' (capuz e manto) ou 'incendiario' (tanques nas costas)
function figura(arma, perto, tipo) {
  const medico = tipo === 'medico', ati = tipo === 'atirador', inc = tipo === 'incendiario', gua = tipo === 'guardiao', gra = tipo === 'granadeiro';
  const c = perto ? .0118 : .034, k = perto ? 1 : 0, T1 = medico ? 'BC' : ati ? 'T2' : gra ? 'HU' : 'T', T3 = medico ? 'T' : inc ? 'YL' : 'T2', luz = medico ? 'CV' : inc ? 'WL' : gra ? 'RD' : 'TG', o = [], m = (f, lo, hi, cor, q = 1) => o.push([malha(f, lo, hi, c * q), cor]), sim = (f, lo, hi, cor, q = 1) => o.push(...par(malha(f, lo, hi, c * q), cor));
  const oD = [.222, 1.452, .035], oE = [-.222, 1.452, -.035], cD = [.345, 1.215, .06], cE = [-.265, 1.2, -.2], pD = noG([.05, -.13, .19]), pE = noG([-.05, arma.y - .062, arma.z + .1]);
  const tronco = (x, y, z) => { let d = smin(elip(x, y - .985, z - .005, .16, .13, .118), elip(x, y - 1.16, z, .142, .17, .1), .08); d = smin(d, elip(x, y - 1.35, z - .005, .185, .165, .122), .07); return smin(d, tubo(x, y, z, [-.155, 1.462, 0], [.155, 1.462, 0], .062), .06); };
  // farda: tronco, braços e pescoço num só tecido com pregas
  m((x, y, z) => { let d = tronco(x, y, z); d = smin(d, tubo(x, y, z, [0, 1.47, .012], [0, 1.64, .008], .078), .05); d = smin(d, smin(tubo(x, y, z, oD, cD, .066, .056), tubo(x, y, z, cD, pD, .058, .042), .03), .04); d = smin(d, smin(tubo(x, y, z, oE, cE, .066, .056), tubo(x, y, z, cE, pE, .058, .042), .03), .04); return d + dobra(x, y, z, .011); }, [-.36, .84, -.62], [.43, 1.66, .15], 'TC', 1.15);
  // colete por baixo da couraça
  m((x, y, z) => { let d = smax(tronco(x, y, z) - .024, Math.max(1.07 - y, y - 1.475), .02); return smax(d, -Math.min(tubo(x, y, z, [.2, 1.44, 0], [.34, 1.4, 0], .088), tubo(x, y, z, [-.2, 1.44, 0], [-.34, 1.4, 0], .088)), .015); }, [-.24, 1.05, -.18], [.24, 1.5, .18], 'CR');
  // peitoral em duas placas, com sulcos, e abdome segmentado
  sim((x, y, z) => { let d = smax(tronco(x, y, z) - .05, z + .035, .018); d = smax(d, Math.max(1.285 - y - x * .12, y - 1.468 + x * .16, .006 - x, x - .178), .016); return d + (x > .04 ? sulco(y - 1.36 - x * .25) : 0) + sulco(L2(Math.max(0, Math.abs(x - .125) - .02), y - 1.425), .014, .01); }, [-.02, 1.24, -.24], [.21, 1.5, .0], T1);
  sim((x, y, z) => { let d = smax(tronco(x, y, z) - .043, z + .03, .015); d = smax(d, Math.max(1.092 - y, y - 1.276, .007 - x, x - .105 - (y - 1.09) * .2), .012); return d + sulco((y - 1.09) % .062 - .058, .012, .012); }, [-.02, 1.07, -.2], [.18, 1.3, .0], T3);
  // gola
  m((x, y, z) => { const r = L2(x * .92, z * 1.02 - .008); let d = smax(Math.abs(r - .1 - (y - 1.5) * .12) - .013, Math.max(1.468 - y, y - 1.572 - z * .3), .012); return smax(d, -(L2(x, z + .13) - .055), .012); }, [-.15, 1.44, -.15], [.15, 1.62, .16], T3);
  // ombreiras em camadas: placa de cima, lábio por baixo e friso luminoso
  const om = (l, F) => { const z0 = l > 0 ? .03 : -.03, f = (x, y, z) => F(x * l - .262, y - 1.462, z - z0); m(f, l > 0 ? [.12, 1.28, z0 - .18] : [-.44, 1.28, z0 - .18], l > 0 ? [.44, 1.64, z0 + .18] : [-.12, 1.64, z0 + .18], om.c); };
  const incl = (x, y) => [x * .94 + y * .34, y * .94 - x * .34]; for (const l of ati ? [1] : [1, -1]) {
    om.c = l < 0 && medico ? 'BC' : T1; om(l, (x, y, z) => { const [a, b] = incl(x, y); let d = elip(a + .01, b + .03, z, .125, .118, .138); d = smax(d, -b + .0 - .018, .012); return smax(d, -a - .085, .02) + sulco(b - .036, .012, .009); });
    om.c = T3; om(l, (x, y, z) => { const [a, b] = incl(x, y); let d = elip(a + .012, b + .05, z, .108, .1, .12); return smax(smax(d, -b - .075, .01), b - .0, .01); });
    o.push(...leva([[P.b(.006, .008, .09, .002), luz, 0, 0, 0]], mat(l * .3835, 1.452, l > 0 ? .03 : -.03, 0, 0, l * -.35)));
  }
  // cotoveleira e braçadeiras
  const bra = (A, B, t0, t1, r, cor) => m((x, y, z) => { const bx = B[0] - A[0], by = B[1] - A[1], bz = B[2] - A[2], l2 = bx * bx + by * by + bz * bz, t = ((x - A[0]) * bx + (y - A[1]) * by + (z - A[2]) * bz) / l2, s = Math.sqrt(l2), d = L2(x - A[0] - bx * t, y - A[1] - by * t, z - A[2] - bz * t) - r; return smax(d, Math.max(t0 - t, t - t1) * s, .01) + sulco((t - (t0 + t1) / 2) * s, .01, .006); }, A.map((v, i) => Math.min(v, B[i]) - .09), A.map((v, i) => Math.max(v, B[i]) + .09), cor);
  bra(cD, pD, .22, .8, .061, T3); bra(cE, pE, .22, .8, .061, T1); if (k) { bra(oD, cD, .42, .78, .068, 'CR'); bra(oE, cE, .42, .78, .068, 'CR'); }
  // cinto, bolsos e cartucheiras
  m((x, y, z) => { let d = smax(tronco(x, y, z) - .02, Math.abs(y - 1.03) - .026, .008); return d; }, [-.2, .98, -.17], [.2, 1.08, .17], 'CR');
  const bolso = (x, y, z, w, h, d, ry, cor = 'CR') => o.push(...leva([[k ? malha((a, b, e) => { let q = caixa(a, b, e, w - Math.abs(b) * .04, h, d, .012) - .004 * ruido(a * 30 + x * 50, b * 30, e * 30); q = smin(q, caixa(a, b - h * .55, e + .004, w + .003, h * .5, d + .001, .008), .003); return q; }, [-w - .012, -h - .012, -d - .012], [w + .012, h + .012, d + .012], .0065) : P.b(w * 2, h * 2, d * 2, .012), cor], ...(k ? [cx(0, h * .12, -d - .004, .014, .014, .004, 'PL', .001)] : [])], mat(x, y, z, 0, ry, 0)));
  for (const a of [-.62, -.22, .2]) bolso(Math.sin(a) * -.168, 1.0, -Math.cos(a) * .148, .034, .044, .02, a); bolso(.188, .985, .0, .04, .058, .022, -X); bolso(-.186, .985, .01, .04, .058, .022, X); o.push(cx(0, 1.03, -.142, .06, .036, .014, 'AC', .005));
  if (k) o.push(...par(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(.105, 1.47, -.125), V(.13, 1.53, -.05), V(.125, 1.53, .06), V(.11, 1.42, .15)]), 14, .012, 6), 'CR'));
  if (ati) { // manto camuflado sobre os ombros e capuz por cima do capacete
    m((x, y, z) => { const t = Math.max(0, 1.5 - y), a = Math.atan2(x, z), g = .014 * Math.sin(a * 11 + y * 4) * Math.min(1, t * 2.2); let d = smin(tronco(x, Math.max(y, 1.12), z), tubo(x, y, z, oE, [-.3, 1.3, -.06], .07), .05) - .062 - t * .085 - g; d = Math.max(d, -(d + .03)); d = smax(d, Math.max(z - 9, .74 + .035 * Math.sin(a * 7) - y, y - 1.53), .012); return smax(d, -Math.min(z + .02 + Math.max(0, x) * -.2 + (x < -.1 ? -.1 : 0), 9) , .02) + dobra(x, y, z, .008); }, [-.46, .7, -.2], [.42, 1.56, .36], 'TC', 1.1);
    o.push([P.b(.07, .16, .03, .008), 'CR', .12, 1.15, .2, .1], [P.p(.012, .012, .3, 8), 'AC', -.09, 1.25, .235, .1, 0, .35]);
  } else if (inc) { // dois tanques com válvulas
    for (const q of [-1, 1]) o.push([roda([[.0001, -.25], [.05, -.24], [.078, -.2], [.078, .16], [.06, .21], [.022, .235], [.022, .26], [.0001, .26]], k ? 24 : 10), q > 0 ? 'YL' : 'BR', q * .09, 1.31, .235], ...[1.17, 1.42].map(y => [P.c(.081, .081, .02, k ? 24 : 10), 'AC', q * .09, y, .235]), [P.c(.03, .03, .014, k ? 14 : 7), 'RD', q * .09, 1.58, .235]);
    o.push(cx(0, 1.3, .17, .2, .34, .05, 'DK', .015), cx(0, 1.52, .235, .16, .02, .03, 'AC', .005), [new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(.1, 1.1, .24), V(.26, 1.02, .16), V(.3, 1.08, -.1), V(.15, 1.2, -.34)]), k ? 22 : 8, .014, k ? 9 : 5), 'RB']);
  } else if (gra) { // lançador de seis tubos nas costas e cinturão de granadas cruzado no peito
    o.push(cx(0, 1.3, .2, .3, .36, .1, 'DK', .02), ...[-1, 0, 1].flatMap(q => [0, 1].flatMap(j => [[P.c(.044, .044, .42, k ? 18 : 8), 'T2', q * .1, 1.38, .29 + j * .1, -.12], [P.c(.046, .046, .03, k ? 18 : 8), 'YL', q * .1, 1.55, .27 + j * .1, -.12], [P.c(.034, .034, .02, k ? 14 : 7), 'RB', q * .1, 1.592, .265 + j * .1, -.12]])), cx(0, 1.2, .35, .34, .05, .24, 'AC', .01));
    for (let i = 0; i < 6; i++) { const t = i / 5, x = -.15 + t * .3, y = 1.42 - t * .28, z = -.19 - Math.sin(t * PI) * .025; o.push([P.c(.024, .024, .05, k ? 14 : 7), 'HU', x, y, z, 0, 0, .75], [P.s(.024, k ? 2 : 1), i % 2 ? 'RD' : 'YL', x - .018, y - .022, z]); }
  } else {
  // mochila com reatores, tubos e respiros
  m((x, y, z) => { let d = caixa(x, y - 1.32, z - .205, .135 - (1.5 - y) * .06, .165, .062, .028); d = smin(d, caixa(x, y - 1.44, z - .235, .1, .05, .05, .02), .02); d = smax(d, -caixa(x, y - 1.3, z - .28, .05, .06, .022, .006), .005); return d + sulco(y - 1.375); }, [-.17, 1.12, .11], [.17, 1.52, .31], T3);
  o.push(...mx([[roda([[.0001, -.15], [.026, -.15], [.036, -.135], [.036, .1], [.03, .125], [.0001, .13]], k ? 16 : 8), medico ? 'BC' : 'AC', .118, 1.33, .245], ...[1.24, 1.4].map(y => [P.c(.039, .039, .016, k ? 16 : 8), 'PL', .118, y, .245]), [P.c(.0365, .0365, .03, k ? 16 : 8), luz, .118, 1.32, .245]]), ...[0, 1, 2, 3].map(i => cx(0, 1.262 + i * .026, .262, .084, .009, .012, i % 2 ? 'PL' : luz, .002)), [P.c(.004, .0025, .3, 6), 'PL', -.1, 1.6, .22, .12], [P.b(.05, .07, .02, .006), 'PL', -.1, 1.47, .225]);
  }
  if (medico) o.push(...leva([cx(0, 0, 0, .012, .036, .004, 'CV', .001), cx(0, 0, 0, .036, .012, .004, 'CV', .001)], mat(.095, 1.415, -.186, .1, -.35)), ...leva([cx(0, 0, 0, .026, .08, .006, 'CV', .001), cx(0, 0, 0, .08, .026, .006, 'CV', .001)], mat(0, 1.45, .292)), ...leva([cx(0, 0, 0, .012, .036, .004, 'CV', .001), cx(0, 0, 0, .036, .012, .004, 'CV', .001)], mat(.0, 1.878, -.092, -.95)));
  if (gua) { // escudo curvo no braço esquerdo, com visor; o corpo dele é tratado à parte em esqueleto.js
    const E0 = [-.3, 1.0, -.56], placa = (x, y, z, w, h, e, fz = 0) => { const a = x - E0[0], b = y - E0[1]; return caixa(a, b, z - E0[2] - a * a * .85 + fz, w - Math.max(0, Math.abs(b) - .42) * .5, h, e, .012); };
    m((x, y, z) => { let d = placa(x, y, z, .3, .6, .02); d = smax(d, -placa(x, y - .3, z, .17, .035, .06), .006); return d + sulco(Math.abs(x - E0[0]) - .2, .012, .008) + sulco(y - 1.16, .012, .008); }, [-.64, .36, -.62], [.04, 1.64, -.4], 'T');
    m((x, y, z) => { const p0 = placa(x, y, z, .315, .615, .028); return Math.max(p0, -placa(x, y, z, .272, .572, .09)); }, [-.66, .34, -.63], [.06, 1.66, -.38], 'T2');
    m((x, y, z) => placa(x, y - .3, z, .165, .032, .006), [-.5, 1.24, -.6], [-.1, 1.36, -.5], 'TG'); m((x, y, z) => { const a = x - E0[0], b = y - .74; return smax(placa(x, y, z, .19, .6, .012, .02), Math.abs(((b + a * 1.0) % .12 + .12) % .12 - .06) - .03 + (Math.abs(b) > .13 ? 9 : 0), .004); }, [-.52, .58, -.63], [-.08, .9, -.5], 'YL');
    o.push([P.c(.02, .02, .3, 10), 'AC', E0[0], 1.12, E0[2] + .06], cx(E0[0] + .08, 1.12, E0[2] + .05, .24, .05, .05, 'AC', .01));
  }
  const nc = o.length;
  // cabeça: balaclava, máscara, visor, capacete em camadas
  if (k) m((x, y, z) => elip(x, y - 1.715, z, .098, .118, .108), [-.11, 1.58, -.12], [.11, 1.84, .12], 'CR', 1.4);
  m((x, y, z) => { let d = elip(x, y - 1.782, z - .014, .137, .142, .16); d = smin(d, elip(Math.abs(x) - .125, y - 1.735, z - .02, .034, .058, .062), .02); d -= .006 * Math.max(0, 1 - Math.abs(x) / .028) * (y > 1.82 ? 1 : 0); d = smax(d, 1.655 - y - Math.max(0, z) * .15, .014); d = smax(d, -caixa(x, y - 1.7, z + .16, .108, .092, .135, .03), .012); d = smin(d, caixa(x, y - 1.812, z + .128, .096 - Math.abs(z + .13) * .3, .012, .034, .01), .014); return d + (y > 1.76 ? sulco(L2(x, z * .8) - .118, .011, .006) : 0); }, [-.18, 1.61, -.19], [.18, 1.96, .2], T1, .9);
  m((x, y, z) => smax(elip(x, y - 1.748, z - .002, .119, .1, .143), Math.max(1.708 - y, y - 1.802, z + .035), .008), [-.14, 1.68, -.17], [.14, 1.82, .0], medico ? 'AB' : inc ? 'AB' : 'VS', .8);
  if (ati) { m((x, y, z) => { let d = elip(x, y - 1.785, z - .035, .172, .18, .2); d = smin(d, tubo(x, y, z, [0, 1.62, .07], [0, 1.5, .1], .16, .2), .1); d = Math.max(d, -(d + .022)); d = smax(d, -elip(x, y - 1.75, z + .2, .125, .155, .2), .015); return smax(d, 1.5 - y, .01) + dobra(x, y, z, .009); }, [-.27, 1.46, -.2], [.27, 2.0, .34], 'TC'); o.push([P.c(.024, .02, .05, k ? 16 : 8), 'AC', .045, 1.765, -.165, X], [P.c(.017, .017, .004, k ? 14 : 7), 'RD', .045, 1.765, -.1915, X]); }
  m((x, y, z) => { const a = Math.abs(x); let d = smin(elip(x, y - 1.678, z + .058, .088, .05, .082), caixa(x, y - 1.672, z + .125, .034 + (y - 1.67) * .25, .032, .02, .01), .025); d = smin(d, elip(a - .062, y - 1.668, z + .098, .026, .03, .026), .02); return d + (Math.abs(x) < .024 ? sulco((y - 1.0) % .016 - .008, .006, .004) : 0); }, [-.12, 1.6, -.19], [.12, 1.76, .04], 'AC', .75);
  o.push(...mx([[P.c(.02, .02, .006, k ? 14 : 7), 'PL', .077, 1.666, -.118, X, 0, -.62], [P.c(.027, .027, .012, k ? 16 : 8), 'PL', .158, 1.735, .02, 0, 0, X], cx(.1285, 1.728, -.052, .006, .008, .044, luz, .002, 0, .3)]), cx(.0, 1.836, -.142, .03, .022, .02, 'PL', .004), ...(k ? [cx(.118, 1.85, -.05, .02, .026, .07, 'PL', .005, 0, 0, -.4), [P.c(.01, .01, .006, 12), 'WL', .121, 1.851, -.088, X], cx(-.115, 1.85, .03, .014, .02, .06, 'PL', .004, 0, 0, .4)] : []));
  o.splice(nc, o.length, ...leva(o.slice(nc), mat(0, -.032, .004)));
  // mãos e arma
  const arm = [...arma.base, ...(arma.coronha || []), ...(arma.pente || []), ...(arma.eixo ? leva(arma.mov, mat(...arma.eixo)) : arma.mov || [])];
  o.push(...leva(k ? [...arm, [luvaD(.0082), 'GV'], [luvaE(arma.z, arma.y, .0082), 'GV']] : [...arm.filter(p => { const g = p[0]; g.boundingSphere || g.computeBoundingSphere(); return g.boundingSphere.radius > .085; }), [P.s(.05, 1), 'GV', .012, -.075, .075], [P.s(.05, 1), 'GV', 0, arma.y - .01, arma.z]], G));
  return o;
}
// Perna em duas partes: a coxa nasce no quadril e a canela no joelho, para dobrar ao andar
function coxa(perto, med) {
  const c = perto ? .0118 : .032, T1 = med ? 'BC' : 'T', o = [[malha((x, y, z) => smin(tubo(x, y, z, [0, .02, 0], [0, -.42, 0], .104, .075), elip(x, y - .02, z, .095, .09, .1), .04) + dobra(x, y, z, .012), [-.13, -.52, -.14], [.13, .15, .14], c), 'TC'],
    [malha((x, y, z) => { let d = smax(tubo(x, y, z, [0, .02, 0], [0, -.42, 0], .13, .1), z + .018, .015); d = smax(d, Math.max(-.33 - y, y + .09, Math.abs(x) - .072), .016); return d + sulco(y + .15 + Math.abs(x) * .4); }, [-.11, -.37, -.16], [.11, -.06, .01], c), T1],
    [malha((x, y, z) => { const r = Math.max(L2(x, z) - .11 - y * .05, Math.abs(y + .2) - .014); return r; }, [-.13, -.24, -.13], [.13, -.16, .13], c), 'CR']];
  return o;
}
function canela(perto, med) {
  const c = perto ? .0118 : .032, T1 = med ? 'BC' : 'T', T3 = med ? 'T' : 'T2';
  const pe = (x, y, z) => { let d = smin(tubo(x, y, z, [0, -.28, .012], [0, -.41, .014], .07, .063), elip(x, y + .425, z - .02, .062, .052, .076), .04); d = smin(d, tubo(x, y, z, [0, -.425, -.03], [0, -.44, -.135], .054, .048), .05); return smax(d, -.462 - y, .008); };
  return [[malha((x, y, z) => { const e = y < -.2 ? .012 * Math.max(0, 1 - Math.abs(y + .26) / .07) : 0; return tubo(x, y, z, [0, 0, 0], [0, -.31, .012], .077, .066) - e + dobra(x, y, z, .011); }, [-.11, -.4, -.1], [.11, .09, .11], c), 'TC'],
    [malha((x, y, z) => { let d = pe(x, y, z) + ruido(x * 40, y * 40, z * 40) * .0012; return d + (z < 0 && y > -.42 ? sulco((y + 1) % .036 - .018, .012, .006) : 0); }, [-.095, -.48, -.21], [.095, -.24, .115], c), 'PL'],
    [malha((x, y, z) => { let d = smax(Math.min(caixa(x, y + .468, z + .035, .062 - Math.abs(z + .06) * .1, .016, .145, .012)), z - .09, .005); return smax(d, -Math.max(Math.abs((z + 9) % .034 - .017) - .005, y + .474), .002); }, [-.08, -.5, -.2], [.08, -.44, .12], c * .8), 'RB'],
    [malha((x, y, z) => { let d = smax(tubo(x, y, z, [0, 0, 0], [0, -.31, .012], .101, .087), z + .006, .014); d = smax(d, Math.max(-.27 - y - Math.abs(x) * .3, y + .075, Math.abs(x) - .066), .014); return d + (z < -.03 ? sulco(x) : 0); }, [-.1, -.33, -.13], [.1, -.05, .02], c), T3],
    [malha((x, y, z) => { let d = smax(elip(x, y + .005, z + .03, .078, .082, .078), z + .02, .014); return d + sulco(L2(x, y + .005) - .045); }, [-.09, -.1, -.13], [.09, .1, .0], c), T1], [P.c(.079, .079, .016, perto ? 16 : 8), 'CR', 0, -.21, .01]];
}
const pr = (n, a, b) => { GEO[n] = [a, b]; }, RP = 58, junta = (l, s = 5, r = RP) => merge(l, 1, s, r);
// Basalto: nenhum tem forma de gente. Lasca é um tripé de pedra com coroa de lascas; Âmbar, um cristal de resina entre lajes que orbitam.
const pataB = (a, R, h, g, o = 0) => { const s = Math.sin(a), c = Math.cos(a); return leva([[P.r(g, h * .75, g), 'BD', 0, h * .86, -R * .55, -.95], [P.r(g * .8, h, g * .8), 'BS', 0, h * .5, -R, .16], [P.k(g * .35, g * 1.6, 5), 'BR', 0, h * 1.12, -R * .92, .3]], mat(0, o, 0, 0, a, 0)); }, voltaB = (n, f) => Array.from({ length: n }, (_, i) => f(i / n * 2 * PI, i)).flat();
const BL = merge([[P.s(.27, 3), 'LV', 0, 1.05, 0], [P.r(.72, .34, .66), 'BS', 0, .84, .02], [P.r(.66, .34, .56), 'BD', 0, 1.34, .08], [P.b(.34, .05, .06, .01), 'LH', 0, 1.18, -.3], ...voltaB(7, (a, i) => [[P.r(.16, .55 + i % 3 * .2, .13), i % 2 ? 'BR' : 'BS', Math.sin(a) * .24, 1.68 + i % 3 * .08, .1 + Math.cos(a) * .2, Math.cos(a) * .35, 0, -Math.sin(a) * .35]]), ...[0, 2.1, 4.2].flatMap(a => pataB(a + PI, .62, .8, .2)), [P.r(.2, .2, .7), 'BD', 0, 1.02, -.55], [P.s(.08, 2), 'LH', 0, 1.02, -.92]], 1, 2.4, 44);
const AMB = [[P.o(.34), 'AB', 0, 1.3, 0, 0, .4, 0, 1.7], [P.r(.4, .22, .4), 'BD', 0, .72, 0], [P.r(.34, .2, .34), 'BS', 0, 1.92, 0], [P.t(.62, .02, 34), 'AB', 0, 1.3, 0, X], ...voltaB(6, (a, i) => [[P.r(.18, .5, .12), i % 2 ? 'BR' : 'BS', Math.sin(a) * .62, 1.3, Math.cos(a) * .62, 0, a]]), ...voltaB(3, (a) => [[P.s(.06, 2), 'AB', Math.sin(a) * .3, .5, Math.cos(a) * .3]])];
const med0 = { base: INJETOR.base, z: INJETOR.z, y: INJETOR.y };
pr('soldado', junta(figura(FUZIL, 1)), BL); pr('soldado_l', junta(figura(FUZIL, 0), 5, 34), BL); for (const i of [1, 2, 3]) { let g; Object.defineProperty(GEO, 'soldado_g' + i, { enumerable: false, get: () => g || (g = [junta(figura(ARMAS_M[i], 1)), BL]) }); } // com as outras armas: montado só quando alguém usa
{ const a = merge(AMB, 1, 2.4, 44); pr('medico', junta(figura(med0, 1, 'medico')), a); pr('medico_l', junta(figura(med0, 0, 'medico'), 5, 34), a); }
// Atirador e Incendiário nas duas facções de base
const AGB = [[P.s(.17, 2), 'LH', 0, 1.2, .12], [P.r(.42, .4, .7), 'BD', 0, 1.02, .2], [P.r(.2, .24, 1.5), 'BD', 0, 1.34, -.6], [P.k(.09, 1.3, 6), 'LV', 0, 1.35, -1.85, -X], ...[-.35, -.75, -1.15].map(z => [P.t(.17, .022, 14), 'LV', 0, 1.34, z]), [P.k(.16, 1.3, 5), 'BR', 0, 1.75, .7, .75], ...[.75, 2.4, 3.9, 5.5].flatMap(a => pataB(a, .75, .95, .17))];
const FOB = [[P.s(.46, 3), 'LV', 0, 1.0, -.05], [P.r(1.3, .42, 1.1), 'BS', 0, 1.42, .1], [P.r(1.2, .42, 1.0), 'BD', 0, .58, .08], ...mx([[P.r(.32, .7, .9), 'BS', .6, 1.0, .1], [P.k(.09, .34, 5), 'BR', .22, 1.14, -.5, PI], [P.k(.09, .34, 5), 'BR', .22, .82, -.52], [P.c(.12, .2, .7, 9), 'BD', .34, 1.85, .25, .2], [P.c(.1, .1, .04, 9), 'LV', .34, 2.2, .32, .2]]), ...voltaB(3, (a) => [[P.r(.2, .42, .2), 'BR', Math.sin(a) * .3, 1.75, .1 + Math.cos(a) * .3]]), ...[.8, 2.35, 3.93, 5.48].flatMap(a => pataB(a, .72, .55, .26))];
// Muralha: laje rachada de lava, larga como uma porta, carregada por quatro patas. Gêiser: cratera de três pernas que cospe rocha para cima.
const MUB = [[P.s(.36, 3), 'LV', 0, 1.0, .12], [P.r(1.05, .7, .75), 'BD', 0, 1.0, .25], [malha((x, y, z) => { const r = z + .5 - x * x * .22, topo = 1.86 - Math.abs(x) * .28 + ruido(x * 5, 3, 1) * .1; let d = smax(caixa(x, y - 1.1, r, .82 - Math.abs(y - 1.1) * .1, .85, .15, .05), y - topo, .04); const u = Math.abs(x - .12 - ruido(y * 3, 7, 2) * .16) - .03, v = Math.max(Math.abs(y - 1.05 - x * .35 - ruido(x * 4, 1, 5) * .1) - .028, x - .1); return smax(d + ruido(x * 7, y * 7, z * 7) * .025, -Math.min(u, v), .02); }, [-1, .15, -.85], [1, 2.1, -.1], .04), 'BS'], [P.b(1.3, 1.3, .06, .02), 'LV', 0, 1.02, -.4], ...[-.5, -.15, .2, .5].map((q, i) => [P.r(.2, .5 + i % 2 * .2, .2), 'BR', q, 1.72 - Math.abs(q) * .3, .2, .5]), ...[.7, 2.4, 3.9, 5.6].flatMap(a => pataB(a, .78, .7, .26))];
const GEB = [[P.c(.34, .62, .95, 9), 'BS', 0, 1.15, 0], [P.c(.27, .3, .5, 9), 'LV', 0, 1.42, 0], ...voltaB(7, (a, i) => [[P.r(.26, .55 + i % 2 * .22, .2), i % 2 ? 'BD' : 'BR', Math.sin(a) * .34, 1.62, Math.cos(a) * .34, Math.cos(a) * -.22, 0, Math.sin(a) * .22]]), ...voltaB(3, a => [[P.s(.13, 2), 'LH', Math.sin(a + .5) * .56, .95, Math.cos(a + .5) * .56]]), [P.r(.95, .35, .95), 'BD', 0, .68, 0], ...[0, 2.1, 4.2].flatMap(a => pataB(a + PI, .8, .72, .27))];
for (const [n, a, b] of [['atirador', AGULHA, AGB], ['incendiario', LANCA, FOB], ['guardiao', ESCOPETA, MUB], ['granadeiro', MORTEIRO, GEB]]) { const pd = merge(b, 1, 2.4, 44); pr(n + '_l', junta(figura(a, 0, n), 5, 34), pd); let g; Object.defineProperty(GEO, n, { enumerable: true, get: () => { g = g || [junta(figura(a, 1, n)), pd]; g[2] = GEO[n + '_l'][2]; g[3] = GEO[n + '_l'][3]; return g; } }); }
for (const [n, f] of [['perna', coxa], ['canela', canela]]) for (const m of ['', '_m']) { const a = junta(f(1, m), 5, 40), b = junta(f(0, m), 5, 30); pr(n + m, a, a); pr(n + m + '_l', b, b); }

// ── Primeira pessoa: corpo da arma, peças móveis e as duas mãos em malhas separadas, para animar recarga e ferrolho ──
const O = mat(.11, -.125, -.3), cf = .0052, partes = {}; const vm = (l, r = 60) => l && l.length ? merge(leva(l, O), 1, 14, r) : null;
const tampa = (y, r = .017) => [cx(0, y - .004, .112, .03, .05, .012, 'AC', .004), [P.c(r, r, .02, 20), 'PL', 0, y, .122, X], [P.t(r * .72, .0022, 20), 'MT', 0, y, .1325], [P.c(.004, .004, .004, 8), 'MT', 0, y, .133, X]];
const maoD = vm(bracoD(cf)), maoDm = vm(bracoD(cf, 'BC', 'CV')), maoE = vm(bracoE(0, 0, cf)), maoEm = vm(bracoE(0, 0, cf, 'BC', 'CV')); // a mão esquerda é uma só: cada arma diz onde ela segura (y, z)
ARMAS_M.forEach((a, i) => { partes['soldado' + i] = { base: vm([...a.base, ...tampa([.014, 0, .004, .006, 0][i]), ...(i === 2 ? cabo(.02, 0) : [])]), pente: vm(a.pente), mov: a.mov ? merge(a.eixo ? a.mov : leva(a.mov, O), 1, 14, 50) : null, eixo: a.eixo, maoD, maoE, z: a.z, y: a.y }; });
partes.medico = { base: vm([...INJETOR.base, ...tampa(.012, .014)]), maoD: maoDm, maoE: maoEm, z: INJETOR.z, y: INJETOR.y };
[...ARMB, [[P.r(.13, .14, .32), 'BS', 0, 0, -.05], [P.c(.06, .035, .3, 9), 'BD', 0, .012, -.34, X], [P.s(.045, 2), 'LH', 0, .012, -.46], [P.s(.06, 2), 'LV', 0, -.08, -.14], ...mx([[P.k(.014, .12, 5), 'BR', .06, .07, -.06, .5]])]].forEach((g, i) => { const z = [-.3, -.3, -.33, -.27, -.3][i]; VM['soldado' + i] = [partes['soldado' + i].base, merge(at([...g, ...pedraM(z)], .11, -.125, -.3), 1, 7, 60)]; });
VM.medico = [partes.medico.base, merge(at([[P.s(.05, 3), 'AB', 0, .02, -.25], [P.k(.035, .16, 6), 'AB', 0, .02, -.36, -X], ...[0, 1, 2, 3].map(i => [P.r(.05, .06, .16), i % 2 ? 'BS' : 'BD', Math.sin(i * X + .7) * .06, .02 + Math.cos(i * X + .7) * .06, -.2]), [P.r(.09, .1, .24), 'BS', 0, -.03, -.04], ...pedraM(-.27)], .11, -.125, -.3), 1, 7, 60)];
Object.assign(FVM, { leva, espelho, mat, roda, partes, O: [.11, -.125, -.3] });
})(globalThis);
