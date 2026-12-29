/* Frente Viva: importador de modelos prontos (Fab, Blender, Poly Haven...). Lê importados/lista.json e grava public/a/importados.bin.
   Os modelos do próprio jogo não são tocados: apagar importados.bin desfaz tudo.
   Acabamento "textura": o modelo é redesenhado em imagens só dele (cor, relevo, material e luz) por textura.js, e fica nítido de perto.
   Acabamentos "gasto" e "chapas": o modelo recebe a pintura do jogo, feita por vértice. A malha é subdividida, cada ponto pega a cor da textura e só depois os triângulos são enxugados.
   Itens ativos vão para importados.bin, que todo jogador baixa; os de teste vão para importados_teste.bin, que só ?importados pede.
   Uso:  npm install --no-save meshoptimizer@1.3.0 @gltf-transform/core @gltf-transform/extensions draco3dgltf sharp watlas
         node ferramentas/importa.js */
'use strict';
const fs = require('fs'), path = require('path'), { comprime } = require('./comprime.js'), textura = require('./textura.js'), { DEF, RACAS } = require('../public/sim.js');
const raiz = path.join(__dirname, '..'), pasta = path.join(raiz, 'importados'), SAIDA = [true, false].map(ativo => [ativo, path.join(raiz, 'public', 'a', ativo ? 'importados.bin' : 'importados_teste.bin')]);
const PREDIOS = ['quartel', 'fabrica', 'hangar', 'silo', 'central', 'torre'];
// Peças que giram: nome no jogo, comprimento padrão em metros e onde fica o eixo, da ponta da frente (0) até o fundo (1). O tiro da Torre sai a 2,4 m do eixo.
const MOVEL = { central: { n: 'central_gira', largo: 2.8, eixo: .5 }, torre: { n: 'torre2', largo: 3.3, eixo: .73 } };
const ACABAMENTO = { textura: 4, gasto: 3, chapas: 0 }; // classe de pintura em public/models.js
const CORPO = { TRI: 30000, LEVE: 6000, lado: 2048 }, PECA = { TRI: 16000, LEVE: 3000, lado: 1024 }, L3 = Math.hypot, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const linear = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;

function confere(it, i) {
  const erro = t => { throw new Error(`item ${i + 1} da lista (${it.arquivo || 'sem arquivo'}): ${t}`); };
  if (typeof it.arquivo !== 'string' || !/\.(glb|gltf)$/i.test(it.arquivo)) erro('"arquivo" precisa ser .glb ou .gltf; converta FBX no Blender');
  const acha = a => { const c = path.resolve(pasta, a); if (!c.startsWith(pasta + path.sep)) erro('o arquivo precisa ficar dentro da pasta importados/'); if (!fs.existsSync(c)) erro('arquivo não encontrado: ' + a); return c; }; it.caminho = acha(it.arquivo);
  if (!PREDIOS.includes(it.substitui)) erro('"substitui" aceita: ' + PREDIOS.join(', '));
  if (!RACAS[it.faccao]) erro('"faccao" vai de 0 a ' + (RACAS.length - 1));
  if (!it.licenca) erro('preencha "licenca", por exemplo "CC0" ou "Fab Standard"');
  it.acabamento = it.acabamento || 'textura'; if (!(it.acabamento in ACABAMENTO)) erro('"acabamento" aceita: ' + Object.keys(ACABAMENTO).join(', '));
  for (const [n, v] of [['giro', 0], ['escala', 1]]) { if (it[n] === undefined) it[n] = v; if (!Number.isFinite(it[n])) erro(`"${n}" precisa ser um número`); }
  if (it.escala <= 0) erro('"escala" precisa ser maior que zero');
  if (it.acende !== undefined && !(it.acende > 0 && it.acende <= 255)) erro('"acende" vai de 1 a 255');
  const m = it.movel, num = (n, v) => { if (v !== undefined && !Number.isFinite(v)) erro(`"movel.${n}" precisa ser um número`); };
  if (!MOVEL[it.substitui]) { if (m) erro('só Central e Torre têm peça que gira; tire o campo "movel"'); return it; }
  if (m === false) return it; if (!m || typeof m !== 'object') erro('Central e Torre têm uma peça que gira. Preencha "movel", ou ponha false para ficar sem ela');
  if (m.arquivo !== undefined) { if (typeof m.arquivo !== 'string' || !/\.(glb|gltf)$/i.test(m.arquivo)) erro('"movel.arquivo" precisa ser .glb ou .gltf'); m.caminho = acha(m.arquivo); }
  else { if (!Array.isArray(m.pecas) || !m.pecas.length) erro('em "movel", preencha "arquivo", ou "pecas" com os nomes dos objetos que giram'); if (m.escala !== undefined || m.altura !== undefined) erro('"movel.escala" e "movel.altura" só valem quando a peça vem em outro arquivo'); }
  num('giro', m.giro); num('escala', m.escala); num('altura', m.altura); if (m.escala <= 0) erro('"movel.escala" precisa ser maior que zero');
  if (m.eixo !== undefined && !(Array.isArray(m.eixo) && m.eixo.length === 2 && m.eixo.every(Number.isFinite))) erro('"movel.eixo" são dois números, em metros: [para o lado, para trás]');
  return it;
}

