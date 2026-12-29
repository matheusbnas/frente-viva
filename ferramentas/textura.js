/* Frente Viva: redesenha um modelo importado em imagens só dele, usado por importa.js.
   Os arquivos de fora costumam ter vários materiais e texturas que se repetem. Aqui a superfície inteira é aberta numa folha única (xatlas)
   e cada ponto da folha recebe: iC cor, iN relevo (normal no espaço do modelo), iM sombra de contato, aspereza e metal, e iL luz própria, se houver.
   Assim cada prédio sai num desenho só, e o relevo original aparece sem precisar de mais triângulos. */
'use strict';
const { comprime, sombra } = require('./comprime.js');
const QUENTE = [1, .53, .20], BRILHO = 1.9; // luz das janelas da Colônia (WL, em public/models.js)
const SOMBRA = 512, L3 = Math.hypot, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const linear = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, byte = v => Math.round(clamp(v, 0, 1) * 255), tela = v => byte(Math.pow(clamp(v, 0, 1), 1 / 2.2)); // o shader desfaz com pow(2.2)

// Chama faz(ponto, triângulo, pesos) para cada ponto da folha coberto por um triângulo
function risca(uv, I, W, faz) {
  const feito = new Uint8Array(W * W);
  for (let t = 0; t < I.length; t += 3) {
    const [ax, ay, bx, by, cx, cy] = [0, 1, 2].flatMap(e => [uv[I[t + e] * 2] * W - .5, uv[I[t + e] * 2 + 1] * W - .5]), D = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (Math.abs(D) < 1e-9) continue;
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), x1 = Math.min(W - 1, Math.floor(Math.max(ax, bx, cx))), y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy))), y1 = Math.min(W - 1, Math.floor(Math.max(ay, by, cy)));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const o = y * W + x; if (feito[o]) continue; const v = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / D, w = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / D, u = 1 - v - w; if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue; feito[o] = 1; faz(o, t, u, v, w); }
  }
  return feito;
}
// Espalha a borda de cada pedaço pelo vazio em volta, para a imagem reduzida não puxar preto
function espalha(feito, W, imagens) {
  const fila = new Int32Array(W * W); let n = 0; for (let i = 0; i < W * W; i++) if (feito[i]) fila[n++] = i; if (!n) throw new Error('a folha de textura ficou vazia');
  for (let q = 0; q < n; q++) { const i = fila[q], x = i % W; for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < W * W && !feito[j]) { feito[j] = 1; for (const [d, c] of imagens) for (let e = 0; e < c; e++) d[j * c + e] = d[i * c + e]; fila[n++] = j; } }
}

