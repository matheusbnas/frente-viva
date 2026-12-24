/* Frente Viva: escultura por código. Cada peça é descrita por uma função de distância (negativa dentro, positiva fora)
   e vira malha lisa. Somar, recortar e fundir formas é só combinar números, o que permite corpo, tecido e couraça sem arquivos de modelo. */
(function (root) {
'use strict';
const L = Math.hypot, clamp = (v, a, b) => v < a ? a : v > b ? b : v, PI = Math.PI;
const hash = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967295; };
// Ruído de -1 a 1 lido de uma tabela: é a parte mais chamada ao esculpir
const TAB = new Float32Array(8192); for (let i = 0; i < 8192; i++) TAB[i] = hash(i, 7, 3) * 2 - 1;
function ruido(x, y, z) {
  const a = Math.floor(x), b = Math.floor(y), c = Math.floor(z); let u = x - a, v = y - b, w = z - c; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const i = a * 127 + b * 1031 + c * 2203, p = TAB[i & 8191], q = TAB[i + 1031 & 8191], r = TAB[i + 2203 & 8191], s = TAB[i + 3234 & 8191];
  const k = p + (TAB[i + 127 & 8191] - p) * u, l = q + (TAB[i + 1158 & 8191] - q) * u, m = r + (TAB[i + 2330 & 8191] - r) * u, n = s + (TAB[i + 3361 & 8191] - s) * u, d = k + (l - k) * v; return d + (m + (n - m) * v - d) * w;
}
// ── Formas ──
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; }, smax = (a, b, k) => -smin(-a, -b, k);
const elip = (x, y, z, a, b, c) => { const k0 = L(x / a, y / b, z / c), k1 = L(x / (a * a), y / (b * b), z / (c * c)); return k1 < 1e-6 ? -Math.min(a, b, c) : k0 * (k0 - 1) / k1; };
const caixa = (x, y, z, a, b, c, r = .01) => { const p = Math.abs(x) - a + r, q = Math.abs(y) - b + r, s = Math.abs(z) - c + r; return L(Math.max(p, 0), Math.max(q, 0), Math.max(s, 0)) + Math.min(Math.max(p, q, s), 0) - r; };
const tubo = (x, y, z, A, B, r0, r1 = r0) => { const bx = B[0] - A[0], by = B[1] - A[1], bz = B[2] - A[2], px = x - A[0], py = y - A[1], pz = z - A[2], h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1); return L(px - bx * h, py - by * h, pz - bz * h) - r0 - (r1 - r0) * h; };
const cilY = (x, y, z, r, h, k = .004) => { const d = L(x, z) - r + k, e = Math.abs(y) - h + k; return Math.min(Math.max(d, e), 0) + L(Math.max(d, 0), Math.max(e, 0)) - k; };
const gira = (a, b, t) => { const c = Math.cos(t), s = Math.sin(t); return [a * c - b * s, a * s + b * c]; };