// Imagem reduzida até cada pixel cobrir mais ou menos a distância entre dois vértices: sem isso a textura vira chuvisco
async function imagem(sharp, tex, info, lado) {
  if (!tex) return null; const b = tex.getImage(); if (!b) throw new Error('textura sem imagem: ' + (tex.getName() || tex.getURI()));
  const s = sharp(Buffer.from(b)), { width: W, height: H } = await s.metadata(), k = Math.min(1, 1 / Math.max(1e-6, lado * Math.sqrt(W * H))), w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k));
  const d = await s.resize(w, h, { fit: 'fill', kernel: 'cubic' }).toColourspace('srgb').ensureAlpha().raw().toBuffer(), volta = (v, n, m) => m === 33071 ? clamp(v, 0, n - 1) : m === 33648 ? (v = ((v % (2 * n)) + 2 * n) % (2 * n), v < n ? v : 2 * n - 1 - v) : ((v % n) + n) % n;
  const mu = info.getWrapS(), mv = info.getWrapT();
  return (tu, tv) => { const x = tu * w - .5, y = tv * h - .5, a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, r = [0, 0, 0]; for (const [p, q, f] of [[a, b, (1 - u) * (1 - v)], [a + 1, b, u * (1 - v)], [a, b + 1, (1 - u) * v], [a + 1, b + 1, u * v]]) { const o = (volta(q, h, mv) * w + volta(p, w, mu)) * 4; r[0] += d[o] / 255 * f; r[1] += d[o + 1] / 255 * f; r[2] += d[o + 2] / 255 * f; } return r; };
}