module.exports = async function textura(M, { sharp, watlas, MS, ME, poe, imagem, TRI, LEVE, avisos, acende, LADO }) {
  const MEIO = LADO / 2;
  // 1. Uma malha só, soldada
  let P = [], N = [], UV = [], C = [], G = [], I = []; const W = new Map();
  M.forEach((g, m) => { const id = []; for (let i = 0; i < g.p.length / 3; i++) { const v = [g.p[i * 3], g.p[i * 3 + 1], g.p[i * 3 + 2], g.n[i * 3], g.n[i * 3 + 1], g.n[i * 3 + 2], ...(g.uv ? [g.uv[i * 2], g.uv[i * 2 + 1]] : [0, 0]), ...(g.c ? [g.c[i * 3], g.c[i * 3 + 1], g.c[i * 3 + 2]] : [1, 1, 1])], K = m + ':' + v.map(q => Math.round(q * 2e4)).join(); let o = W.get(K); if (o === undefined) { o = G.length; W.set(K, o); P.push(v[0], v[1], v[2]); N.push(v[3], v[4], v[5]); UV.push(v[6], v[7]); C.push(v[8], v[9], v[10]); G.push(m); } id.push(o); }
    for (let i = 0; i < g.i.length; i += 3) { const [a, b, c] = [id[g.i[i]], id[g.i[i + 1]], id[g.i[i + 2]]]; if (a !== b && b !== c && a !== c) I.push(a, b, c); } });
  I = new Uint32Array(I); P = new Float32Array(P);
  if (I.length > TRI * 3) { // escala da UV em metros, para o peso não depender de quantas vezes a textura se repete
    const esc = M.map(g => { let au = 0; if (g.uv) for (let i = 0; i < g.i.length; i += 3) { const [A, B, D] = [g.i[i] * 2, g.i[i + 1] * 2, g.i[i + 2] * 2]; au += Math.abs((g.uv[B] - g.uv[A]) * (g.uv[D + 1] - g.uv[A + 1]) - (g.uv[B + 1] - g.uv[A + 1]) * (g.uv[D] - g.uv[A])) / 2; } return au ? Math.sqrt(g.area / au) : 0; });
    const at = new Float32Array(G.length * 8); for (let i = 0; i < G.length; i++) at.set([N[i * 3], N[i * 3 + 1], N[i * 3 + 2], UV[i * 2] * esc[G[i]], UV[i * 2 + 1] * esc[G[i]], C[i * 3], C[i * 3 + 1], C[i * 3 + 2]], i * 8);
    I = MS.simplifyWithAttributes(I, P, 3, at, 8, [.4, .4, .4, .3, .3, .5, .5, .5], null, TRI * 3, .05)[0]; if (I.length > TRI * 3.6) avisos.add(`só deu para reduzir a ${I.length / 3} triângulos; simplifique no Blender`);
  }

  // 2. Folha
  const A = new watlas.Atlas(), usa = new Map(), va = [], nI = I.map(i => { let o = usa.get(i); if (o === undefined) { o = va.length; usa.set(i, o); va.push(i); } return o; });
  A.addMesh({ vertexPositionData: new Float32Array(va.flatMap(i => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]])), vertexCount: va.length, vertexPositionStride: 12, vertexNormalData: new Float32Array(va.flatMap(i => [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]])), vertexNormalStride: 12, indexData: nI, indexCount: nI.length });
  A.generate({}, { resolution: LADO, padding: 6, bilinear: true }); if (A.atlasCount !== 1) throw new Error('a folha de textura não coube numa imagem só');
  const me = A.getMesh(0), J = new Uint32Array(me.indexCount), nv = me.vertexCount, uv = new Float32Array(nv * 2), de = new Uint32Array(nv); me.getIndexArray(J); for (let i = 0; i < nv; i++) { const v = me.getVertex(i); de[i] = va[v.xref]; uv[i * 2] = v.uv[0] / A.width; uv[i * 2 + 1] = v.uv[1] / A.height; } A.delete();

  // 3. Texturas de origem, reduzidas até um ponto delas valer um ponto da folha
  let au = 0, area = 0; for (let t = 0; t < J.length; t += 3) { const [a, b, c] = [J[t] * 2, J[t + 1] * 2, J[t + 2] * 2]; au += Math.abs((uv[b] - uv[a]) * (uv[c + 1] - uv[a + 1]) - (uv[b + 1] - uv[a + 1]) * (uv[c] - uv[a])) / 2; } for (const g of M) area += g.area;
  const ponto = Math.sqrt(area / (au * LADO * LADO)), mats = await Promise.all(M.map(async g => {
    const m = g.mat; let s = 0; if (g.uv) for (let i = 0; i < g.i.length; i += 3) { const [a, b, c] = [g.i[i] * 2, g.i[i + 1] * 2, g.i[i + 2] * 2]; s += Math.abs((g.uv[b] - g.uv[a]) * (g.uv[c + 1] - g.uv[a + 1]) - (g.uv[b + 1] - g.uv[a + 1]) * (g.uv[c] - g.uv[a])) / 2; }
    const lado = Math.sqrt(s / (g.area || 1)) * ponto, le = n => m && g.uv && m[`get${n}Texture`]() ? imagem(sharp, m[`get${n}Texture`](), m[`get${n}TextureInfo`](), lado) : null, [cor, mr, rel, luz] = await Promise.all(['BaseColor', 'MetallicRoughness', 'Normal', 'Emissive'].map(le)), x = m && m.getExtension('KHR_materials_emissive_strength');
    return { cor, mr, rel, luz, fc: m ? m.getBaseColorFactor() : [.6, .6, .6, 1], fm: m ? m.getMetallicFactor() : 0, fr: m ? m.getRoughnessFactor() : .8, fl: (m ? m.getEmissiveFactor() : [0, 0, 0]).map(v => v * (x ? x.getEmissiveStrength() : 1)), fn: m ? m.getNormalScale() : 1 };
  }));

  // 4. Pinta a folha
  const n2 = LADO * LADO, cor = Buffer.alloc(n2 * 3), rel = Buffer.alloc(n2 * 3), mat = Buffer.alloc(n2 * 3), temLuz = acende || mats.some(m => Math.max(...m.fl) > .01), luz = temLuz ? Buffer.alloc(n2 * 3) : null; let ult = -1, a, b, c, m, T, B;
  const feito = risca(uv, J, LADO, (o, t, u, v, w) => {
    if (t !== ult) { ult = t; a = de[J[t]]; b = de[J[t + 1]]; c = de[J[t + 2]]; m = mats[G[a]]; T = null;
      if (m.rel) { const p = i => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], [pa, pb, pc] = [p(a), p(b), p(c)], u1 = UV[b * 2] - UV[a * 2], v1 = UV[b * 2 + 1] - UV[a * 2 + 1], u2 = UV[c * 2] - UV[a * 2], v2 = UV[c * 2 + 1] - UV[a * 2 + 1], d = u1 * v2 - u2 * v1; if (Math.abs(d) > 1e-14) { T = [0, 1, 2].map(e => ((pb[e] - pa[e]) * v2 - (pc[e] - pa[e]) * v1) / d); B = [0, 1, 2].map(e => ((pb[e] - pa[e]) * u2 - (pc[e] - pa[e]) * u1) / d); } } } // B aponta para o alto da imagem, como no glTF
    const x = UV[a * 2] * u + UV[b * 2] * v + UV[c * 2] * w, y = UV[a * 2 + 1] * u + UV[b * 2 + 1] * v + UV[c * 2 + 1] * w, k = o * 3, q = m.cor && m.cor(x, y), r = m.mr && m.mr(x, y);
    const j = acende && q ? clamp((Math.min(q[0], q[1], q[2]) * 255 - acende + 10) / 20, 0, 1) : 0; // janela: ponto quase branco na textura
    for (let e = 0; e < 3; e++) cor[k + e] = tela(((q ? linear(q[e]) : 1) * (1 - j) + QUENTE[e] * .5 * j) * m.fc[e] * (C[a * 3 + e] * u + C[b * 3 + e] * v + C[c * 3 + e] * w));
    mat[k + 1] = byte(Math.max(.05, m.fr * (r ? r[1] : 1))); mat[k + 2] = byte(m.fm * (r ? r[2] : 1));
    if (luz) { const l = m.luz && m.luz(x, y); for (let e = 0; e < 3; e++) luz[k + e] = tela((m.fl[e] * (l ? linear(l[e]) : 1) + QUENTE[e] * BRILHO * j) / 4); }
    let n = [0, 1, 2].map(e => N[a * 3 + e] * u + N[b * 3 + e] * v + N[c * 3 + e] * w), l = L3(...n) || 1; n = n.map(z => z / l);
    if (T) { const s = m.rel(x, y), sx = (s[0] * 2 - 1) * m.fn, sy = (s[1] * 2 - 1) * m.fn, sz = Math.max(.05, s[2] * 2 - 1), reto = z => { const d = z[0] * n[0] + z[1] * n[1] + z[2] * n[2], h = [z[0] - n[0] * d, z[1] - n[1] * d, z[2] - n[2] * d], j = L3(...h) || 1; return h.map(f => f / j); }, tt = reto(T), bb = reto(B); n = [0, 1, 2].map(e => tt[e] * sx + bb[e] * sy + n[e] * sz); l = L3(...n) || 1; n = n.map(z => z / l); }
    for (let e = 0; e < 3; e++) rel[k + e] = byte(n[e] * .5 + .5);
  });

  // 5. Sombra de contato, numa folha menor
  const sp = [], sn = [], so = [], fs = risca(uv, J, SOMBRA, (o, t, u, v, w) => { const [i, j, k] = [de[J[t]], de[J[t + 1]], de[J[t + 2]]]; so.push(o); for (let e = 0; e < 3; e++) { sp.push(P[i * 3 + e] * u + P[j * 3 + e] * v + P[k * 3 + e] * w); sn.push(N[i * 3 + e] * u + N[j * 3 + e] * v + N[k * 3 + e] * w); } }), ao = sombra(P, I, sp, sn, so.length), som = Buffer.alloc(SOMBRA * SOMBRA); so.forEach((o, i) => { som[o] = byte(ao[i]); });
  espalha(fs, SOMBRA, [[som, 1]]); espalha(feito, LADO, [[cor, 3], [rel, 3], [mat, 3], ...(luz ? [[luz, 3]] : [])]);
  const cru = (d, l, c = 3) => sharp(d, { raw: { width: l, height: l, channels: c } }), [md, sd] = await Promise.all([cru(mat, LADO).resize(MEIO, MEIO).raw().toBuffer(), cru(som, SOMBRA, 1).resize(MEIO, MEIO).extractChannel(0).raw().toBuffer()]); for (let i = 0; i < MEIO * MEIO; i++) md[i * 3] = sd[i];
  const web = (s, q) => s.webp({ quality: q, smartSubsample: true, effort: 5 }).toBuffer(), fotos = await Promise.all([web(cru(cor, LADO), 86), web(cru(rel, LADO), 86), web(cru(md, MEIO), 86), ...(luz ? [web(cru(luz, LADO).resize(MEIO, MEIO), 86)] : [])]);
  const O = { p: [], n: [], c: new Array(nv * 3).fill(1), m: [], d: [], i: Array.from(J), f: [], uv }; for (let i = 0; i < nv; i++) { const q = de[i] * 3; O.p.push(P[q], P[q + 1], P[q + 2]); O.n.push(N[q], N[q + 1], N[q + 2]); O.m.push(0, 1, 0); O.d.push(4, 0); }
  const l = comprime(MS, ME, O, { alvo: TRI * 1.2, leve: LEVE, esc: 1, poe }), t = {}; ['iC', 'iN', 'iM', 'iL'].forEach((n, i) => { if (fotos[i]) t[n] = poe(fotos[i]); });
  console.log(`  imagens: ${['cor', 'relevo', 'material', 'luz'].filter((_, i) => fotos[i]).map((n, i) => `${n} ${(fotos[i].length / 1024).toFixed(0)} KB`).join(', ')}`);
  return { l, t, ...(M.some(g => g.mat && g.mat.getDoubleSided()) ? { dupla: 1 } : {}) };
};
