/* Frente Viva: "forno" dos modelos. Lê as esculturas da pasta modelos/, refina e grava public/a/modelos<facção>.bin.
   O que ele faz com cada modelo, em resolução alta demais para montar no navegador:
     1. subdivide a malha e esculpe o relevo do material: chapas e parafusos no metal, blocos e rachaduras na pedra, veias na pele, filigrana na porcelana;
     2. calcula curvatura (quina gasta, canto sujo) e sombra de contato numa grade de 128³;
     3. enxuga os triângulos com o meshoptimizer (biblioteca em C++), guardando também uma versão leve para longe.
   Uso:  npm install --no-save meshoptimizer  &&  node ferramentas/assa.js        (todas as facções, em paralelo)
         node ferramentas/assa.js 2                                             (só o Micélio) */
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process'), raiz = path.join(__dirname, '..'), [, , k, parte] = process.argv, S = 6; // cada facção é dividida em S processos
if (parte === undefined) mestre(k === undefined ? [0, 1, 2, 3] : [+k]); else assa(+k, +parte).catch(e => { console.error(e); process.exit(1); });

async function mestre(facs) {
  const t0 = Date.now(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'assa-')), fila = facs.flatMap(f => Array.from({ length: S }, (_, i) => [f, i])), arq = (f, i) => path.join(dir, `${f}-${i}`); let ruim = 0;
  await Promise.all(Array.from({ length: Math.max(1, Math.min(10, os.cpus().length - 4)) }, async () => { while (fila.length) { const [f, i] = fila.shift(); await new Promise(ok => spawn(process.execPath, [__filename, f, i], { stdio: 'inherit', env: { ...process.env, SAIDA: arq(f, i) } }).on('exit', c => { ruim |= c; ok(); })); } }));
  if (ruim) { console.error('algum processo falhou: nada foi gravado'); process.exitCode = 1; } else for (const f of facs) {
    const p = Array.from({ length: S }, (_, i) => [JSON.parse(fs.readFileSync(arq(f, i) + '.json', 'utf8')), fs.readFileSync(arq(f, i) + '.bin')]), sai = p[0][0]; let o = 0, tris = 0; p.forEach(([j, b]) => { j.tabela.forEach((r, i) => { if (r) { sai.tabela[i] = r; for (const l of r) { l[2] += o; l[4] += o; tris += l[1] / 3; } } }); o += b.length; });
    let cab = Buffer.from(JSON.stringify(sai)); cab = Buffer.concat([cab, Buffer.alloc((4 - cab.length % 4) % 4, 32)]); const tam = Buffer.alloc(4); tam.writeUInt32LE(cab.length); const d = Buffer.concat([tam, cab, ...p.map(x => x[1])]); fs.writeFileSync(path.join(raiz, 'public', 'a', `modelos${f}.bin`), d);
    console.log(`facção ${f}: ${sai.tabela.length} modelos, ${Math.round(tris / 1000)} mil triângulos, ${(d.length / 1048576).toFixed(1)} MB, ${(require('zlib').gzipSync(d).length / 1048576).toFixed(1)} MB comprimido`);
  }
  fs.rmSync(dir, { recursive: true }); console.log(((Date.now() - t0) / 1000).toFixed(0) + ' s');
}

