/* Frente Viva: carrega os modelos já esculpidos por ferramentas/assa.js (public/a/modelos<facção>.bin).
   O arquivo traz um índice em JSON e, depois, vértices e triângulos comprimidos pelo meshoptimizer; quem abre é o meshopt_decoder.js, em WebAssembly.
   Cada vértice tem 20 bytes: posição (3×16), classe, curvatura, normal, sombra de contato, cor, metal, aspereza e brilho. */
(function (root) {
'use strict';
const { GEO, VM, CHUNK } = FVM, pedidos = [], T = THREE;
function abre(bin, [nv, ni, vo, vl, io, il, lo, ex, esc, uo, ul]) {
  const v = new Uint8Array(nv * 20), id = new Uint32Array(ni), D = MeshoptDecoder; D.decodeVertexBuffer(v, nv, 20, new Uint8Array(bin, vo, vl)); D.decodeIndexBuffer(new Uint8Array(id.buffer), ni, 4, new Uint8Array(bin, io, il));
  const u = new Uint16Array(v.buffer), s = new Int8Array(v.buffer), p = new Float32Array(nv * 3), n = new Int8Array(nv * 4), c = new Uint8Array(nv * 4), m = new Float32Array(nv * 4), d = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) { const q = i * 20; for (let e = 0; e < 3; e++) { p[i * 3 + e] = lo[e] + u[i * 10 + e] / 65535 * ex; n[i * 4 + e] = s[q + 8 + e]; const k = v[q + 12 + e] / 255; c[i * 4 + e] = v[q + 12 + e]; } m[i * 4] = v[q + 15] / 255; m[i * 4 + 1] = v[q + 16] / 255; m[i * 4 + 2] = v[q + 17] / 255 * 4; m[i * 4 + 3] = v[q + 11] / 255; d[i * 3] = v[q + 6]; d[i * 3 + 1] = esc; d[i * 3 + 2] = s[q + 7] / 127; }
  const cor = new Float32Array(nv * 3); for (let i = 0; i < nv; i++) for (let e = 0; e < 3; e++) { const k = c[i * 4 + e] / 255; cor[i * 3 + e] = k * k; }
  const g = new T.BufferGeometry(); g.setIndex(new T.BufferAttribute(nv < 65536 ? new Uint16Array(id) : id, 1)); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(n, 4, true)); g.setAttribute('color', new T.BufferAttribute(cor, 3)); g.setAttribute('aMat', new T.BufferAttribute(m, 4)); g.setAttribute('aDet', new T.BufferAttribute(d, 3)); if (ul) { const w = new Uint8Array(nv * 4); D.decodeVertexBuffer(w, nv, 4, new Uint8Array(bin, uo, ul)); g.setAttribute('uv', new T.BufferAttribute(new Uint16Array(w.buffer), 2, true)); } g.computeBoundingSphere(); return g;
}
async function traz(k) {
  await MeshoptDecoder.ready; const r = await fetch(`a/modelos${k}.bin`); if (!r.ok) throw new Error('modelos ' + k + ': ' + r.status); const b = await r.arrayBuffer(), t = new DataView(b).getUint32(0, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, t))), dados = b.slice(4 + t), feitos = [];
  for (const l of j.tabela) { feitos.push(l.map(x => abre(dados, x))); if (feitos.length % 6 === 0) await new Promise(ok => setTimeout(ok, 0)); } // respira entre um lote e outro, para a tela não travar
  const g = i => i < 0 ? null : feitos[i][0]; for (const n in j.GEO) { (GEO[n] = GEO[n] || [])[k] = g(j.GEO[n]); const l = feitos[j.GEO[n]]; if (l && l[1]) (GEO[n + '_l'] = GEO[n + '_l'] || [])[k] = l[1]; }
  for (const n in j.VM) (VM[n] = VM[n] || [])[k] = g(j.VM[n]); CHUNK[k] = j.CHUNK.map(g);
  if (j.partes) { FVM.O = j.O; FVM.partes = {}; for (const n in j.partes) { const q = FVM.partes[n] = { ...j.partes[n] }; for (const m of ['base', 'pente', 'mov', 'maoD', 'maoE']) q[m] = g(q[m]); } }
}
const falta = () => { for (const n in GEO) if (GEO[n][0] && GEO[n][1] === undefined) GEO[n][1] = GEO[n][0]; else if (GEO[n][1] && !GEO[n][0]) GEO[n][0] = GEO[n][1]; }; // peça que só uma das duas primeiras facções tem serve às duas
// Modelos de fora, gravados por ferramentas/importa.js. São opcionais: sem o arquivo, ou se vier com defeito, ficam os do jogo.
// importados.bin vale para todos; importados_teste.bin só é pedido com ?importados no endereço, para comparar.
const arquivos = {}, le = n => arquivos[n] = arquivos[n] || fetch(`a/${n}.bin`, { cache: 'no-cache' }).then(async r => {
  if (!r.ok) return []; const b = await r.arrayBuffer(), t = new DataView(b).getUint32(0, true), dados = b.slice(4 + t); return JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, t))).itens.map(i => ({ ...i, dados }));
});
const preta = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, T.RGBAFormat); preta.needsUpdate = true;
async function foto(dados, [o, l]) { const t = new T.Texture(await createImageBitmap(new Blob([new Uint8Array(dados, o, l)], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })); t.flipY = false; t.anisotropy = 8; t.needsUpdate = true; return t; }
async function troca(k) {
  for (const n of ['importados', ...(new URLSearchParams(location.search).has('importados') ? ['importados_teste'] : [])]) try { // o de teste vem por último e vence
    for (const i of await le(n)) if (i.k === k) {
      if (i.vazio) { const g = GEO[i.n][k].clone().scale(.001, .001, .001); g.setDrawRange(0, 0); GEO[i.n][k] = g; (GEO[i.n + '_l'] = GEO[i.n + '_l'] || [])[k] = g; continue; } // prédio importado sem a peça que gira
      const g = i.l.map(x => abre(i.dados, x)); if (i.t) { const t = { iL: preta }; await Promise.all(Object.keys(i.t).map(async q => { t[q] = await foto(i.dados, i.t[q]); })); const m = FVM.matFoto(n + i.n + k, k, t, i.dupla); g.forEach(q => { q.foto = m; }); }
      GEO[i.n][k] = g[0]; (GEO[i.n + '_l'] = GEO[i.n + '_l'] || [])[k] = g[1] || g[0];
    }
  } catch (e) { console.warn(n + '.bin ignorado:', e); }
}
FVM.carrega = k => pedidos[k] = pedidos[k] || traz(k).then(() => troca(k)).catch(e => { pedidos[k] = null; throw e; });
FVM.modelos = ks => Promise.all([...new Set([0, 1, ...ks])].map(FVM.carrega)).then(falta);
})(globalThis);