// Lê um arquivo e devolve as malhas já viradas para a frente do jogo. pecas: só esses objetos; fora: todos menos esses.
async function le(caminho, pecas, fora, giro, { io }, avisos) {
  const doc = await io.read(caminho), cena = doc.getRoot().getDefaultScene() || doc.getRoot().listScenes()[0], partes = [], nomes = [];
  if (!cena) throw new Error('o arquivo não tem cena');
  const anda = (n, dentro) => { // "pecas" escolhe objetos pelo nome; sem ela entra a cena inteira
    nomes.push(n.getName()); if (fora.includes(n.getName())) return; dentro = dentro || !pecas || pecas.includes(n.getName()); const m = n.getMesh();
    if (m && dentro) { if (n.getSkin()) avisos.add('tem esqueleto: entra parado, na pose original'); for (const p of m.listPrimitives()) if (p.getMode() === 4) partes.push([p, n.getWorldMatrix()]); else avisos.add('linhas, pontos e tiras foram ignorados'); }
    n.listChildren().forEach(f => anda(f, dentro));
  };
  cena.listChildren().forEach(n => anda(n, false));
  for (const p of [...(pecas || []), ...fora]) if (!nomes.includes(p)) throw new Error(`peça "${p}" não existe. Peças do arquivo: ${nomes.join(', ')}`);
  if (!partes.length) throw new Error('nenhuma malha de triângulos encontrada');
  if (doc.getRoot().listAnimations().length) avisos.add('as animações foram ignoradas');

  // Malha no espaço do jogo: a frente do glTF é +Z, a do jogo é -Z
  const t = (180 + giro) * Math.PI / 180, co = Math.cos(t), se = Math.sin(t), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], M = [];
  for (const [p, w] of partes) {
    const mat = p.getMaterial(), info = f => { const x = mat && mat[f](); return x ? x.getTexCoord() : -1; }, canais = new Set([info('getBaseColorTextureInfo'), info('getMetallicRoughnessTextureInfo'), info('getEmissiveTextureInfo')].filter((c, i) => c >= 0 && mat[['getBaseColorTexture', 'getMetallicRoughnessTexture', 'getEmissiveTexture'][i]]()));
    if (canais.size > 1) avisos.add('texturas em canais de UV diferentes: vale o da cor'); const canal = canais.size ? [...canais][0] : 0;
    const P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), T = p.getAttribute('TEXCOORD_' + canal), C = p.getAttribute('COLOR_0'), n = P.getCount(), J = p.getIndices(), g = { mat, p: [], n: [], uv: T ? [] : null, c: C ? [] : null, i: J ? Array.from(J.getArray()) : Array.from({ length: n }, (_, i) => i) }, v = [];
    if (canais.size && !T) throw new Error('o material usa textura, mas a malha não tem UV');
    // normais pela matriz dos cofatores, para aguentar escala desigual
    const a = [w[0], w[1], w[2]], b = [w[4], w[5], w[6]], c = [w[8], w[9], w[10]], X = (u, q) => [u[1] * q[2] - u[2] * q[1], u[2] * q[0] - u[0] * q[2], u[0] * q[1] - u[1] * q[0]], cf = [X(b, c), X(c, a), X(a, b)], esp = a[0] * cf[0][0] + a[1] * cf[0][1] + a[2] * cf[0][2] < 0;
    for (let i = 0; i < n; i++) {
      P.getElement(i, v); const x = w[0] * v[0] + w[4] * v[1] + w[8] * v[2] + w[12], y = w[1] * v[0] + w[5] * v[1] + w[9] * v[2] + w[13], z = w[2] * v[0] + w[6] * v[1] + w[10] * v[2] + w[14], q = [x * co + z * se, y, z * co - x * se]; g.p.push(...q); for (let e = 0; e < 3; e++) { lo[e] = Math.min(lo[e], q[e]); hi[e] = Math.max(hi[e], q[e]); }
      if (N) { N.getElement(i, v); const r = [0, 1, 2].map(e => (cf[0][e] * v[0] + cf[1][e] * v[1] + cf[2][e] * v[2]) * (esp ? -1 : 1)), l = L3(...r) || 1; g.n.push((r[0] * co + r[2] * se) / l, r[1] / l, (r[2] * co - r[0] * se) / l); }
      if (T) { T.getElement(i, v); g.uv.push(v[0], v[1]); } if (C) { C.getElement(i, v); g.c.push(v[0], v[1], v[2]); }
    }
    if (esp) for (let i = 0; i < g.i.length; i += 3) [g.i[i + 1], g.i[i + 2]] = [g.i[i + 2], g.i[i + 1]];
    if (!N) { // sem normais: faces planas
      const s = { p: [], n: [], uv: T ? [] : null, c: C ? [] : null }; for (let i = 0; i < g.i.length; i += 3) { const [A, B, D] = [0, 1, 2].map(e => g.p.slice(g.i[i + e] * 3, g.i[i + e] * 3 + 3)), r = X(B.map((v, e) => v - A[e]), D.map((v, e) => v - A[e])), l = L3(...r) || 1; for (let e = 0; e < 3; e++) { const k = g.i[i + e]; s.p.push(...g.p.slice(k * 3, k * 3 + 3)); s.n.push(r[0] / l, r[1] / l, r[2] / l); if (T) s.uv.push(g.uv[k * 2], g.uv[k * 2 + 1]); if (C) s.c.push(...g.c.slice(k * 3, k * 3 + 3)); } }
      Object.assign(g, s, { i: s.p.filter((_, i) => i % 3 === 0).map((_, i) => i) });
    }
    if (mat && mat.getAlphaMode() !== 'OPAQUE') avisos.add('transparência não existe no jogo: vidro e folhas recortadas ficam opacos');
    M.push(g);
  }
  return { M, lo, hi };
}