// Malha (surface nets): um vértice por célula cortada, puxado até a superfície; a normal vem do gradiente.
// O atributo ed guarda a curvatura: positivo nas quinas (tinta gasta), negativo nos cantos (sujeira).
function malha(f, lo, hi, c) {
  const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / c) + 2), X = n[0], Y = n[1], Z = n[2], V = new Float32Array(X * Y * Z), B = 4, R = B * c * .87 * 1.35, I = (i, j, k) => i + X * (j + Y * k), ox = lo[0] - c * .5, oy = lo[1] - c * .5, oz = lo[2] - c * .5;
  for (let k = 0; k < Z; k += B) for (let j = 0; j < Y; j += B) for (let i = 0; i < X; i += B) {
    const m = (B - 1) / 2, d = f(ox + (i + m) * c, oy + (j + m) * c, oz + (k + m) * c), longe = Math.abs(d) > R, i1 = Math.min(X, i + B), j1 = Math.min(Y, j + B), k1 = Math.min(Z, k + B); // bloco longe da superfície: pula
    for (let r = k; r < k1; r++) for (let q = j; q < j1; q++) for (let p = i; p < i1; p++) V[I(p, q, r)] = longe ? d : f(ox + p * c, oy + q * c, oz + r * c);
  }
  const id = new Int32Array(X * Y * Z).fill(-1), P = [], N = [], E = [], ix = [], e = c * .6;
  for (let k = 0; k < Z - 1; k++) for (let j = 0; j < Y - 1; j++) for (let i = 0; i < X - 1; i++) {
    let s = 0, x = 0, y = 0, z = 0; const v = [];
    for (let q = 0; q < 8; q++) { const d = V[I(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; v.push(d); if (d < 0) s++; } if (!s || s === 8) continue;
    let m = 0; for (let q = 0; q < 8; q++) for (let b = 1; b < 8; b <<= 1) if (!(q & b)) { const a = v[q], d = v[q | b]; if ((a < 0) === (d < 0)) continue; const t = a / (a - d); x += (q & 1) + (b === 1 ? t : 0); y += (q >> 1 & 1) + (b === 2 ? t : 0); z += (q >> 2) + (b === 4 ? t : 0); m++; }
    x = ox + (i + x / m) * c; y = oy + (j + y / m) * c; z = oz + (k + z / m) * c; let gx, gy, gz, d, lap;
    { d = f(x, y, z); const a = f(x + e, y, z), b = f(x - e, y, z), g = f(x, y + e, z), h = f(x, y - e, z), o = f(x, y, z + e), w = f(x, y, z - e); gx = a - b; gy = g - h; gz = o - w; const l = L(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l; lap = (a + b + g + h + o + w - 6 * d) / e; const q = clamp(d, -c * .7, c * .7); x -= gx * q; y -= gy * q; z -= gz * q; }
    id[I(i, j, k)] = P.length / 3; P.push(x, y, z); N.push(gx, gy, gz); E.push(clamp(lap * 1.1, -1, 1));
  }
  for (let k = 1; k < Z - 1; k++) for (let j = 1; j < Y - 1; j++) for (let i = 1; i < X - 1; i++) { const a = V[I(i, j, k)] < 0;
    const q = (b, p0, p1, p2, p3) => { if ((b < 0) === a || p0 < 0 || p1 < 0 || p2 < 0 || p3 < 0) return; a ? ix.push(p0, p1, p2, p0, p2, p3) : ix.push(p0, p2, p1, p0, p3, p2); };
    q(V[I(i + 1, j, k)], id[I(i, j - 1, k - 1)], id[I(i, j, k - 1)], id[I(i, j, k)], id[I(i, j - 1, k)]); q(V[I(i, j + 1, k)], id[I(i - 1, j, k - 1)], id[I(i - 1, j, k)], id[I(i, j, k)], id[I(i, j, k - 1)]); q(V[I(i, j, k + 1)], id[I(i - 1, j - 1, k)], id[I(i, j - 1, k)], id[I(i, j, k)], id[I(i - 1, j, k)]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('ed', new THREE.Float32BufferAttribute(E, 1)); g.setIndex(ix); return g;
}
// Silhueta lateral extrudada com quina chanfrada: pts em [z, y], furos na mesma forma. É assim que as armas são usinadas.
function perfil(pts, w, bev = .003, furos = []) {
  const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))); for (const f of furos) s.holes.push(new THREE.Path(f.map(p => new THREE.Vector2(p[0], p[1]))));
  let g = new THREE.ExtrudeGeometry(s, { depth: w - bev * 2, bevelEnabled: true, bevelSize: bev, bevelOffset: -bev, bevelThickness: bev, bevelSegments: 1, curveSegments: 6 }); if (g.index) g = g.toNonIndexed();
  const a = g.attributes.position, b = g.attributes.normal, ed = []; for (let i = 0; i < a.count; i++) { a.setXYZ(i, -(a.getZ(i) - w / 2 + bev), a.getY(i), a.getX(i)); b.setXYZ(i, -b.getZ(i), b.getY(i), b.getX(i)); const n = Math.abs(b.getX(i)); ed.push(n > .15 && n < .95 ? .9 : 0); }
  g.deleteAttribute('uv'); g.setAttribute('ed', new THREE.Float32BufferAttribute(ed, 1)); return g;
}
// Lasca de basalto: um bloco cortado por planos ao acaso, com quinas vivas e superfície irregular
function pedra(w, h, d, q, k = .3) {
  const a = w / 2, b = h / 2, c = d / 2, M = Math.max(a, b, c), m = Math.min(a, b, c), pl = []; for (let i = 0; i < 11; i++) { const y = 1 - (i + .5) / 5.5, r = Math.sqrt(1 - y * y), t = i * 2.4 + q; const n = [Math.cos(t) * r / a, y / b, Math.sin(t) * r / c], l = L(...n); pl.push([n[0] / l, n[1] / l, n[2] / l, (.66 + hash(i, q * 97 | 0, 5) * .36 * (1 + k)) / l]); }
  const f = (x, y, z) => { let v = elip(x, y, z, a * 1.12, b * 1.12, c * 1.12); for (const p of pl) v = smax(v, x * p[0] + y * p[1] + z * p[2] - p[3], m * .035); if (v > m * .4 || v < -m * .4) return v; return v + (ruido(x / m * 2.3 + q, y / m * 2.3, z / m * 2.3) * .06 + ruido(x / m * 6, y / m * 6 + q, z / m * 6) * .03) * m; };
  const e = 1.25; return malha(f, [-a * e, -b * e, -c * e], [a * e, b * e, c * e], Math.max(M * 2 / (M > 1.6 ? 19 : 12), m * .16));
}
root.FVE = { malha, perfil, pedra, ruido, smin, smax, elip, caixa, tubo, cilY, gira };
})(globalThis);