async function assa(FAC, PARTE) {
  const { MeshoptSimplifier: MS, MeshoptEncoder: ME } = await import(require('url').pathToFileURL(require.resolve('meshoptimizer'))); await MS.ready; await ME.ready;
  // Navegador de mentira: só o bastante para os arquivos do jogo carregarem
  const nada = new Proxy(function () {}, { get: (_, p) => p === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : p === Symbol.toPrimitive ? () => 0 : nada, apply: () => nada, set: () => true });
  globalThis.self = globalThis; globalThis.document = { createElement: () => ({ getContext: () => nada, addEventListener() {}, style: {} }), createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, style: {} }) };
  const usa = f => (0, eval)(fs.readFileSync(path.join(raiz, f), 'utf8')); globalThis.THREE = require(path.join(raiz, 'public/three.min.js')); usa('modelos/escultura.js'); usa('public/models.js');
  const { P, C, lin } = FVM, X = Math.PI / 2, L3 = Math.hypot, clamp = (v, a, b) => v < a ? a : v > b ? b : v, sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  { // formas redondas mais lisas; as de poucos lados são facetadas de propósito
    const { c, l, s, t, p } = P, mais = n => n >= 9 ? Math.max(28, n * 2) : n; P.c = (a, b, h, n = 14) => c(a, b, h, mais(n)); P.l = (q, n = 16) => l(q, mais(n)); P.p = (a, b, h, n = 9) => p(a, b, h, Math.max(18, n * 2)); P.s = (a, n = 2) => s(a, Math.min(6, n * 2 + 1)); P.t = (r, q, n = 28, a) => new THREE.TorusGeometry(r, q, 12, Math.max(36, n * 2), a);
    const m = FVE.malha; FVE.malha = (f, lo, hi, cel) => m(f, lo, hi, cel * .74); }
  const pedido = []; FVM.merge = (partes, bake, esc = 1, res = 34) => { const o = { partes, esc, res }; pedido.push(o); return o; };
  { // rostos preparados por rostos.py: pele ('PE') e olhos ('OL'), com a cor em cada ponto
    const b = require('zlib').inflateSync(fs.readFileSync(path.join(raiz, 'modelos/rostos.bin'))), n = b.readUInt32LE(0), h = JSON.parse(b.toString('utf8', 4, 4 + n)); let o = 4 + n; const I = []; for (let i = 0; i < h.ni; i++) I.push(b.readUInt32LE(o + i * 4)); o += h.ni * 4;
    FVE.rosto = (quem, x, y, z, s = 1) => { const q = o + h.nomes.indexOf(quem) * h.nv * 10, cor = q + h.nv * 6, cls = q + h.nv * 9, faz = k => { const g = new THREE.BufferGeometry(), de = new Map(), p = [], c = [], id = []; for (const v of I) { if (b[cls + v] !== k) continue; let i = de.get(v); if (i === undefined) { i = p.length / 3; de.set(v, i); for (let e = 0; e < 3; e++) { p.push(b.readInt16LE(q + v * 6 + e * 2) / 1e5 * s + [x, y, z][e]); c.push(Math.pow(b[cor + v * 3 + e] / 255, 2.2)); } } id.push(i); }
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(id); g.computeVertexNormals(); g.setAttribute('tom', new THREE.Float32BufferAttribute(c, 3)); return g; }; return [[faz(0), 'PE'], [faz(1), 'OL']]; };
  }
  usa('modelos/maquinas.js'); usa('modelos/tropa.js'); usa('modelos/facoes.js'); if (FAC > 1) FVM.monta(FAC);

  const TAB = new Float32Array(4096).map((_, i) => { let h = Math.imul(i + 11, 374761393); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967295; }), hs = (a, b, c = 0) => TAB[(a * 127 + b * 311 + c * 757 & 0x7fffffff) & 4095];
  const { ruido } = FVE, fb = (x, y, z) => ruido(x, y, z) * .55 + ruido(x * 2.1 + 5, y * 2.1, z * 2.1) * .3 + ruido(x * 4.3, y * 4.3 + 9, z * 4.3) * .15;
  function voro(x, y, z) { const a = Math.floor(x), b = Math.floor(y), c = Math.floor(z); let f1 = 9, f2 = 9, id = 0; for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const p = a + i, q = b + j, r = c + k, d = L3(p + hs(p, q, r) - x, q + hs(p + 31, q, r) - y, r + hs(p, q + 57, r) - z); if (d < f1) { f2 = f1; f1 = d; id = hs(p, q, r + 91); } else if (d < f2) f2 = d; } return [f1, f2 - f1, id]; }

  // ── Relevo por material: devolve [deslocamento, tinta]. h é o tamanho do detalhe; q, a escala do desenho ──
  const cor = n => { const [x, m, r, e, cl = 0] = C[n], c = lin(x); return [c.r, c.g, c.b, m, r, e, cl]; };
  const OURO = cor('AO'), LAVA = cor('LV'), SEIVA = cor('ME'), PEDRA = new Set(['BS', 'BD', 'BR']), PELE = new Set(['ML', 'MC', 'MK', 'MG']), CHAPA = new Set(['T', 'T2', 'HU', 'DK', 'YL', 'BC', 'CR']);
  function chapa(p, n, h, q) {
    const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]), M = Math.max(ax, ay, az), f = sm(.72, .86, M); if (!f) return [0, 1]; const [u, v] = ay === M ? [p[0], p[2]] : ax === M ? [p[2], p[1]] : [p[0], p[1]], F = ay === M ? 1 : ax === M ? 2 : 3;
    const j = Math.floor(v / q + .37), w = q * (1.1 + hs(j, F) * 1.5), i = Math.floor(u / w + hs(j, 9 + F)), a = (u / w + hs(j, 9 + F) - i) * w, b = (v / q + .37 - j) * q, d = Math.min(a, w - a, b, q - b), t = hs(i, j, F); let e = -1.2 * h * (1 - sm(.15 * h, 1.1 * h, d)), k = 1 - .6 * (1 - sm(.3 * h, 1.3 * h, d));
    if (t < .16) { const s = sm(2 * h, 2.8 * h, d); e -= 1.1 * h * s; k *= 1 - .25 * s; } else if (t < .30) { const s = sm(2 * h, 2.6 * h, d); e -= s * h * (.7 + .7 * Math.cos(b / h * 1.7)); k *= 1 - s * .3 * (1 + Math.cos(b / h * 1.7)); } else if (t < .46) e += .8 * h * sm(1.7 * h, 2.5 * h, d); else if (t < .54) { const r = L3(a - w / 2, b - q / 2), s = q * .3; e += -1.0 * h * (1 - sm(s - .5 * h, s + .3 * h, r)) + .5 * h * (1 - sm(s * .55, s * .55 + .6 * h, r)); }
    const x = Math.min(a, w - a) - 2.3 * h, y = Math.min(b, q - b) - 2.3 * h; e += .6 * h * (1 - sm(.55 * h, 1.05 * h, L3(x, y))); return [e * f, 1 + (k - 1) * f];
  }
  function rocha(p, h, q) {
    const g = fb(p[0] / q * .9, p[1] / q * .9, p[2] / q * .9), [, f, id] = voro(p[0] / q + g * .5, p[1] / q * 1.25 + g * .5, p[2] / q), [, f2] = voro(p[0] / q * 2.7 + 7, p[1] / q * 2.7, p[2] / q * 2.7), r = 1 - sm(.0, .10, f), r2 = (1 - sm(0, .07, f2)) * .45;
    const e = (id - .5) * 2.2 * h - r * 2.4 * h - r2 * 1.2 * h + ruido(p[0] / q * 5, p[1] / q * 5, p[2] / q * 5) * .8 * h, aceso = r * sm(.10, .30, ruido(p[0] / q * .5 + 3, p[1] / q * .5, p[2] / q * .5)); return [e, (.82 + id * .36) * (1 - .55 * Math.max(r, r2)), aceso, LAVA];
  }
  function pele(p, h, q, c) {
    const g = fb(p[0] / q * .6, p[1] / q * .6, p[2] / q * .6), a = 1 - Math.abs(ruido(p[0] / q * .9 + g, p[1] / q * .45 + g, p[2] / q * .9)) * 2.6, veia = sm(.62, .96, a), [f1, , id] = voro(p[0] / q * 1.5 + 3, p[1] / q * 1.5, p[2] / q * 1.5), onde = sm(-.05, .25, ruido(p[0] / q * .35 + 9, p[1] / q * .35, p[2] / q * .35)), v = (1 - sm(.08, .36 + id * .1, f1)) * onde, ruga = Math.sin((p[1] + g * q * .8) / q * 13) * .5 + .5;
    const e = veia * 1.5 * h + v * 2.0 * h * (.5 + id) + ruga * .55 * h * (1 - onde) + ruido(p[0] / q * 6, p[1] / q * 6, p[2] / q * 6) * .5 * h; return [e, (.62 + .55 * (g + .5)) * (1 - .32 * veia) * (1 + v * .45) * (.86 + .2 * ruga), v * (id > .62 ? 1 : 0) * (c === 'MK' ? .3 : .9) * sm(.5, .9, v), SEIVA];
  }
  function louca(p, h, q) { const g = ruido(p[0] / q * .55, p[1] / q * .4, p[2] / q * .55) + .35 * ruido(p[0] / q * 1.3 + 4, p[1] / q * 1.1, p[2] / q * 1.3), u = g * 3.2, d = Math.abs(u - Math.round(u)), t = 1 - sm(.045, .10, d), b = 1 - sm(.13, .17, Math.abs(d - .2) * 2.4 + .1); return [-(1 - sm(.09, .16, d)) * .9 * h + t * 1.0 * h, 1 - .14 * b, t * (Math.round(u) & 1 ? 1 : .0), OURO]; }

  function modela({ partes, esc }, orc) { // orc: quantos triângulos sobram no fim; a malha de trabalho tem umas 12 vezes isso
    const arma = esc >= 7, gente = esc === 5; let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = (x, y, z) => new THREE.Vector3(x, y, z);
    const l = partes.map(([g0, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sy = 1]) => { const g = g0.index ? g0.toNonIndexed() : g0.clone(); g.applyMatrix4(M4.compose(V(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), V(1, sy, 1))); const p = g.attributes.position.array; for (let i = 0; i < p.length; i++) { lo[i % 3] = Math.min(lo[i % 3], p[i]); hi[i % 3] = Math.max(hi[i % 3], p[i]); } return [g, c, g0]; });
    const Lm = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]), area = l.reduce((s, [g]) => { const a = g.attributes.position.array; for (let i = 0; i < a.length; i += 9) { const x = a[i + 3] - a[i], y = a[i + 4] - a[i + 1], z = a[i + 5] - a[i + 2], u = a[i + 6] - a[i], v = a[i + 7] - a[i + 1], w = a[i + 8] - a[i + 2]; s += L3(y * w - z * v, z * u - x * w, x * v - y * u) / 2; } return s; }, 0), fino = Math.sqrt(area / (orc * 12 * .433)), h = Math.max(arma ? Lm / 260 : Math.max(Lm / 190, .0085), fino), O = { p: [], n: [], c: [], m: [], d: [], i: [], f: [] }, desg = lin('#77746e');
    for (const [g, c, g0] of l) {
      const a = g.attributes.position.array, b = g.attributes.normal.array, ed0 = g.attributes.ed, tom = g.attributes.tom, [hx, me, ru, em, cl = 0] = C[c] || [c, 0, .85, 0], base = lin(hx), W = new Map(), p = [], n = [], ed = [], tons = []; let T = [];
      const solda = (x, y, z, u, v, w, e) => { const K = `${Math.round(x * 2e4)},${Math.round(y * 2e4)},${Math.round(z * 2e4)},${Math.round(u * 40)},${Math.round(v * 40)},${Math.round(w * 40)}`; let i = W.get(K); if (i === undefined) { i = p.length; W.set(K, i); p.push([x, y, z]); n.push([u, v, w]); ed.push(e); } return i; };
      for (let i = 0; i < a.length; i += 9) { const t = [0, 3, 6].map(q => solda(a[i + q], a[i + q + 1], a[i + q + 2], b[i + q], b[i + q + 1], b[i + q + 2], ed0 ? ed0.array[(i + q) / 3] : g0.edge && g0.edge[(i + q) / 3] ? .8 : 0)); if (tom) t.forEach((v, e) => { tons[v] = [tom.array[i + e * 3], tom.array[i + e * 3 + 1], tom.array[i + e * 3 + 2]]; }); if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) T.push(t); }
      const tam = p.reduce((s, q) => [Math.min(s[0], q[0]), Math.max(s[1], q[0]), Math.min(s[2], q[1]), Math.max(s[3], q[1]), Math.min(s[4], q[2]), Math.max(s[5], q[2])], [1e9, -1e9, 1e9, -1e9, 1e9, -1e9]), D = [tam[1] - tam[0], tam[3] - tam[2], tam[5] - tam[4]].sort((x, y) => y - x);
      const modo = em > .5 ? 0 : PEDRA.has(c) ? 2 : PELE.has(c) ? 3 : c === 'AP' ? 4 : !arma && !gente && (CHAPA.has(c) || (c[0] === '#')) && D[1] > h * 14 ? 1 : 0; let tinta = null, extra = null;
      if (modo) {
        const alvo = Math.max(fino, h * (modo === 1 ? .62 : .85)); // aresta máxima
        for (let r = 0; r < 9; r++) { const mid = new Map(), novo = []; let fez = 0; const meio = (i, j) => { const K = i < j ? i * 4194304 + j : j * 4194304 + i; let k = mid.get(K); if (k === undefined) { k = p.length; mid.set(K, k); const A = p[i], B = p[j], N = [n[i][0] + n[j][0], n[i][1] + n[j][1], n[i][2] + n[j][2]], q = L3(...N) || 1; p.push([(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2]); n.push(N.map(v => v / q)); ed.push((ed[i] + ed[j]) / 2); } return k; }, longo = (i, j) => L3(p[i][0] - p[j][0], p[i][1] - p[j][1], p[i][2] - p[j][2]) > alvo * 1.35;
          for (const [i, j, k] of T) { const A = longo(i, j), B = longo(j, k), D2 = longo(k, i), q = A + B + D2; if (!q) { novo.push([i, j, k]); continue; } fez = 1; const x = A && meio(i, j), y = B && meio(j, k), z = D2 && meio(k, i); if (q === 3) novo.push([i, x, z], [x, j, y], [z, y, k], [x, y, z]); else if (q === 1) A ? novo.push([i, x, k], [x, j, k]) : B ? novo.push([i, j, y], [i, y, k]) : novo.push([i, j, z], [z, j, k]); else !A ? novo.push([i, j, y], [i, y, z], [z, y, k]) : !B ? novo.push([i, x, z], [x, j, k], [x, k, z]) : novo.push([x, j, y], [i, x, y], [i, y, k]); }
          T = novo; if (!fez) break; }
        // distância até a quina viva mais próxima: ali o relevo zera, para a peça não abrir
        const N = p.length, viz = Array.from({ length: N }, () => []), ar = new Map(); for (const t of T) for (let q = 0; q < 3; q++) { const i = t[q], j = t[(q + 1) % 3], K = i < j ? i * 4194304 + j : j * 4194304 + i; ar.set(K, (ar.get(K) || 0) + 1); viz[i].push(j); viz[j].push(i); }
        const dist = new Float32Array(N).fill(1e9), fila = []; for (const [K, q] of ar) if (q === 1) for (const i of [Math.floor(K / 4194304), K % 4194304]) if (dist[i]) { dist[i] = 0; fila.push(i); }
        for (let q = 0; q < fila.length; q++) { const i = fila[q]; if (dist[i] > h * 4) continue; for (const j of viz[i]) { const d = dist[i] + L3(p[i][0] - p[j][0], p[i][1] - p[j][1], p[i][2] - p[j][2]); if (d < dist[j] - 1e-6) { dist[j] = d; fila.push(j); } } }
        const q = modo === 1 ? Math.max(h * 13, Math.min(D[1] * .36, h * 26)) : modo === 2 ? clamp(D[1] * .42, h * 9, h * 26) : modo === 3 ? clamp(D[1] * .3, h * 8, h * 22) : clamp(D[1] * .5, h * 12, h * 34), hk = Math.min(h, D[2] * .09); tinta = new Float32Array(N); extra = [];
        const r = p.map((v, i) => { const m = sm(0, h * (modo === 1 ? 1.6 : 2.4), dist[i]), R = modo === 1 ? chapa(v, n[i], h, q) : modo === 2 ? rocha(v, hk, q) : modo === 3 ? pele(v, hk, q, c) : louca(v, hk, q); tinta[i] = R[1]; extra[i] = R[2] ? [R[2], R[3]] : null; return R[0] * m; }); for (let i = 0; i < N; i++) for (let e = 0; e < 3; e++) p[i][e] += n[i][e] * r[i];
        const nn = p.map(() => [0, 0, 0]); for (const [i, j, k] of T) { const A = p[i], B = p[j], G = p[k], x1 = B[0] - A[0], y1 = B[1] - A[1], z1 = B[2] - A[2], x2 = G[0] - A[0], y2 = G[1] - A[1], z2 = G[2] - A[2], N3 = [y1 * z2 - z1 * y2, z1 * x2 - x1 * z2, x1 * y2 - y1 * x2]; for (const v of [i, j, k]) for (let e = 0; e < 3; e++) nn[v][e] += N3[e]; }
        for (let i = 0; i < N; i++) { const q = L3(...nn[i]); if (q > 1e-14) { const s = nn[i][0] * n[i][0] + nn[i][1] * n[i][1] + nn[i][2] * n[i][2] < 0 ? -1 : 1; n[i] = nn[i].map(v => v / q * s); } }
        for (let i = 0; i < N; i++) { let s = 0, w = 0; for (const j of viz[i]) { const d = L3(p[j][0] - p[i][0], p[j][1] - p[i][1], p[j][2] - p[i][2]) || 1; s += ((p[j][0] - p[i][0]) * n[i][0] + (p[j][1] - p[i][1]) * n[i][1] + (p[j][2] - p[i][2]) * n[i][2]) / d; w++; } ed[i] = clamp((dist[i] < h * .3 ? .7 : 0) - s / (w || 1) * 1.9, -1, 1); }
      }
      const o = O.p.length / 3; for (let i = 0; i < p.length; i++) { const w = !modo && em < .5 && ed[i] > .5 && !g.attributes.ed && CHAPA.has(c) ? .2 : 0, t = tinta ? tinta[i] : 1, x = extra && extra[i], k = x ? x[0] : 0, z = x && x[1]; const mix = (v, e) => k ? v + (z[e] - v) * k : v; O.p.push(...p[i]); O.n.push(...n[i]); if (tom) O.c.push(...tons[i]); else O.c.push(mix((base.r + (desg.r - base.r) * w) * t, 0), mix((base.g + (desg.g - base.g) * w) * t, 1), mix((base.b + (desg.b - base.b) * w) * t, 2)); O.m.push(mix(me, 3), mix(ru, 4), k > .5 ? z[5] * k : em); O.d.push(cl, ed[i]); }
      const alvoI = modo || gente ? O.i : O.f; for (const t of T) alvoI.push(t[0] + o, t[1] + o, t[2] + o); // f: peças lisas, enxugadas à parte para as curvas continuarem redondas
    }
    return { O, Lm, lo, hi, arma, gente };
  }
  // Sombra de contato: marca os voxels ocupados e solta 40 raios por vértice
  const RAIOS = Array.from({ length: 40 }, (_, i) => { const y = 1 - (i + .5) / 20, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
  function sombra(pd, id, p, n, nv) {
    const G = 128, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < pd.length; i++) { lo[i % 3] = Math.min(lo[i % 3], pd[i]); hi[i % 3] = Math.max(hi[i % 3], pd[i]); } const c = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / (G - 4), oc = new Uint8Array(G * G * G), K = (x, y, z) => ((x - lo[0]) / c + 2 | 0) + ((y - lo[1]) / c + 2 | 0) * G + ((z - lo[2]) / c + 2 | 0) * G * G;
    for (let t = 0; t < id.length; t += 3) { const A = id[t] * 3, B = id[t + 1] * 3, D = id[t + 2] * 3, l = Math.max(L3(pd[A] - pd[B], pd[A + 1] - pd[B + 1], pd[A + 2] - pd[B + 2]), L3(pd[A] - pd[D], pd[A + 1] - pd[D + 1], pd[A + 2] - pd[D + 2])), m = Math.min(60, Math.ceil(l / c) + 1); for (let a = 0; a <= m; a++) for (let b = 0; b <= m - a; b++) { const u = a / m, v = b / m, w = 1 - u - v; oc[K(pd[A] * w + pd[B] * u + pd[D] * v, pd[A + 1] * w + pd[B + 1] * u + pd[D + 1] * v, pd[A + 2] * w + pd[B + 2] * u + pd[D + 2] * v)] = 1; } }
    const ao = new Float32Array(nv); for (let i = 0; i < nv; i++) { let s = 0, w = 0; const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], a = n[i * 3], b = n[i * 3 + 1], g = n[i * 3 + 2]; for (const d of RAIOS) { const k = d[0] * a + d[1] * b + d[2] * g; if (k < .12) continue; w += k; for (let q = 1.4; q < 20; q *= 1.32) { const X1 = x + (a * 1.7 + d[0] * q) * c, Y1 = y + (b * 1.7 + d[1] * q) * c, Z1 = z + (g * 1.7 + d[2] * q) * c; if (X1 < lo[0] || Y1 < lo[1] || Z1 < lo[2] || X1 > hi[0] || Y1 > hi[1] || Z1 > hi[2]) break; if (oc[K(X1, Y1, Z1)]) { s += k * (1 - q / 24); break; } } } ao[i] = clamp(1.04 - s / (w || 1) * 1.12, .06, 1); } return ao;
  }
  const blocos = [], tabela = [], vistos = new Map(); let pos = 0;
  const poe = b => { const o = pos; blocos.push(b); pos += b.length; while (pos & 3) { blocos.push(Buffer.alloc(1)); pos++; } return [o, b.length]; };
  function grava(o, alvo, leve) {
    if (!o) return -1; if (vistos.has(o)) return vistos.get(o); const id = tabela.length; vistos.set(o, id); tabela.push(null); if (id % S !== PARTE) return id; const { O, Lm } = modela(o, alvo), nv = O.p.length / 3, at = new Float32Array(nv * 7), P0 = new Float32Array(O.p); for (let i = 0; i < nv; i++) { at.set([O.n[i * 3], O.n[i * 3 + 1], O.n[i * 3 + 2], Math.sqrt(O.c[i * 3]), Math.sqrt(O.c[i * 3 + 1]), Math.sqrt(O.c[i * 3 + 2]), O.m[i * 3 + 2]], i * 7); }
    let F = new Uint32Array(O.f); const n3 = v => Math.floor(v / 3) * 3, r = []; let I = new Uint32Array(O.i); O.i = Array.from(I); for (const v of F) O.i.push(v); for (const [a, erro] of [[alvo, .02], ...(leve ? [[leve, .05]] : [])]) {
      const enx = (X, q, e) => X.length > q ? MS.simplifyWithAttributes(X, P0, 3, at, 7, [.45, .45, .45, .8, .8, .8, .5], null, n3(q), e)[0] : X; F = enx(F, a * 3 * (I.length ? .45 : 1), erro > .03 ? erro : .012); I = enx(I, Math.max(a * 3 - F.length, a * 1.2), erro);
      const J = new Uint32Array(I.length + F.length); J.set(I); J.set(F, I.length); const [mapa, cont] = ME.reorderMesh(J, true, true), p = new Float32Array(cont * 3), n = new Float32Array(cont * 3), volta = new Uint32Array(cont); for (let i = 0; i < nv; i++) if (mapa[i] !== 0xffffffff) volta[mapa[i]] = i; for (let i = 0; i < cont; i++) for (let e = 0; e < 3; e++) { p[i * 3 + e] = O.p[volta[i] * 3 + e]; n[i * 3 + e] = O.n[volta[i] * 3 + e]; }
      const ao = sombra(O.p, O.i, p, n, cont), lo = [0, 1, 2].map(e => { let m = 1e9; for (let i = e; i < p.length; i += 3) m = Math.min(m, p[i]); return m; }); let ex = 0; for (let i = 0; i < p.length; i++) ex = Math.max(ex, p[i] - lo[i % 3]);
      const V = new DataView(new ArrayBuffer(cont * 20)), b8 = v => Math.round(clamp(v, 0, 1) * 63) * 255 / 63; for (let i = 0; i < cont; i++) { const v = volta[i], q = i * 20; for (let e = 0; e < 3; e++) { V.setUint16(q + e * 2, Math.round((p[i * 3 + e] - lo[e]) / ex * 8191) << 3, true); V.setInt8(q + 8 + e, Math.round(n[i * 3 + e] * 63) * 2); V.setUint8(q + 12 + e, b8(Math.sqrt(O.c[v * 3 + e]))); } V.setUint8(q + 6, O.d[v * 2]); V.setInt8(q + 7, Math.round(O.d[v * 2 + 1] * 15) * 8); V.setUint8(q + 11, b8(ao[i])); V.setUint8(q + 15, b8(O.m[v * 3])); V.setUint8(q + 16, b8(O.m[v * 3 + 1])); V.setUint8(q + 17, b8(O.m[v * 3 + 2] / 4)); }
      const vb = poe(Buffer.from(ME.encodeVertexBuffer(new Uint8Array(V.buffer), cont, 20))), ib = poe(Buffer.from(ME.encodeIndexBuffer(new Uint8Array(J.buffer, J.byteOffset, J.byteLength), J.length, 4))); r.push([cont, J.length, ...vb, ...ib, lo.map(v => +v.toFixed(5)), +ex.toFixed(5), o.esc]);
    }
    tabela[id] = r; return id;
  }
  const sai = { GEO: {}, VM: {}, CHUNK: [], tabela }, PRED = new Set(['central', 'quartel', 'fabrica', 'hangar', 'silo']), INF = /^(soldado|medico|atirador|incendiario|guardiao|granadeiro|perna|canela)/, LEVE = /_l$/;
  for (const n of Object.getOwnPropertyNames(FVM.GEO)) {
    const g = FVM.GEO[n][FAC]; if (!g || (FAC === 1 && g === FVM.GEO[n][0]) || (FAC && (LEVE.test(n) || /_g\d$/.test(n)))) continue; // só a Colônia tem versões leves esculpidas à parte
    const [a, b] = LEVE.test(n) ? [/^(perna|canela)/.test(n) ? 900 : 6000, 0] : /^(perna|canela)/.test(n) ? [6000, 0] : INF.test(n) ? [FAC ? 26000 : 54000, FAC ? 4000 : 0] : PRED.has(n) ? [30000, 6000] : [16000, 3000]; sai.GEO[n] = grava(g, a, b);
  }
  for (const n in FVM.VM) if (FVM.VM[n][FAC]) sai.VM[n] = grava(FVM.VM[n][FAC], FAC ? 22000 : 30000, 0); sai.CHUNK = FVM.CHUNK[FAC].map(g => grava(g, 700, 0));
  if (!FAC) { sai.O = FVM.O; sai.partes = {}; for (const n in FVM.partes) { const p = FVM.partes[n]; sai.partes[n] = { z: p.z, y: p.y, eixo: p.eixo }; for (const m of ['base', 'pente', 'mov', 'maoD', 'maoE']) sai.partes[n][m] = grava(p[m], m === 'base' ? 30000 : 10000, 0); } }
  fs.writeFileSync(process.env.SAIDA + '.json', JSON.stringify(sai)); fs.writeFileSync(process.env.SAIDA + '.bin', Buffer.concat(blocos));
}