// p = p * k - o
function assenta(M, k, o) { for (const g of M) for (let i = 0; i < g.p.length; i++) g.p[i] = g.p[i] * k - o[i % 3]; }
function gira(M, graus) { const t = graus * Math.PI / 180, c = Math.cos(t), s = Math.sin(t); for (const g of M) for (const a of [g.p, g.n]) for (let i = 0; i < a.length; i += 3) { const x = a[i], z = a[i + 2]; a[i] = x * c + z * s; a[i + 2] = z * c - x * s; } }
// Altura da superfície mais alta em cima do eixo: é onde a peça móvel se apoia
function topo(M) {
  let y = -Infinity, max = 0; for (const { p, i: I } of M) for (let t = 0; t < I.length; t += 3) { const [A, B, D] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], d = (p[B] - p[A]) * (p[D + 2] - p[A + 2]) - (p[B + 2] - p[A + 2]) * (p[D] - p[A]); max = Math.max(max, p[A + 1], p[B + 1], p[D + 1]); if (Math.abs(d) < 1e-9) continue;
    const v = (-p[A] * (p[D + 2] - p[A + 2]) + p[A + 2] * (p[D] - p[A])) / d, w = (-(p[B] - p[A]) * p[A + 2] + (p[B + 2] - p[A + 2]) * p[A]) / d; if (v >= 0 && w >= 0 && v + w <= 1) y = Math.max(y, p[A + 1] * (1 - v - w) + p[B + 1] * v + p[D + 1] * w); }
  return y > -Infinity ? y : max;
}

async function importa(it, fer) {
  const avisos = new Set(), mv = it.movel, junto = mv && !mv.caminho, b = await le(it.caminho, it.pecas, junto ? mv.pecas : [], it.giro, fer, avisos), largo = Math.max(b.hi[0] - b.lo[0], b.hi[2] - b.lo[2]); if (!(largo > 0)) throw new Error('modelo sem largura');
  // largura igual ao espaço que o prédio ocupa nas regras; o meio da base, ou o eixo escolhido, vai para o centro
  const k = DEF[it.substitui].r * 2 / largo * it.escala, [ex, ez] = junto && mv.eixo || [0, 0], o = [(b.lo[0] + b.hi[0]) / 2 * k + ex, b.lo[1] * k, (b.lo[2] + b.hi[2]) / 2 * k + ez]; assenta(b.M, k, o);
  const sai = [{ n: it.substitui, k: it.faccao, ...await acaba(b.M, it, it.substitui, CORPO, fer, avisos) }], P = MOVEL[it.substitui]; if (!P) return sai;
  if (!mv) return [...sai, { n: P.n, k: it.faccao, vazio: 1 }];
  let m; const av = new Set(); if (junto) { m = await le(it.caminho, mv.pecas, [], it.giro, fer, av); assenta(m.M, k, o); if (mv.giro) gira(m.M, mv.giro); }
  else {
    m = await le(mv.caminho, mv.pecas, [], mv.giro || 0, fer, av); const l = Math.max(m.hi[0] - m.lo[0], m.hi[2] - m.lo[2]); if (!(l > 0)) throw new Error('peça móvel sem largura');
    const q = P.largo / l * (mv.escala || 1), [x, z] = mv.eixo || [0, 0], y = mv.altura === undefined ? topo(b.M) - .05 : mv.altura; assenta(m.M, q, [(m.lo[0] + m.hi[0]) / 2 * q + x, m.lo[1] * q - y, (m.lo[2] + (m.hi[2] - m.lo[2]) * P.eixo) * q + z]);
  }
  return [...sai, { n: P.n, k: it.faccao, ...await acaba(m.M, it, P.n, PECA, fer, av) }];
}

async function acaba(M, it, nome, { TRI, LEVE, lado: folha }, { sharp, watlas, MS, ME, poe }, avisos) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; let area = 0, orig = 0; const tri = (g, i, f) => { const [A, B, D] = [g.i[i] * 3, g.i[i + 1] * 3, g.i[i + 2] * 3], p = g.p, x = p[B] - p[A], y = p[B + 1] - p[A + 1], z = p[B + 2] - p[A + 2], u = p[D] - p[A], v = p[D + 1] - p[A + 1], w = p[D + 2] - p[A + 2]; return L3(y * w - z * v, z * u - x * w, x * v - y * u) / 2; };
  for (const g of M) { for (let i = 0; i < g.p.length; i++) { lo[i % 3] = Math.min(lo[i % 3], g.p[i]); hi[i % 3] = Math.max(hi[i % 3], g.p[i]); } g.area = 0; for (let i = 0; i < g.i.length; i += 3) g.area += tri(g, i); area += g.area; orig += g.i.length / 3; }
  const conta = linhas => { console.log(`${it.movel && nome !== it.substitui && it.movel.arquivo || it.arquivo} → ${RACAS[it.faccao].nome}, ${nome}${it.ativo ? '' : ' (só com ?importados)'}: ${orig} triângulos na origem, ${linhas[0][1] / 3} no jogo, ${linhas[1][1] / 3} de longe; ${(hi[0] - lo[0]).toFixed(1)} × ${(hi[1] - lo[1]).toFixed(1)} × ${(hi[2] - lo[2]).toFixed(1)} m${nome !== it.substitui ? `, de ${lo[1].toFixed(1)} a ${hi[1].toFixed(1)} m de altura` : ''}`); for (const a of avisos) console.log('  aviso: ' + a); };
  if (it.acabamento === 'textura') { const r = await textura(M, { sharp, watlas, MS, ME, poe, imagem, TRI, LEVE, avisos, acende: it.acende, LADO: folha }); conta(r.l); return r; }
  const aresta = Math.sqrt(area / (TRI * 12 * .433)), O = { p: [], n: [], c: [], m: [], d: [], i: [], f: [] }, classe = ACABAMENTO[it.acabamento];

  for (const g of M) {
    // Corta só pelo comprimento da aresta: vizinhos cortam no mesmo ponto e a malha não abre
    let T = g.i; for (let r = 0; r < 12; r++) {
      const mid = new Map(), novo = []; let fez = false; const longo = (i, j) => L3(g.p[i * 3] - g.p[j * 3], g.p[i * 3 + 1] - g.p[j * 3 + 1], g.p[i * 3 + 2] - g.p[j * 3 + 2]) > aresta * 1.35;
      const meio = (i, j) => { const K = i < j ? i * 4194304 + j : j * 4194304 + i; let q = mid.get(K); if (q !== undefined) return q; q = g.p.length / 3; mid.set(K, q); for (const [a, s] of [[g.p, 3], [g.n, 3], [g.uv, 2], [g.c, 3]]) if (a) for (let e = 0; e < s; e++) a.push((a[i * s + e] + a[j * s + e]) / 2); const l = L3(g.n[q * 3], g.n[q * 3 + 1], g.n[q * 3 + 2]) || 1; for (let e = 0; e < 3; e++) g.n[q * 3 + e] /= l; return q; };
      for (let q = 0; q < T.length; q += 3) { let [i, j, l] = [T[q], T[q + 1], T[q + 2]], A = longo(i, j), B = longo(j, l), D = longo(l, i); const s = A + B + D; if (!s) { novo.push(i, j, l); continue; } fez = true;
        while (s < 3 && (s === 1 ? !A : D)) [i, j, l, A, B, D] = [j, l, i, B, D, A]; // gira até a aresta longa (ou as duas) vir primeiro
        const x = meio(i, j); if (s === 1) novo.push(i, x, l, x, j, l); else { const y = meio(j, l); if (s === 2) novo.push(x, j, y, i, x, y, i, y, l); else { const z = meio(l, i); novo.push(i, x, z, x, j, y, z, y, l, x, y, z); } } }
      T = novo; if (!fez) break;
    }
    const m = g.mat, nv = g.p.length / 3; let lado = 0;
    if (g.uv) { let au = 0; for (let i = 0; i < g.i.length; i += 3) { const [A, B, D] = [g.i[i] * 2, g.i[i + 1] * 2, g.i[i + 2] * 2]; au += Math.abs((g.uv[B] - g.uv[A]) * (g.uv[D + 1] - g.uv[A + 1]) - (g.uv[B + 1] - g.uv[A + 1]) * (g.uv[D] - g.uv[A])) / 2; } lado = Math.sqrt(au / (g.area || 1)) * aresta; }
    const le = (a, b) => m && m[a]() ? imagem(sharp, m[a](), m[b](), lado) : null, [cor, mr, luz] = await Promise.all([le('getBaseColorTexture', 'getBaseColorTextureInfo'), le('getMetallicRoughnessTexture', 'getMetallicRoughnessTextureInfo'), le('getEmissiveTexture', 'getEmissiveTextureInfo')]);
    const fc = m ? m.getBaseColorFactor() : [.6, .6, .6, 1], fm = m ? m.getMetallicFactor() : 0, fr = m ? m.getRoughnessFactor() : .8, fl = m ? m.getEmissiveFactor() : [0, 0, 0], xl = m && m.getExtension('KHR_materials_emissive_strength'), forca = xl ? xl.getEmissiveStrength() : 1;
    const W = new Map(), id = new Uint32Array(nv); // solda pontos iguais que só diferiam na UV
    for (let i = 0; i < nv; i++) {
      const tu = g.uv && g.uv[i * 2], tv = g.uv && g.uv[i * 2 + 1], c = cor ? cor(tu, tv) : null, q = mr ? mr(tu, tv) : null, l = luz ? luz(tu, tv) : null; let r = [0, 1, 2].map(e => clamp((c ? linear(c[e]) : 1) * fc[e] * (g.c ? g.c[i * 3 + e] : 1), 0, 1)), me = clamp(fm * (q ? q[2] : 1), 0, 1), ru = clamp(fr * (q ? q[1] : 1), .05, 1), em = 0;
      const e3 = [0, 1, 2].map(e => fl[e] * (l ? linear(l[e]) : 1) * forca), f = Math.max(...e3); if (f > .25) { r = e3.map(v => clamp(v / f, 0, 1)); em = clamp(f * 1.6, .6, 4); me = 0; }
      const p = g.p.slice(i * 3, i * 3 + 3), n = g.n.slice(i * 3, i * 3 + 3), K = [...p.map(v => Math.round(v * 2e4)), ...n.map(v => Math.round(v * 40)), ...r.map(v => Math.round(Math.sqrt(v) * 63)), Math.round(me * 63), Math.round(ru * 63), Math.round(em * 15)].join(); let o = W.get(K);
      if (o === undefined) { o = O.p.length / 3; W.set(K, o); O.p.push(...p); O.n.push(...n); O.c.push(...r); O.m.push(me, ru, em); O.d.push(classe, 0); } id[i] = o;
    }
    for (let i = 0; i < T.length; i += 3) { const [a, b, c] = [id[T[i]], id[T[i + 1]], id[T[i + 2]]]; if (a !== b && b !== c && a !== c) O.i.push(a, b, c); }
  }
  const l = comprime(MS, ME, O, { alvo: TRI, leve: LEVE, esc: 1, poe }); conta(l); return { l };
}

(async () => {
  const lista = JSON.parse(fs.readFileSync(path.join(pasta, 'lista.json'), 'utf8')).map(confere), vaga = new Set(); for (const it of lista) { const v = it.substitui + it.faccao + !!it.ativo; if (vaga.has(v)) throw new Error(`dois itens disputam ${it.substitui} da facção ${it.faccao}`); vaga.add(v); }
  let core, ext, draco, sharp, mesh, watlas; try { core = require('@gltf-transform/core'); ext = require('@gltf-transform/extensions'); draco = require('draco3dgltf'); sharp = require('sharp'); mesh = await import('meshoptimizer'); watlas = await import('watlas'); }
  catch (e) { throw new Error('falta instalar as ferramentas:\n  npm install --no-save meshoptimizer@1.3.0 @gltf-transform/core @gltf-transform/extensions draco3dgltf sharp watlas\n' + e.message); }
  const { MeshoptSimplifier: MS, MeshoptEncoder: ME, MeshoptDecoder: MD } = mesh; await Promise.all([MS.ready, ME.ready, MD.ready, watlas.Initialize()]);
  const io = new core.NodeIO().registerExtensions(ext.ALL_EXTENSIONS).registerDependencies({ 'draco3d.decoder': await draco.createDecoderModule(), 'meshopt.decoder': MD }), pronto = [];
  for (const [ativo, arq] of SAIDA) {
    const blocos = [], itens = []; let pos = 0; const poe = b => { const o = pos; blocos.push(b); pos += b.length; while (pos & 3) { blocos.push(Buffer.alloc(1)); pos++; } return [o, b.length]; };
    for (const it of lista) if (!!it.ativo === ativo) itens.push(...await importa(it, { io, sharp, watlas, MS, ME, poe }).catch(e => { throw new Error(it.arquivo + ': ' + e.message); }));
    let cab = Buffer.from(JSON.stringify({ itens })); cab = Buffer.concat([cab, Buffer.alloc((4 - cab.length % 4) % 4, 32)]); const tam = Buffer.alloc(4); tam.writeUInt32LE(cab.length); pronto.push([arq, Buffer.concat([tam, cab, ...blocos]), itens.length]);
  }
  for (const [arq, d, n] of pronto) { fs.writeFileSync(arq, d); console.log(`${path.relative(raiz, arq)}: ${n} modelo(s), ${(d.length / 1024).toFixed(0)} KB`); } // só grava se todos deram certo
  console.log('Reinicie o servidor para eles aparecerem.');
})().catch(e => { console.error('Nada foi gravado. ' + e.message); process.exitCode = 1; });
