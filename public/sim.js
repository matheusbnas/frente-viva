/* Frente Viva: simulação da partida.
   Este arquivo roda igual no navegador (partida contra o bot) e no servidor (partida online).
   O cliente nunca decide dano, dinheiro ou visão: ele só envia comandos. */
(function (root) {
'use strict';
const HALF = 130, CELL = 2, G = HALF * 2 / CELL;

// Tabela de balanceamento: mexa aqui para mudar o jogo.
const DEF = {
  coletor: { nome: 'Coletor', hp: 50, r: .9, spd: 7, dmg: 4, cdt: 1, range: 3, vis: 20, cost: 50, time: 8, sup: 1, eye: 1.7 },
  soldado: { nome: 'Soldado', hp: 70, r: .7, spd: 7, dmg: 8, cdt: .45, range: 16, vis: 26, cost: 60, time: 8, sup: 1, eye: 1.75, army: 1, inf: 1, armas: [0, 1, 2, 3], vs: { caca: 1.5, predio: .5 } },
  tanque: { nome: 'Tanque', hp: 280, r: 1.9, spd: 6, dmg: 46, cdt: 1.9, range: 23, vis: 28, cost: 130, gas: 40, time: 16, sup: 3, eye: 2.9, army: 1, splash: 3.5, noAir: 1, vs: { predio: 1.5 } },
  moto: { nome: 'Moto', hp: 85, r: .9, spd: 12.5, dmg: 7, cdt: .3, range: 14, vis: 27, cost: 75, time: 11, sup: 2, eye: 1.45, army: 1, noAir: 1, vs: { cria: 1.5, soldado: 1.2, medico: 1.2, predio: .4 } },
  caca: { nome: 'Caça', hp: 150, r: 1.5, spd: 14, dmg: 11, cdt: .32, range: 18, vis: 34, cost: 150, gas: 60, time: 18, sup: 3, eye: .5, army: 1, air: 1, vs: { tanque: 1.6, predio: .7 } },
  central: { nome: 'Central', b: 1, hp: 1500, r: 5, vis: 30, cost: 350, time: 40, cap: 20, makes: ['coletor', 'arma', 'couraca'] },
  quartel: { nome: 'Quartel', b: 1, hp: 600, r: 3.6, vis: 22, cost: 150, time: 18, cap: 10, makes: ['soldado', 'cria', 'medico', 'atirador', 'incendiario', 'guardiao'] },
  fabrica: { nome: 'Fábrica', b: 1, hp: 750, r: 4.2, vis: 22, cost: 220, time: 24, cap: 10, makes: ['tanque', 'moto', 'granadeiro'], req: 'quartel' },
  hangar: { nome: 'Hangar', b: 1, hp: 650, r: 4.2, vis: 22, cost: 260, time: 26, cap: 10, makes: ['caca'], req: 'fabrica' },
  torre: { nome: 'Torre', b: 1, hp: 480, r: 1.9, vis: 28, cost: 100, time: 14, cap: 0, makes: [], req: 'quartel', dmg: 15, cdt: .7, range: 21, eye: 5, vs: { caca: 1.3 } },
  arma: { nome: 'Armas', up: 1, cost: 120, gas: 80, time: 30, sup: 0 },
  couraca: { nome: 'Couraça', up: 1, cost: 120, gas: 80, time: 30, sup: 0 },
  cria: { nome: 'Galgo', hp: 38, r: .55, spd: 11.5, dmg: 6, cdt: .55, range: 1.1, vis: 24, agg: 22, cost: 50, time: 8, sup: 1, n: 2, eye: .95, army: 1, melee: 1, noAir: 1, vs: { predio: .8 } },
  bruto: { nome: 'Bruto', hp: 620, r: 1.7, spd: 6, dmg: 34, cdt: 1.3, range: 2.2, vis: 26, agg: 30, cost: 400, gas: 200, time: 40, sup: 6, eye: 3, army: 1, melee: 1, noAir: 1, vs: { predio: 2 } },
  alvo: { nome: 'Alvo', b: 1, hp: 20, r: .7, vis: 1, cost: 0, time: 1, cap: 0, makes: [] },
  medico: { nome: 'Médico', hp: 65, r: .7, spd: 7.4, dmg: 0, cdt: .25, range: 4, vis: 24, cost: 75, time: 10, sup: 1, eye: 1.75, army: 1, inf: 1, cura: 9 },
  atirador: { nome: 'Atirador', hp: 48, r: .7, spd: 6.6, dmg: 44, cdt: 2.7, range: 31, vis: 36, cost: 100, gas: 30, time: 14, sup: 2, eye: 1.75, army: 1, inf: 1, armas: [2], req: 'fabrica', vs: { tanque: .4, bruto: 1.2, moto: .8, caca: .7, predio: .15 } },
  incendiario: { nome: 'Incendiário', hp: 115, r: .75, spd: 6.7, dmg: 4, cdt: .2, range: 6.5, vis: 22, cost: 85, gas: 15, time: 11, sup: 2, eye: 1.75, army: 1, inf: 1, armas: [4], noAir: 1, splash: 1.7, vs: { cria: 1.7, soldado: 1.15, tanque: .4, predio: .8 } },
  // O silo guarda uma bomba por vez. Só dá para lançar onde alguém da equipe está vendo.
  silo: { nome: 'Silo', b: 1, hp: 700, r: 3.2, vis: 18, cost: 250, gas: 150, time: 32, cap: 0, makes: ['bomba'], req: 'hangar' },
  bomba: { nome: 'Bomba atômica', up: 2, cost: 220, gas: 200, time: 50, sup: 0 },
  // Guardião: o escudo corta o dano que vem de frente (ESCUDO). Granadeiro: explode em área e passa longe das torres.
  guardiao: { nome: 'Guardião', hp: 190, r: .8, spd: 5.9, dmg: 17, cdt: 1, range: 9, vis: 24, cost: 110, gas: 15, time: 13, sup: 2, eye: 1.75, army: 1, inf: 1, armas: [1], vs: { cria: 1.4, tanque: .6, predio: .5 } },
  granadeiro: { nome: 'Granadeiro', hp: 80, r: .72, spd: 6.3, dmg: 26, cdt: 2.1, range: 22, vis: 27, cost: 100, gas: 25, time: 13, sup: 2, eye: 1.75, army: 1, inf: 1, armas: [3], noAir: 1, splash: 2.8, vs: { soldado: .8, tanque: 1.2, predio: 1.7 } }
};
const ESCUDO = .45; // fração do dano que passa pelo escudo do Guardião, num arco de 120 graus à frente
const BOMBA = { queda: 9, raio: 17, dano: 620, borda: 90, rad: 12, radRaio: 11, radDano: 7 };
// Facções. Cada uma tem a própria tabela de unidades, derivada da tabela de cima.
// regen: vida por segundo (fração) fora de combate; esc: escudo (fração da vida) que volta sozinho.
// Terreno de cada criatura, em bits. FOGO: a lava não queima (Basalto e os incendiários de todas as facções).
// AGUA: passa por lagos e não perde velocidade no rio (o Micélio nada, a Auréola flutua). CHEIA: a enxurrada não afoga (só o Micélio).
const FOGO = 1, AGUA = 2, CHEIA = 4;
const RACAS = [
  { nome: 'Colônia', txt: 'Humanos. Equilibrada: armas, máquinas e conserto.' },
  { nome: 'Basalto', txt: 'Pedra viva. Anda na lava e se cura nela.', meio: 1 },
  { nome: 'Micélio', txt: 'Enxame de fungos. Barato, rápido e frágil; se regenera e nada em rio e lago.', meio: 6, hp: .78, custo: .9, tempo: .85, spd: 1.04, regen: .02, cria: 3 },
  { nome: 'Auréola', txt: 'Porcelana e luz. Poucos e caros, com escudo que volta. Flutua sobre a água.', meio: 2, hp: .8, custo: 1.2, tempo: 1.1, dano: 1.1, esc: .45 }
];
const TAB = RACAS.map(k => Object.fromEntries(Object.entries(DEF).map(([t, D]) => { const n = { ...D }; if (!D.b && !D.air) n.meio = (k.meio || 0) | (t === 'incendiario' ? FOGO : 0); if (k.hp && t !== 'alvo') { n.hp = Math.round(D.hp * k.hp / 5) * 5; n.cost = Math.round(D.cost * k.custo / 5) * 5; if (D.gas) n.gas = Math.round(D.gas * k.custo / 5) * 5; n.time = D.time * k.tempo; if (D.dmg && k.dano) n.dmg = D.dmg * k.dano; if (k.spd && D.spd) n.spd = D.spd * k.spd; if (k.regen) n.regen = k.regen; if (k.esc) n.esc = Math.round(n.hp * k.esc); if (t === 'cria' && k.cria) { n.n = k.cria; n.cost = 70; } } return [t, n]; })));
// ───────── Poderes: um por tipo de tropa, ligado pelo jogador (comando 'poder') ─────────
// dur: segundos ligado, rec: recarga contada do início. Enquanto dura: v velocidade, f dano, c cadência, al alcance a mais (m), s raio da explosão,
// d dano sofrido, col colheita e conserto, n quantos tiros gastam o poder. Na hora: cura (fração da vida) e tremor (dano), dentro de raio.
const PODER0 = {
  coletor: { dur: 10, rec: 32, v: 1.5, col: 2, txt: 'Anda mais rápido e colhe e conserta em dobro.' },
  soldado: { dur: 6, rec: 24, v: 1.35, c: 1.6, txt: 'Corre mais e atira mais rápido.' },
  tanque: { dur: 9, rec: 28, v: .5, f: 1.9, al: 5, n: 2, txt: 'Os dois próximos tiros vão mais longe e doem quase o dobro. Anda devagar.' },
  moto: { dur: 5, rec: 18, v: 1.65, d: .7, txt: 'Dispara na velocidade e fica mais difícil de ferir.' },
  caca: { dur: 4, rec: 22, v: 1.2, c: 1.9, txt: 'Atira quase duas vezes mais rápido.' },
  cria: { dur: 5, rec: 20, v: 1.4, f: 1.4, txt: 'Corre mais e morde mais forte.' },
  bruto: { dur: 3, rec: 20, tremor: 34, raio: 8, txt: 'Bate no chão: fere e deixa lentos os inimigos em volta.' },
  medico: { dur: 3, rec: 30, v: 1.2, cura: .3, raio: 9, txt: 'Cura na hora 30% da vida da tropa a pé em volta.' },
  atirador: { dur: 12, rec: 26, f: 2.4, al: 5, n: 1, txt: 'O próximo tiro vai mais longe e vale mais que o dobro.' },
  incendiario: { dur: 4, rec: 22, f: 1.5, al: 3.5, txt: 'O jato alcança mais longe e queima mais.' },
  guardiao: { dur: 7, rec: 28, v: .75, d: .4, txt: 'Segura 60% do dano que vem de qualquer lado. Anda devagar.' },
  granadeiro: { dur: 5, rec: 26, c: 2.4, s: 1.25, txt: 'Lança granadas em série, com explosão maior.' }
};
const PODNOME = {
  coletor: ['Turbina', 'Broca em brasa', 'Fome de raiz', 'Mãos de luz'], soldado: ['Adrenalina', 'Sangue de lava', 'Febre de esporos', 'Salva solar'],
  tanque: ['Tiro de cerco', 'Coração de magma', 'Cuspe gigante', 'Lança da aurora'], moto: ['Nitro', 'Pedra que rola', 'Salto longo', 'Cauda de cometa'],
  caca: ['Rajada dupla', 'Chuva de cinza', 'Nuvem de ferrões', 'Véu cortante'], cria: ['Instinto de caça', 'Estilhaço vivo', 'Frenesi', 'Centelha acesa'],
  bruto: ['Pisão de aço', 'Terremoto', 'Raiz que treme', 'Sentença'], medico: ['Kit de emergência', 'Calor da terra', 'Banho de seiva', 'Bênção'],
  atirador: ['Tiro certeiro', 'Ponta de obsidiana', 'Ferrão venenoso', 'Olho do sol'], incendiario: ['Jato máximo', 'Boca de fornalha', 'Vômito ácido', 'Clarão'],
  guardiao: ['Posição firme', 'Pele de granito', 'Casca grossa', 'Égide total'], granadeiro: ['Chuva de granadas', 'Erupção', 'Trufas em série', 'Estrela partida']
};
// O toque de cada facção vale para todos os poderes dela. r: vida recuperada por segundo (fração); e: escudo devolvido ao ligar (fração)
const TOQUE = [{ txt: 'Dura 25% mais.' }, { txt: 'Sofre 20% menos dano.', d: .8 }, { txt: 'Recupera vida.', r: .04 }, { txt: 'Devolve 30% do escudo.', e: .3 }];
const PODER = TOQUE.map((q, k) => Object.fromEntries(Object.entries(PODER0).map(([t, P]) => [t, { ...P, nome: PODNOME[t][k], dur: k ? P.dur : P.dur * 1.25, d: (P.d || 1) * (q.d || 1), r: q.r, e: q.e }])));
// Socorro: o Médico cura quem é de carne (ou de pedra viva) e o Coletor conserta máquinas e prédios.
// O conserto completo leva o tempo de fabricação da peça e custa 25% do minério dela; a cura é de graça.
const VIVOS = ['soldado', 'medico', 'atirador', 'incendiario', 'guardiao', 'granadeiro', 'cria', 'bruto'], CONSERTO = { custo: .25, alcance: 2.6 };
const trata = (u, e) => u !== e && u.team === e.team && !e.dead && e.hp < e.D.hp && (u.D.cura ? VIVOS.includes(e.t) : u.t === 'coletor' && !VIVOS.includes(e.t) && e.t !== 'alvo' && (!e.D.b || e.built >= 1));
// Arsenal do soldado em primeira pessoa. esp: dispersão, pel: projéteis por tiro, pente: munição, rec: tempo de recarga,
// res: munição de reserva (o fuzil nunca acaba; as outras se repõem em caixas de suprimento ou perto da própria base)
const ARMAS = [
  { nome: 'Fuzil', dmg: 6, cdt: .1, pente: 36, rec: 1.8, esp: .013, range: 70, coice: .011, res: Infinity },
  { nome: 'Escopeta', dmg: 6, cdt: .85, pente: 6, rec: 2.3, esp: .062, range: 28, coice: .06, pel: 8, res: 30 },
  { nome: 'Agulha', dmg: 46, cdt: 1.15, pente: 5, rec: 2.5, esp: .03, range: 130, coice: .07, res: 20 },
  { nome: 'Morteiro', dmg: 40, cdt: 1.1, pente: 4, rec: 2.8, esp: .012, range: 60, coice: .05, splash: 4.5, res: 12 },
  { nome: 'Lança-chamas', dmg: 2.2, cdt: .07, pente: 120, rec: 2.4, esp: .1, range: 11, coice: .002, res: 480, splash: 1.2, fogo: 1 }
];
// Caixas de suprimento: 0 = kit médico, 1 = munição
const CAIXA = { vida: 0, mun: 1 };
const TYPES = Object.keys(DEF);

// Mapa com simetria central: o que vale para um lado vale para o outro.
const mirror = a => a.flatMap(([x, z, r, ...k]) => [[x, z, r, ...k], [-x, -z, r, ...k]]);
const anel = ([bx, bz]) => [-58, -35, -12, 12, 35, 58].map(a => { const t = (135 + a) * Math.PI / 180; return [bx + Math.cos(t) * 14, bz + Math.sin(t) * 14, 1.3]; });

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const hyp = Math.hypot;

// ───────── Terreno vivo: rio que enche, lagos e poças de lava ─────────
// Onde há rio, ele corta o mapa na diagonal, entre as bases, com curvas simétricas. Quase sempre é raso e só atrasa quem atravessa.
// A cada 200 s ele enche: 15 s de alarme, a água sobe, cobre a várzea e passa por cima das pontes. Quem estiver no chão morre; o caça passa.
// As pontes ainda servem nos primeiros 10 s do alarme (RIO_FECHA). Depois as tropas esperam na margem até baixar.
// No vulcão o rio é de lava: só quem é do fogo atravessa fora das pontes, e a cheia é uma erupção. Ver FOGO, AGUA e CHEIA.
const q2 = Math.SQRT1_2, RIO_PASSO = 4, RIO_S0 = -200, RIO_CALMO = 4, RIO_CHEIO = 19, RIO_CICLO = 200, RIO_FECHA = 160, RIO_COBRE = .8; // RIO_COBRE: nível em que a água passa por cima da ponte
// Nível de 0 (raso) a 1 (cheia). Nas missões o rio fica calmo.
const rioNivel = (t, calmo) => { if (calmo) return 0; const p = t % RIO_CICLO; return p < 150 ? 0 : p < 165 ? (p - 150) / 15 * .35 : p < 172 ? .35 + (p - 165) / 7 * .65 : p < 190 ? 1 : (RIO_CICLO - p) / 10; };
// 0 livre, 1 alarme (só as pontes servem), 2 tudo fechado
const rioPerigo = (t, calmo) => { const p = t % RIO_CICLO; return calmo || p < 150 || p >= 196 ? 0 : p < RIO_FECHA ? 1 : 2; };
const rioLargura = n => RIO_CALMO + (RIO_CHEIO - RIO_CALMO) * n;
// Grade de caminhos: o que é fixo (rochas, lagos, lava) e o leito inteiro, que só fecha durante a cheia.
const marca = (g, x, z, r) => {
  for (let j = Math.max(0, Math.floor((z - r + HALF) / CELL)); j <= Math.min(G - 1, Math.floor((z + r + HALF) / CELL)); j++)
    for (let i = Math.max(0, Math.floor((x - r + HALF) / CELL)); i <= Math.min(G - 1, Math.floor((x + r + HALF) / CELL)); i++)
      if (hyp((i + .5) * CELL - HALF - x, (j + .5) * CELL - HALF - z) < r) g[i + j * G] = 1;
};
// ───────── Mapas ─────────
// Escreva só o lado da base 0 (canto esquerdo de baixo): o outro lado é espelhado. Cada item é [x, z, raio].
// Lagos bloqueiam quem anda no chão. Lava queima. rio: amp e onda desenham as curvas, pontes são posições ao longo dele.
const MAPAS = [
  { id: 'vale', nome: 'Vale do Rio', txt: 'Deserto com um rio que enche e cobre as duas pontes.', base: [-95, 95], rio: { amp: 14, onda: 28, pontes: [70, -70] },
    rochas: [[-49.5, 26.4, 4], [-26.4, 62.7, 4.5], [-72.6, -23.1, 5], [-13.2, 105.6, 4], [-108.9, 36.3, 5], [-39.6, 95.7, 2.5], [-62.7, 56.1, 2], [-122, 72, 6], [-62, 126, 5], [-84, 48, 4], [-20, 122, 5], [-128, -70, 6], [-45, 80, 3],
      [-100, -12, 5], [-49, -81, 4], [-60, -92, 5], [-70, 12, 3.5], [-5, 40, 3], [-110, 122, 4], [-36, -116, 4], [-92, -54, 3], [-20, 30, 2.5]],
    minerio: [[-115, -50], [-118, -46], [-118, -55], [-114, -58], [-58, 112], [-54, 115], [-62, 116], [-55, 108]], gas: [[-108, -44], [-66, 108]], lagos: [[-118, 5, 10], [20, 100, 12]], lava: [[88, -5, 8], [30, -82, 6]] },
  { id: 'caldeira', nome: 'Caldeira', txt: 'Vulcão ativo. O rio é de lava: só o fogo passa fora das três pontes, e a erupção cobre todas.', base: [-94, 90], rio: { amp: 20, onda: 40, pontes: [92, 0, -92], lava: 1 },
    rochas: [[-58, 58, 5.5], [-66, 40, 4], [-40, 74, 4], [-122, 60, 6], [-118, 28, 5], [-92, 20, 6], [-86, 10, 4], [-70, -10, 4.5], [-104, -30, 5], [-126, -10, 5], [-48, 20, 3.5], [-20, 52, 3.5], [-30, 100, 5], [-22, 92, 4], [-52, 126, 6], [-12, 122, 5], [-126, 124, 5], [-125, -62, 6], [-6, 78, 3], [-78, -34, 3], [-36, 44, 2.5]],
    minerio: [[-116, -40], [-120, -44], [-114, -48], [-119, -51], [-44, 112], [-39, 116], [-47, 118], [-40, 110]], gas: [[-108, -44], [-52, 113]], lagos: [], lava: [[-90, -10, 7], [-34, 60, 6.5], [-116, 4, 6], [-8, 104, 6]] },
  { id: 'geleira', nome: 'Geleira', txt: 'Campo de gelo aberto, sem rio. Os lagos gelados cortam o centro em corredores.', base: [-98, 66],
    rochas: [[-60, 88, 5], [-66, 78, 3.5], [-62, 36, 5], [-70, 28, 3.5], [-122, 30, 6], [-112, 20, 4], [-30, 112, 6], [-40, 104, 4], [-126, 100, 6], [-88, 122, 5], [-34, 58, 4.5], [-26, 50, 3], [-84, -14, 5], [-92, -22, 3.5], [-126, -34, 6], [-60, -52, 5], [-52, -60, 3.5], [-26, 14, 4], [-100, -88, 6], [-122, -120, 5], [-66, -112, 5], [-4, 72, 4], [-44, -8, 3]],
    minerio: [[-116, -58], [-120, -62], [-115, -67], [-119, -71], [-58, 114], [-53, 118], [-62, 119], [-54, 111]], gas: [[-108, -62], [-67, 113]], lagos: [[-30, 32, 9], [-50, 6, 8], [-2, 44, 7], [-86, -46, 9], [-8, 108, 9]], lava: [] },
  { id: 'pantano', nome: 'Pântano', txt: 'Mata fechada e água por todo lado. Rio estreito nas curvas, três pontes e muitos lagos.', base: [-86, 98], rio: { amp: 9, onda: 20, pontes: [104, 0, -104] },
    rochas: [[-50, 72, 4], [-42, 82, 3], [-72, 52, 4.5], [-62, 46, 3], [-122, 84, 5], [-120, 48, 5], [-108, 40, 3.5], [-40, 122, 5], [-96, 8, 4.5], [-86, 0, 3], [-60, 14, 4], [-24, 58, 4], [-16, 92, 4], [-126, -30, 6], [-122, -60, 4], [-70, -26, 3.5], [-126, 126, 5], [-4, 124, 5], [-112, -92, 5]],
    minerio: [[-112, -30], [-116, -26], [-111, -38], [-116, -43], [-24, 110], [-29, 114], [-19, 116], [-26, 118]], gas: [[-104, -34], [-34, 108]], lagos: [[-92, 26, 9], [-34, 96, 6], [-44, 48, 8], [-120, 6, 8], [-80, -14, 6]], lava: [] },
];
for (const M of MAPAS) {
  const [bx, bz] = M.base, rio = M.rio; M.BASE = [[bx, bz], [-bx, -bz]]; M.ROCKS = mirror(M.rochas); M.LAGOS = mirror(M.lagos).map(l => [...l, 1]); /* o quarto valor avisa o caça que pode passar por cima */ M.LAVA = mirror(M.lava); M.rioLava = !!(rio && rio.lava);
  // Minério: o anel da base primeiro (o bot conta com essa ordem), depois as expansões. Gás: exigido por tanques, caças e melhorias; o quarto valor marca o tipo.
  const ore = mirror([...anel(M.BASE[0]), ...M.minerio.map(m => [...m, 1.3])]); M.GAS0 = ore.length;
  M.NODES = ore.concat(mirror([[bx - 10.7, bz - 9, 1.6], [bx + 9, bz + 10.7, 1.6], ...M.gas.map(m => [...m, 1.6])]).map(n => [...n, 1]));
  const off = s => rio.amp * Math.sin(s / rio.onda), RIO = M.RIO = []; if (rio) for (let s = RIO_S0; s <= -RIO_S0; s += RIO_PASSO) RIO.push([(s - off(s)) * q2, (s + off(s)) * q2]);
  M.faixa = rio ? rio.amp + RIO_CHEIO + 5 : -1; // fora desta distância da diagonal não há rio
  M.rioPerto = (x, z) => { // [distância até o meio do leito, ponto mais próximo]
    if (!rio) return [1e9, x, z]; const i0 = Math.round(((x + z) * q2 - RIO_S0) / RIO_PASSO); let b = 1e9, bx = 0, bz = 0;
    for (let i = Math.max(1, i0 - 9); i <= Math.min(RIO.length - 1, i0 + 10); i++) {
      const [ax, az] = RIO[i - 1], dx = RIO[i][0] - ax, dz = RIO[i][1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1), px = ax + dx * t, pz = az + dz * t, d = hyp(x - px, z - pz);
      if (d < b) { b = d; bx = px; bz = pz; }
    } return [b, bx, bz];
  };
  // Ponte: x, z no meio do rio; tx, tz seguem a correnteza; L é meio comprimento (de margem a margem), W meia largura.
  M.PONTES = rio ? rio.pontes.map(s => { const d = rio.amp / rio.onda * Math.cos(s / rio.onda), l = hyp(1 - d, 1 + d); return { x: (s - off(s)) * q2, z: (s + off(s)) * q2, tx: (1 - d) / l, tz: (1 + d) / l, L: 22, W: 3 }; }) : [];
  M.ponteEm = (x, z) => M.PONTES.find(p => { const dx = x - p.x, dz = z - p.z; return Math.abs(dx * p.tx + dz * p.tz) < p.W && Math.abs(dz * p.tx - dx * p.tz) < p.L; });
  M.naPonte = (x, z) => !!M.ponteEm(x, z);
  M.noLeito = (x, z, d, coberta) => Math.abs(z - x) * q2 < M.faixa && M.rioPerto(x, z)[0] < d && (coberta || !M.naPonte(x, z));
  M.naAgua = (x, z) => !M.rioLava && M.noLeito(x, z, RIO_CALMO);
    const leito = (g, d, coberta) => { for (let i = 0; i < G * G; i++) if (M.noLeito((i % G + .5) * CELL - HALF, ((i / G | 0) + .5) * CELL - HALF, d, coberta)) g[i] = 1; return g; };
  // Uma grade para cada combinação de terreno (m) e fase do rio (0 calmo, 1 alarme, 2 coberto), feita na primeira vez que alguém precisa
  const prontas = {}; M.salvo = m => !!(m & (M.rioLava ? FOGO : CHEIA)); // a cheia deste mapa não mata
  M.grade = (m, fase) => { if (M.salvo(m)) fase = 0; const k = m * 3 + fase; if (prontas[k]) return prontas[k]; if (fase) return prontas[k] = leito(M.grade(m, 0).slice(), RIO_CHEIO + 1, fase > 1);
    const g = new Uint8Array(G * G); for (const o of M.ROCKS.concat(m & AGUA ? [] : M.LAGOS, m & FOGO ? [] : M.LAVA)) marca(g, o[0], o[1], o[2] + 1.1); if (M.rioLava && !(m & FOGO)) leito(g, RIO_CALMO + 1.2); return prontas[k] = g; };
}
const num = (v, lim = HALF) => Number.isFinite(v) ? clamp(v, -lim, lim) : 0;
const turn = (a, b, m) => { let d = (b - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return a + clamp(d, -m, m); };
const fwd = y => [-Math.sin(y), -Math.cos(y)];
const face = (dx, dz) => Math.atan2(-dx, -dz);

function collide(u, r, solids) {
  for (const s of solids) {
    const dx = u.x - s[0], dz = u.z - s[1], d = hyp(dx, dz), m = s[2] + r;
    if (d < m) { const k = d > .01 ? m / d : 1; u.x = s[0] + (d > .01 ? dx * k : m); u.z = s[1] + dz * k; }
  }
  u.x = clamp(u.x, -HALF + 2, HALF - 2); u.z = clamp(u.z, -HALF + 2, HALF - 2);
}

// Movimento em primeira pessoa. O cliente usa a mesma função para prever a própria posição.
function driveStep(u, i, dt, solids, M) {
  const D = u.D || DEF[u.t], spd = D.spd * (u.vk || 1), px = u.x, pz = u.z; u.aim = i.yaw; u.pitch = i.pitch;
  if (u.t === 'moto') { // a moto acelera e freia; o corpo segue o mouse, mais devagar quanto maior a velocidade
    u.v = u.v || 0; const top = spd * (i.run ? 1.55 : 1.2);
    u.v += (i.f > 0 ? (top - u.v) * 1.6 : i.f < 0 ? (-top * .3 - u.v) * 2.4 : -u.v * 1.1) * dt;
    u.yaw = turn(u.yaw, i.yaw, (3.4 - Math.min(1.6, Math.abs(u.v) / top * 1.6)) * dt);
    const [a, b] = fwd(u.yaw); u.x += a * u.v * dt; u.z += b * u.v * dt;
  } else if (u.t === 'tanque') {
    u.yaw -= i.s * 1.5 * dt;
    const [a, b] = fwd(u.yaw), v = i.f * spd * (i.f < 0 ? .7 : 1.35) * dt; u.x += a * v; u.z += b * v;
  } else {
    u.yaw = i.yaw;
    const [a, b] = fwd(i.yaw), l = hyp(i.f, i.s) || 1, v = spd * (i.run ? 1.6 : 1.1) * dt / l;
    const c = D.air ? Math.cos(i.pitch) : 1;
    u.x += (a * i.f * c - b * i.s) * v; u.z += (b * i.f * c + a * i.s) * v;
    if (D.air) u.y = clamp(u.y + (Math.sin(i.pitch) * i.f * v) + i.up * 9 * dt, 3, 32);
    else if (D.inf) { // pulo: só sai do chão, gravidade traz de volta
      u.vy = u.vy || 0; if (i.up > 0 && u.y <= 0 && u.vy <= 0) u.vy = 6.2;
      if (u.y > 0 || u.vy > 0) { u.vy -= 19 * dt; u.y += u.vy * dt; if (u.y <= 0) { u.y = 0; u.vy = 0; } }
    }
  }
  if (!D.air && !(D.meio & AGUA) && M.naAgua(px, pz)) { u.x = px + (u.x - px) * .6; u.z = pz + (u.z - pz) * .6; } // água pela canela atrasa
  const ox = u.x, oz = u.z; collide(u, D.r, D.air ? solids.filter(s => !s[3] && u.y < s[2] * 1.3 + .6) : D.meio & AGUA ? solids.filter(s => !s[3]) : solids); // o caça passa por cima do que for mais baixo e dos lagos
  if (u.t === 'moto' && hyp(u.x - ox, u.z - oz) > .02) u.v *= .7; // batida perde velocidade
}

class Sim {
  constructor(vazio, raca = [0, 1], mapa = 0) {
    this.M = MAPAS[mapa] || MAPAS[0]; this.raca = raca; this.misseis = []; this.rads = [];
    this.ents = new Map(); this.nid = 1; this.time = 0; this.tick = 0; this.over = null;
    this.ore = [150, 150]; this.gas = [40, 40]; this.up = [{ arma: 0, couraca: 0 }, { arma: 0, couraca: 0 }]; this.ev = []; this.seen = [new Set(), new Set()]; this.drive = [null, null];
    this.bots = []; this.stats = [{ k: 0, l: 0 }, { k: 0, l: 0 }]; this.cx = []; this.cid = 1;
    this.nodes = this.M.NODES.map(([x, z, r, g], i) => ({ i, x, z, r, g: g || 0, ore: g ? 3000 : 1500 }));
    if (!vazio) this.M.BASE.forEach(([x, z], t) => {
      const s = t ? -1 : 1;
      this.add('central', t, x, z, 1); this.add('quartel', t, x + 17 * s, z + 3 * s, 1);
      for (let i = 0; i < 5; i++) this.add('coletor', t, x - 7 * s, z + (i * 2 - 4) * s).order = { k: 'gather', n: t + i * 2 };
      for (let i = 0; i < 4; i++) this.add('soldado', t, x + (12 + i * 2) * s, z - 10 * s);
      for (let i = 0; i < 2; i++) this.add('cria', t, x + (13 + i * 2) * s, z - 13 * s);
      this.add('tanque', t, x + 7 * s, z - 13 * s); this.add('caca', t, x + 2 * s, z - 15 * s);
    });
    this.regrid();
  }
  tab(team) { return TAB[this.raca[team]]; }
  add(t, team, x, z, built) {
    const D = this.tab(team)[t], e = { id: this.nid++, t, team, D, x, z, y: D.air ? 9 : 0, yaw: team ? 2.4 : -.75, aim: team ? 2.4 : -.75, pitch: 0, hp: D.hp, r: D.r, cd: 0 };
    if (D.b) { e.built = built ? 1 : 0; e.q = []; e.prog = 0; e.yaw = e.aim = 0; if (!built) e.hp = D.hp * .1; if (D.esc) e.esc = built ? D.esc : 0; } else { if (D.esc) e.esc = D.esc; e.order = { k: 'idle' }; e.carry = 0; e.arma = D.armas ? D.armas[0] : 0; e.mun = ARMAS.map(a => a.pente); e.res = ARMAS.map(a => a.res); e.rl = 0; e.look = Math.random() * .3; }
    this.ents.set(e.id, e); return e;
  }
  regrid() {
    const s = this.solids = this.M.ROCKS.concat(this.M.LAGOS), n0 = s.length;
    for (const e of this.ents.values()) if (e.D.b) s.push([e.x, e.z, e.r]);
    for (const n of this.nodes) if (n.ore > 0) s.push([n.x, n.z, n.r]);
    this.secos = s.filter(o => !o[3]); this.fields = new Map(); this.grades = {}; this.obras = s.slice(n0); this.grid = this.grade(0);
  }
  // Grade de quem tem o terreno m, com prédios e jazidas; seca = 1 ignora a cheia
  grade(m = 0, seca = 0) { const k = m * 2 + seca; let g = this.grades[k]; if (!g) { g = this.grades[k] = this.M.grade(m, seca ? 0 : this.perigo || 0).slice(); g.k = k; for (const o of this.obras) marca(g, o[0], o[1], o[2] + 1.1); } return g; }
  cell(x, z) { return clamp((x + HALF) / CELL | 0, 0, G - 1) + clamp((z + HALF) / CELL | 0, 0, G - 1) * G; }

  // Campo de fluxo: um único cálculo de rota serve para todo o grupo que vai ao mesmo lugar.
  field(x, z, r, grid = this.grid) {
    const key = this.cell(x, z), kf = key + grid.k * G * G; let f = this.fields.get(kf); if (f) return f;
    if (this.fields.size > 160) this.fields.clear();
    f = new Int32Array(G * G).fill(1e9); const B = [[]];
    const R = Math.ceil((r + 3) / CELL), cx = key % G, cz = key / G | 0;
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const a = cx + i, b = cz + j; if (a < 0 || b < 0 || a >= G || b >= G) continue;
      if (hyp(i, j) * CELL <= r + 2.6) { f[a + b * G] = 0; B[0].push(a + b * G); }
    }
    for (let c = 0; c < B.length; c++) { const q = B[c]; if (q) for (const k of q) { if (f[k] !== c) continue;
      const a = k % G, b = k / G | 0;
      for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
        if (!i && !j) continue; const p = a + i, q2 = b + j; if (p < 0 || q2 < 0 || p >= G || q2 >= G) continue;
        const n = p + q2 * G; if (grid[n] || (i && j && (grid[a + q2 * G] || grid[p + b * G]))) continue;
        const v = c + (i && j ? 7 : 5); if (v < f[n]) { f[n] = v; (B[v] = B[v] || []).push(n); }
      } } }
    this.fields.set(kf, f); return f;
  }
  clear(x0, z0, x1, z1, grid = this.grid) { const d = hyp(x1 - x0, z1 - z0), n = Math.ceil(d); for (let i = 1; i < n; i++) if (grid[this.cell(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n)]) return false; return true; }
  go(u, x, z, r, dt) {
    const D = u.D; let dx = x - u.x, dz = z - u.z; const g = D.air ? null : this.grade(D.meio);
    if (g && !this.clear(u.x, u.z, x, z, g)) {
      let f = this.field(x, z, r, g), c = this.cell(u.x, u.z), tx = null, tz; const ilhado = this.perigo && f[c] >= 1e9; if (ilhado) f = this.field(x, z, r, this.grade(D.meio, 1)); // o rio cortou o caminho: vai até a margem
      for (let s = 0; s < 5; s++) {
        let best = g[c] ? 1e9 : f[c], bc = -1; const a = c % G, b = c / G | 0;
        for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const p = a + i, q = b + j; if (p < 0 || q < 0 || p >= G || q >= G) continue; const n = p + q * G; if (!g[n] && f[n] < best) { best = f[n]; bc = n; } }
        if (bc < 0) break; const nx = (bc % G + .5) * CELL - HALF, nz = ((bc / G | 0) + .5) * CELL - HALF;
        if (tx !== null && !this.clear(u.x, u.z, nx, nz, g)) break; tx = nx; tz = nz; c = bc;
      }
      if (tx !== null) { dx = tx - u.x; dz = tz - u.z; } else if (ilhado && f[c] < 1e9) { u.order.wait = 0; return; } // e espera a água baixar
    }
    const d = hyp(dx, dz); if (d < .01) return;
    const y = face(dx, dz); u.yaw = turn(u.yaw, y, (u.t === 'tanque' ? 3 : 9) * dt);
    const k = Math.min(d, D.spd * (u.vk || 1) * (D.air || D.meio & AGUA || !this.M.naAgua(u.x, u.z) ? 1 : .6) * dt * (u.t === 'tanque' && Math.abs(turn(u.yaw, y, 9) - u.yaw) > .8 ? .25 : 1)) / d;
    u.x += dx * k; u.z += dz * k; u.moving = 1;
  }
  // Efeito k do poder ligado; p é o valor de quem está sem poder
  ef(u, k, p = 1) { return u.pf > this.time ? PODER[this.raca[u.team]][u.t][k] ?? p : p; }
  gasta(u) { if (u.pn > 0 && u.pf > this.time && --u.pn <= 0) u.pf = this.time; }
  poder(u) {
    const P = PODER[this.raca[u.team]][u.t]; if (!P || u.dead || u.pc > this.time) return false; const perto = e => !e.dead && hyp(e.x - u.x, e.z - u.z) - e.r < P.raio;
    if (P.cura) { const f = this.own(u.team, e => VIVOS.includes(e.t) && e.hp < e.D.hp && perto(e)); if (!f.length) return false; for (const e of f) { e.hp = Math.min(e.D.hp, e.hp + e.D.hp * P.cura); this.ev.push(['c', u.id, e.id, 1]); } } // sem ninguém ferido, não gasta
    if (P.tremor) { const f = this.own(1 - u.team, e => !e.D.air && perto(e)); if (!f.length) return false; for (const e of f) { this.hurt(e, P.tremor, u); e.lento = this.time + 3; } }
    u.pf = this.time + P.dur; u.pc = this.time + P.rec; u.pn = P.n || 0; if (P.e && u.D.esc) u.esc = Math.min(u.D.esc, u.esc + u.D.esc * P.e); this.ev.push(['P', u.id, u.t, u.x, u.y, u.z]); return true;
  }
  can(u, e) { return !u.D.cura && !(u.D.noAir && e.D.air); }
  sight(u, e) {
    if (u.D.air || e.D.air) return true;
    const dx = e.x - u.x, dz = e.z - u.z, L = dx * dx + dz * dz || 1;
    for (const r of this.M.ROCKS) { const t = clamp(((r[0] - u.x) * dx + (r[1] - u.z) * dz) / L, 0, 1); if (hyp(u.x + dx * t - r[0], u.z + dz * t - r[1]) < r[2] * .85) return false; } return true;
  }
  acquire(u, R) {
    let b = null, bd = 1e9;
    for (const e of this.ents.values()) if (e.team !== u.team && this.can(u, e)) {
      const d = hyp(e.x - u.x, e.z - u.z) - e.r; if (d < R && d + (e.D.b ? 30 : e.D.army ? 0 : 6) < bd) { bd = d + (e.D.b ? 30 : e.D.army ? 0 : 6); b = e; }
    } return b;
  }
  hurt(e, dmg, by) {
    if (e.prot > this.time) return; // herói que acabou de voltar
    if (e.t === 'guardiao' && by.x !== undefined && Math.abs(turn(e.aim, face(by.x - e.x, by.z - e.z), 9) - e.aim) < 1.05) dmg *= ESCUDO;
    dmg *= this.ef(e, 'd'); if (e.firme) dmg *= e.firme; // personagem com nome aguenta mais
    const m = by.D.vs || {}; dmg *= (1 + .12 * this.up[by.team].arma) * (1 - .1 * this.up[e.team].couraca) * (e.D.b ? m.predio || 1 : m[e.t] || (e.D.inf && m.soldado) || 1);
    if (e.esc > 0) { const a = Math.min(e.esc, dmg); e.esc -= a; dmg -= a; } e.hp -= dmg; e.hit = this.time;
    if (e.hp <= 0 && !e.dead) { e.dead = 1; this.stats[by.team].k++; this.stats[e.team].l++; }
    else if (by.team !== e.team && !e.D.b && !e.drive && e.order.k === 'idle' && e.D.army && !e.D.cura) e.order = { k: 'attack', id: by.id, soft: 1 };
  }
  // Dano do terreno, sem autor: k = 1 afogado, 2 queimado na lava
  ambiente(e, dmg, k) { e.hp -= dmg; e.hit = this.time; if (e.hp <= 0 && !e.dead) { e.dead = 1; e.morte = k; this.stats[e.team].l++; } }
  blast(x, y, z, u, dmg, skip, R = u.D.splash) {
    for (const e of this.ents.values()) if (e.team !== u.team && e !== skip && Math.abs(e.y - y) < 4) { const d = hyp(e.x - x, e.z - z) - e.r; if (d < R) this.hurt(e, dmg * (d < 1 ? .8 : .5), u); }
  }
  shoot(u, e) {
    const dmg = u.D.dmg * this.ef(u, 'f'), cdt = u.D.cdt / this.ef(u, 'c'), R = (u.D.splash || 0) * this.ef(u, 's'); this.gasta(u);
    if (u.D.melee) { u.cd = cdt; this.ev.push(['b', u.id, u.t, (u.x + e.x) / 2, e.y + 1, (u.z + e.z) / 2, e.x, e.y, e.z]); return this.hurt(e, dmg, u); }
    u.cd = cdt; this.ev.push(['s', u.id, u.t, u.x, u.y + (u.D.air ? 0 : u.D.b ? 4.6 : 1.5), u.z, e.x, e.y + (e.D.b ? 2 : 1), e.z, 1]);
    this.hurt(e, dmg, u); if (R) this.blast(e.x, e.y, e.z, u, dmg, e, R);
  }
  // Tiro em primeira pessoa: raio a partir do olho, bloqueado por rochas e pelo chão.
  // Pontos fracos dobram o dano: cabeça do soldado, traseira do tanque e do bruto, motor do caça.
  trigger(u) {
    if (u.D.cura || u.t === 'coletor') { const e = this.miraAliado(u); if (e) { u.cd = .25; this.socorre(u, e, .25); return; } if (u.D.cura) { u.cd = .1; return; } }
    const c = this.ef(u, 'c'), pw = { f: this.ef(u, 'f'), s: this.ef(u, 's'), al: 1 + this.ef(u, 'al', 0) / u.D.range };
    if (!u.D.armas) { u.cd = u.D.cdt * .85 / c; this.ray(u, { dmg: u.D.dmg * 1.35, range: u.D.melee ? 3.2 : u.D.range * 2.4, splash: u.D.splash, esp: 0 }, 0, pw); return this.gasta(u); }
    const a = ARMAS[u.arma]; if (u.rl > 0) return; if (u.mun[u.arma] <= 0) { if (u.res[u.arma] > 0) u.rl = a.rec; else u.cd = .3; return; }
    u.cd = a.cdt / c; u.mun[u.arma]--; for (let i = 0; i < (a.pel || 1); i++) this.ray(u, { ...a, esp: a.esp * (u.drive.mira ? .12 : 1) }, u.arma, pw); this.gasta(u);
    if (!u.mun[u.arma] && u.res[u.arma] > 0) u.rl = a.rec;
  }
  ray(u, a, w, pw) {
    a = { ...a, dmg: a.dmg * pw.f, range: a.range * pw.al, splash: a.splash && a.splash * pw.s };
    const D = u.D, r1 = Math.random() * 6.283, r2 = Math.sqrt(Math.random()) * a.esp, yaw = u.aim + Math.cos(r1) * r2, pit = u.pitch + Math.sin(r1) * r2;
    const ox = u.x, oy = u.y + D.eye, oz = u.z, c = Math.cos(pit), dx = -Math.sin(yaw) * c, dy = Math.sin(pit), dz = -Math.cos(yaw) * c;
    let t = a.range, hit = null, crit = 0; if (dy < 0) t = Math.min(t, -oy / dy); const A = dx * dx + dz * dz || 1e-6;
    const cyl = (x, z, r) => { const ax = ox - x, az = oz - z, B = ax * dx + az * dz, q = B * B - A * (ax * ax + az * az - r * r); return q < 0 ? -1 : (-B - Math.sqrt(q)) / A; };
    for (const r of this.M.ROCKS) { const k = cyl(r[0], r[1], r[2] * .85); if (k > 0 && k < t && oy + dy * k < r[2] * 1.1) t = k; }
    for (const e of this.ents.values()) if (e.team !== u.team) {
      const R = e.D.b ? e.r : Math.max(D.melee ? 1.3 : .8, e.r), k = cyl(e.x, e.z, R); if (k < 0 || k > t) continue; const y = oy + dy * k, top = { tanque: 3, bruto: 3.6, cria: 1.5, alvo: 2.4, moto: 1.8 }[e.t] || 2.25;
      if (!(e.D.b && e.t !== 'alvo' ? y < e.r * 1.4 : e.D.air ? Math.abs(y - e.y) < 1.4 : y - e.y < top && y > e.y - .1)) continue; // e.y conta o soldado no ar
      t = k; hit = e; const lado = Math.abs((ox - e.x) * dz - (oz - e.z) * dx) / Math.sqrt(A), [fx, fz] = fwd(e.yaw), tras = (dx * fx + dz * fz) / Math.sqrt(A) > .5;
      crit = e.D.inf ? (oy + dy * (k + R) - e.y > 1.58 && lado < .42 ? 1 : 0) : (e.t === 'tanque' || e.t === 'bruto' || e.D.air) && tras ? 1 : 0;
    }
    const x = ox + dx * t, y = Math.max(0, oy + dy * t), z = oz + dz * t;
    this.ev.push(D.melee ? ['b', u.id, u.t, x, y, z, x, y, z, hit ? 2 : 0] : ['s', u.id, u.t, u.x, oy - .3, u.z, x, y, z, hit ? 2 + crit : 0, w]);
    if (hit) { if (crit) u.crits = (u.crits || 0) + 1; this.hurt(hit, a.dmg * (crit ? 2 : 1), u); } if (a.splash) this.blast(x, hit ? hit.y : y, z, u, a.dmg, hit, a.splash);
  }
  // Explosão atômica: atinge todo mundo, inclusive quem lançou; depois fica a radiação
  explode(m) {
    this.ev.push(['N', 0, m.team, m.x, m.z]); this.rads.push({ x: m.x, z: m.z, fim: this.time + BOMBA.rad }); const by = { D: {}, team: m.team, id: 0 };
    for (const e of [...this.ents.values()]) { const d = Math.max(0, hyp(e.x - m.x, e.z - m.z) - e.r * .6); if (d > BOMBA.raio || e.dead) continue; const k = 1 - d / BOMBA.raio, g = BOMBA.borda + (BOMBA.dano - BOMBA.borda) * Math.min(1, k * 1.35); if (e.team === m.team) this.ambiente(e, g, 3); else this.hurt(e, g, by); }
  }
  ve(team, x, z, r = 0) { for (const u of this.ents.values()) if (u.team === team && hyp(u.x - x, u.z - z) < u.D.vis * (u.drive ? 2.6 : 1) + r) return true; return false; }
  // Um pulso de cura ou conserto. Devolve falso quando falta minério para continuar.
  socorre(u, e, dt) {
    const cura = u.D.cura; let n = Math.min(e.D.hp - e.hp, (cura || e.D.hp / e.D.time) * this.ef(u, 'col') * dt);
    if (!cura) { u.divida = (u.divida || 0) + e.D.cost * CONSERTO.custo * n / e.D.hp; const c = Math.floor(u.divida); if (c > this.ore[u.team]) { u.divida = 0; return false; } this.ore[u.team] -= c; u.divida -= c; }
    e.hp += n; if (!(u.puls > this.time)) { u.puls = this.time + .22; this.ev.push(['c', u.id, e.id, cura ? 1 : 0]); } return true;
  }
  // Em primeira pessoa: o aliado ferido mais perto do centro da mira, a até 9 m
  miraAliado(u) {
    let b = null, bd = .35; for (const e of this.ents.values()) { if (!trata(u, e)) continue; const dx = e.x - u.x, dz = e.z - u.z, d = hyp(dx, dz) - e.r; if (d > 9) continue; const a = Math.abs(turn(u.aim, face(dx, dz), 9) - u.aim) - Math.atan2(e.r, d + e.r); if (a < bd) { bd = a; b = e; } } return b;
  }
  // Manda os socorristas mais próximos até cada ferido: serve ao botão do jogador e ao bot
  chama(team, us, feridos) {
    const livres = us.filter(u => u.order.k !== 'trata' && u.order.k !== 'build'); let n = 0;
    for (const e of feridos) { const p = livres.filter(u => trata(u, e)), u = this.near(p, e.x, e.z); if (!u) continue; u.order = { k: 'trata', id: e.id, back: u.order }; livres.splice(livres.indexOf(u), 1); n++; } return n;
  }
  emObra(b) { return this.own(b.team, u => !u.D.b && !u.drive && u.order.k === 'build' && u.order.id === b.id).length > 0; }
  emSocorro(e) { return this.own(e.team, u => !u.D.b && !u.drive && u.order.k === 'trata' && u.order.id === e.id).length > 0; }
  near(list, x, z) { let b = null, d = 1e9; for (const e of list) { const k = hyp(e.x - x, e.z - z); if (k < d) { d = k; b = e; } } return b; }
  own(team, f) { const r = []; for (const e of this.ents.values()) if (e.team === team && f(e)) r.push(e); return r; }
  supply(team) { let s = 0, c = 0; for (const e of this.ents.values()) if (e.team === team) { if (e.D.b) { if (e.built >= 1) c += e.D.cap; for (const q of e.q) s += this.tab(team)[q].sup * (this.tab(team)[q].n || 1); } else s += e.D.sup; } return [s, Math.min(c, 100)]; }
  canPlace(t, x, z) {
    const r = DEF[t].r; if (Math.abs(x) > HALF - r - 2 || Math.abs(z) > HALF - r - 2) return false;
    if (this.M.rioPerto(x, z)[0] < RIO_CHEIO + r + 2 || this.M.LAVA.some(l => hyp(l[0] - x, l[1] - z) < l[2] + r + 2)) return false;
    return this.solids.every(s => hyp(s[0] - x, s[1] - z) > s[2] + r + 2.5);
  }

  // Todo comando do jogador passa por aqui. Posse e números são sempre validados.
  cmd(team, c) {
    if (this.over || !c || typeof c !== 'object') return;
    const mine = id => { const e = this.ents.get(id); return e && e.team === team ? e : null; };
    const us = Array.isArray(c.ids) ? [...new Set(c.ids.slice(0, 120))].map(mine).filter(e => e && !e.D.b && !e.drive) : [];
    const x = num(c.x), z = num(c.z);
    // Fila (Shift): a ordem nova entra depois da atual. Sem Shift, a ordem nova apaga a fila.
    if (FILA.has(c.k)) { if (c.fila) { const antes = us.map(u => u.order), livre = us.map(u => (u.order.k === 'idle' || u.order.k === 'gather') && !(u.fila && u.fila.length)); this.cmd(team, { ...c, fila: 0, junta: 1 }); us.forEach((u, i) => { if (livre[i] || u.order === antes[i]) return; const nova = u.order; u.order = antes[i]; if ((u.fila = u.fila || []).length < 12) u.fila.push(nova); }); return; } if (!c.junta) for (const u of us) u.fila = null; }
    switch (c.k) {
      case 'move': case 'amove': {
        const n = us.length;
        // formação em espiral em volta do destino: cada um ocupa só o espaço do seu tamanho, os maiores por fora. A vaga fica com quem já está daquele lado do grupo, e ninguém cruza a frente dos outros
        const mx = us.reduce((s, u) => s + u.x, 0) / n, mz = us.reduce((s, u) => s + u.z, 0) / n, fila = us.slice().sort((a, b) => a.r - b.r); let area = 0; const vagas = fila.map((u, i) => { const e = (2 * u.r + .65) ** 2; area += i ? e : 0; return [i * 2.4, .62 * Math.sqrt(area)]; });
        for (let i = n - 1; i >= 0; i--) { // de fora para dentro
          const [a, r] = vagas[i], vx = mx + Math.cos(a) * r, vz = mz + Math.sin(a) * r; let m = i; for (let j = i - 1; j >= 0 && fila[j].r === fila[i].r; j--) if (hyp(fila[j].x - vx, fila[j].z - vz) < hyp(fila[m].x - vx, fila[m].z - vz)) m = j; const u = fila.splice(m, 1)[0]; let gx = clamp(x + Math.cos(a) * r, 3 - HALF, HALF - 3), gz = clamp(z + Math.sin(a) * r, 3 - HALF, HALF - 3);
          if (!u.D.air && this.grade(u.D.meio)[this.cell(gx, gz)]) { gx = x; gz = z; }
          u.order = { k: c.k, x: gx, z: gz };
        } break;
      }
      case 'attack': { const e = this.ents.get(c.t); if (e && e.team !== team) for (const u of us) u.order = this.can(u, e) ? { k: 'attack', id: e.id } : { k: 'amove', x: e.x, z: e.z }; break; }
      case 'gather': { const n = this.nodes[c.n | 0]; if (n) for (const u of us) u.order = u.t === 'coletor' ? { k: 'gather', n: n.i } : { k: 'move', x: n.x, z: n.z }; break; }
      case 'poder': { const L = Array.isArray(c.ids) ? [...new Set(c.ids.slice(0, 120))].map(mine) : []; for (const u of L) if (u && !u.D.b) this.poder(u); break; } // vale também para quem está sendo pilotado
      case 'stop': for (const u of us) u.order = { k: 'idle' }; break;
      case 'build': {
        const D = Object.hasOwn(DEF, c.t) && this.tab(team)[c.t], u = us.find(u => u.t === 'coletor');
        if (D && D.b && u && this.pay(team, D) && this.canPlace(c.t, x, z) && this.tech(team, c.t)) u.order = { k: 'build', t: c.t, x, z }; break;
      }
      case 'obra': { // retoma um prédio parado; um construtor por prédio, sem cobrar de novo
        const b = mine(c.id); if (!b || !b.D.b || b.built >= 1 || this.emObra(b)) break;
        const w = us.filter(u => u.t === 'coletor'), livres = w.filter(u => u.order.k !== 'build'), u = this.near(livres.length ? livres : w, b.x, b.z);
        if (u) u.order = { k: 'build', t: b.t, x: b.x, z: b.z, id: b.id }; break;
      }
      case 'trata': { const e = mine(c.t); if (e) for (const u of us) if (trata(u, e)) u.order = { k: 'trata', id: e.id, back: u.order.k === 'gather' ? u.order : u.order.back }; break; }
      case 'socorro': { // unidades feridas selecionadas chamam o Médico ou o Coletor mais próximo
        const f = Array.isArray(c.ids) ? [...new Set(c.ids.slice(0, 120))].map(mine).filter(e => e && e.hp < e.D.hp && !this.emSocorro(e)) : [];
        this.chama(team, this.own(team, u => !u.D.b && !u.drive && (u.D.cura || u.t === 'coletor')), f.sort((a, b) => a.hp / a.D.hp - b.hp / b.D.hp)); break;
      }
      case 'train': {
        const b = mine(c.id), D = Object.hasOwn(DEF, c.t) && this.tab(team)[c.t]; if (!b || !b.D.b || b.built < 1 || !D || !b.D.makes.includes(c.t) || b.q.length >= 5 || !this.pay(team, D)) break;
        if (!this.tech(team, c.t)) break; if (D.up === 2) { if (b.bomba || b.q.length) break; } else if (D.up && this.up[team][c.t] + this.own(team, e => e.D.b).reduce((n, e) => n + e.q.filter(q => q === c.t).length, 0) >= 3) break;
        const [s, cap] = this.supply(team); if (s + D.sup * (D.n || 1) > cap) break; this.pay(team, D, 1); b.q.push(c.t); break;
      }
      case 'bomba': { // lança a bomba pronta sobre um ponto que a equipe enxerga
        const b = mine(c.id); if (!b || b.t !== 'silo' || !b.bomba || b.built < 1 || !this.ve(team, x, z)) break;
        b.bomba = 0; this.misseis.push({ x, z, team, t: this.time + BOMBA.queda }); this.ev.push(['n', b.id, team, b.x, b.z, x, z, BOMBA.queda]); break;
      }
      case 'cancel': { const b = mine(c.id); if (b && b.D.b && b.q.length) { this.pay(team, this.tab(team)[b.q.pop()], -1); if (!b.q.length) b.prog = 0; } break; }
      case 'rally': { const b = mine(c.id); if (b && b.D.b) b.rally = [x, z]; break; }
      case 'possess': { const u = mine(c.id); if (u && !u.D.b) { this.release(team); u.drive = { f: 0, s: 0, up: 0, yaw: u.aim, pitch: 0 }; this.drive[team] = u; } break; }
      case 'release': this.release(team); break;
      case 'drive': { const u = this.drive[team]; if (u) u.drive = { f: num(c.f, 1), s: num(c.s, 1), up: num(c.up, 1), yaw: num(c.yaw, 1e4), pitch: num(c.pitch, 1.5), run: !!c.run, fire: !!c.fire, mira: !!c.mira };
        if (u && u.D.armas) { const w = c.w | 0; if (u.D.armas.includes(w) && w !== u.arma) { u.arma = w; u.rl = 0; u.cd = .35; u.trocas = (u.trocas || 0) + 1; } if (c.rec && !u.rl && u.mun[u.arma] < ARMAS[u.arma].pente && u.res[u.arma] > 0) u.rl = ARMAS[u.arma].rec; } break; }
    }
  }
  // pay(equipe, D) confere o saldo; com 1 cobra, com -1 devolve
  pay(t, D, k = 0) { const g = D.gas || 0; if (k >= 0 && (this.ore[t] < D.cost || this.gas[t] < g)) return false; this.ore[t] -= D.cost * k; this.gas[t] -= g * k; return true; }
  nodeFor(x, z, g = 0) { return this.near(this.nodes.filter(n => n.ore > 0 && n.g === g), x, z); }
  tech(team, t) { const q = DEF[t].req; return !q || this.own(team, e => e.t === q && e.built >= 1).length > 0; }
  release(team) { const u = this.drive[team]; if (u) { u.drive = null; u.fila = null; u.pitch = 0; u.v = 0; u.order = { k: 'idle' }; if (!u.D.air) u.y = u.vy = 0; } this.drive[team] = null; }
  // Caixas de suprimento: caem de unidades destruídas enquanto alguém luta em primeira pessoa e ficam nos pontos das missões
  drop(k, x, z, vida = 40) { if (this.cx.length >= 30) this.cx.shift(); this.cx.push({ id: this.cid++, k, x: clamp(x, -HALF + 3, HALF - 3), z: clamp(z, -HALF + 3, HALF - 3), fim: this.time + vida }); }
  falta(u) { return !!u.D.armas && u.res.some((r, i) => r < ARMAS[i].res); }
  pega(u, k) {
    if (k === CAIXA.vida) { if (u.hp >= u.D.hp) return false; u.hp = Math.min(u.D.hp, u.hp + u.D.hp * .45); return true; }
    if (!this.falta(u)) return false; u.res = ARMAS.map(a => a.res); return true;
  }
  supplies() {
    this.cx = this.cx.filter(c => {
      if (this.time > c.fim) return false;
      for (const u of this.drive) if (u && !u.dead && hyp(u.x - c.x, u.z - c.z) < u.r + 1.1 && this.pega(u, c.k)) { this.ev.push(['p', u.id, c.k, c.x, .5, c.z, 0]); return false; }
      return true;
    });
    for (const u of this.drive) if (u && this.falta(u) && this.own(u.team, b => (b.t === 'central' || b.t === 'quartel') && b.built >= 1 && hyp(b.x - u.x, b.z - u.z) < b.r + 6).length) { u.res = ARMAS.map(a => a.res); this.ev.push(['p', u.id, CAIXA.mun, u.x, .5, u.z, 1]); }
  }

  unit(u, dt) {
    u.cd = Math.max(0, u.cd - dt); u.moving = 0; const D = u.D, o = u.order, al = this.ef(u, 'al', 0); u.vk = this.ef(u, 'v') * (u.lento > this.time && !u.drive ? .5 : 1);
    if (u.drive) { driveStep(u, u.drive, dt, this.solids, this.M); if (u.rl > 0 && (u.rl -= dt) <= 0) { u.rl = 0; const n = Math.min(ARMAS[u.arma].pente - u.mun[u.arma], u.res[u.arma]); u.mun[u.arma] += n; u.res[u.arma] -= n; u.recargas = (u.recargas || 0) + 1; } if (u.drive.fire && u.cd <= 1e-6) this.trigger(u); return; }
    if (u.fila && u.fila.length && (u.order.k === 'idle' || u.order.k === 'gather')) { u.order = u.fila.shift(); return; } // próxima ordem da fila; a coleta não tem fim, então dá lugar
    if (D.air) u.y += clamp(9 - u.y, -6 * dt, 6 * dt);
    else if (this.perigo && !this.M.salvo(D.meio) && Math.abs(u.z - u.x) * q2 < this.M.faixa) { // alarme de cheia: sai do leito e, por fim, das pontes; quem está trocando tiro no leito fica e arrisca
      const [d, px, pz] = this.M.rioPerto(u.x, u.z), p = this.M.ponteEm(u.x, u.z), rival = D.army && this.ents.get(o.k === 'attack' ? o.id : u.tg);
      if (d < RIO_CHEIO + 1.5 && (p ? this.perigo > 1 : !rival || hyp(rival.x - u.x, rival.z - u.z) - rival.r > D.range)) {
        let dx = u.x - px, dz = u.z - pz;
        if (p) { // termina a travessia se der tempo; senão, corre para a ponta mais perto
          const lado = (x, z) => (z - p.z) * p.tx - (x - p.x) * p.tz, m = o.x !== undefined ? o : this.ents.get(o.id), s = (m && this.time % RIO_CICLO < RIO_FECHA + 5 ? lado(m.x, m.z) : lado(u.x, u.z)) < 0 ? -1 : 1; dx = -p.tz * s; dz = p.tx * s;
        } const l = hyp(dx, dz); if (l < .05) { dx = u.team ? q2 : -q2; dz = -dx; } else { dx /= l; dz /= l; }
        const k = Math.min(p ? 9 : RIO_CHEIO + 2.5 - d, D.spd * 1.15 * dt * (!(D.meio & AGUA) && this.M.naAgua(u.x, u.z) ? .6 : 1)); u.x += dx * k; u.z += dz * k; u.yaw = turn(u.yaw, face(dx, dz), 9 * dt); u.aim = turn(u.aim, u.yaw, 5 * dt); u.moving = 1; return;
      }
    }
    if (o.k === 'trata' || (D.cura && (o.k === 'idle' || o.k === 'amove'))) {
      let e = this.ents.get(o.k === 'trata' ? o.id : u.tg);
      if (o.k !== 'trata') { // o Médico procura sozinho o aliado mais ferido por perto
        u.look -= dt; if (u.look <= 0) { u.look = .4; let bd = 1e9; e = null; for (const a of this.ents.values()) if (trata(u, a) && a.hp < a.D.hp - 1) { const d = hyp(a.x - u.x, a.z - u.z), k = d + a.hp / a.D.hp * 10; if (d < 15 && k < bd) { bd = k; e = a; } } u.tg = e ? e.id : 0; }
        if (e && !trata(u, e)) e = null;
      } else if (!e || !trata(u, e)) { u.order = o.back || { k: 'idle' }; return; }
      if (e) {
        const dx = e.x - u.x, dz = e.z - u.z, d = hyp(dx, dz) - e.r - u.r;
        if (d > (D.cura ? D.range : CONSERTO.alcance) - (u.moving ? .6 : 0)) this.go(u, e.x, e.z, e.r, dt); else { u.yaw = turn(u.yaw, face(dx, dz), 9 * dt); if (!this.socorre(u, e, dt)) u.order = o.back || { k: 'idle' }; }
        u.aim = turn(u.aim, u.yaw, 8 * dt); return;
      }
    }
    let tgt = null;
    if (o.k === 'attack') { tgt = this.ents.get(o.id); if (!tgt) { u.order = o.back || { k: 'idle' }; return; } if (o.soft && (!this.can(u, tgt) || hyp(tgt.x - u.x, tgt.z - u.z) > 45)) { u.order = { k: 'idle' }; return; } }
    else if (D.army && !D.cura && (o.k === 'idle' || o.k === 'amove')) { // o Médico fica fora: nele, tg guarda o aliado que está curando
      u.look -= dt; if (u.look <= 0) { u.look = .3; const e = this.acquire(u, (D.agg || D.range + 5) + al); u.tg = e ? e.id : 0; } tgt = this.ents.get(u.tg);
    }
    if (tgt) {
      const dx = tgt.x - u.x, dz = tgt.z - u.z, d = hyp(dx, dz) - tgt.r;
      if (d <= D.range + al && this.sight(u, tgt)) {
        u.aim = turn(u.aim, face(dx, dz), 8 * dt); if (u.t !== 'tanque') u.yaw = u.aim;
        if (u.cd <= 0 && Math.abs(turn(u.aim, face(dx, dz), 9) - u.aim) < .25) this.shoot(u, tgt);
      } else { this.go(u, tgt.x, tgt.z, tgt.r, dt); u.aim = turn(u.aim, u.yaw, 5 * dt); }
      return;
    }
    if (o.k === 'move' || o.k === 'amove') {
      const d = hyp(o.x - u.x, o.z - u.z); if (o.best === undefined || d < o.best - .3) { o.best = d; o.wait = 0; } else o.wait = (o.wait || 0) + dt;
      if (d < .6 || (d < 7 && o.wait > .8) || o.wait > 9) u.order = { k: 'idle' }; else this.go(u, o.x, o.z, 0, dt);
    } else if (o.k === 'gather') {
      if (u.carry) {
        const c = this.near(this.own(u.team, e => e.t === 'central' && e.built >= 1), u.x, u.z); if (!c) return;
        if (hyp(c.x - u.x, c.z - u.z) < c.r + u.r + 1) { (u.cg ? this.gas : this.ore)[u.team] += u.carry; u.carry = 0; } else this.go(u, c.x, c.z, c.r, dt);
      } else {
        let n = this.nodes[o.n]; if (!n || n.ore <= 0) { n = this.nodeFor(u.x, u.z, n ? n.g : 0); if (!n) { u.order = { k: 'idle' }; return; } o.n = n.i; }
        if (hyp(n.x - u.x, n.z - u.z) < n.r + u.r + 1) { u.yaw = face(n.x - u.x, n.z - u.z); o.m = (o.m || 0) + dt * this.ef(u, 'col'); if (o.m > 1.8) { o.m = 0; u.carry = Math.min(n.g ? 6 : 8, n.ore); u.cg = n.g; n.ore -= u.carry; if (n.ore <= 0) this.regrid(); } } else this.go(u, n.x, n.z, n.r, dt);
      }
    } else if (o.k === 'build') {
      const B = this.tab(u.team)[o.t];
      if (o.id) { const b = this.ents.get(o.id); if (!b || b.built >= 1) { const n = this.nodeFor(u.x, u.z); u.order = n ? { k: 'gather', n: n.i } : { k: 'idle' }; return; } if (hyp(b.x - u.x, b.z - u.z) > B.r + 3.5) { this.go(u, b.x, b.z, B.r, dt); u.aim = turn(u.aim, u.yaw, 5 * dt); return; } b.built = Math.min(1, b.built + dt / B.time); b.hp = Math.min(B.hp, b.hp + B.hp * .9 * dt / B.time); u.yaw = face(b.x - u.x, b.z - u.z); }
      else if (hyp(o.x - u.x, o.z - u.z) < B.r + 3) {
        if (!this.pay(u.team, B) || !this.canPlace(o.t, o.x, o.z)) { u.order = { k: 'idle' }; return; }
        this.pay(u.team, B, 1); o.id = this.add(o.t, u.team, o.x, o.z).id; this.regrid();
      } else this.go(u, o.x, o.z, B.r, dt);
    }
    if (!tgt) u.aim = turn(u.aim, u.yaw, 5 * dt);
  }
  step(dt) {
    if (this.over) return; this.time += dt; this.tick++;
    const M = this.M, calmo = (!!this.missao && !this.missao.p?.cheia) || !M.rio, perigo = rioPerigo(this.time, calmo); if (perigo !== (this.perigo || 0)) { this.perigo = perigo; this.regrid(); } // na cheia o leito sai da rota
    for (const b of this.bots) b.think(this, dt);
    for (const e of [...this.ents.values()]) {
      if (e.dead) continue; if (!e.D.b) { this.unit(e, dt); continue; }
      if (e.D.dmg && e.built >= 1) {
        e.cd = Math.max(0, e.cd - dt); e.look = (e.look || 0) - dt; if (e.look <= 0) { e.look = .3; const t = this.acquire(e, e.D.range); e.tg = t ? t.id : 0; } const t = this.ents.get(e.tg);
        if (t && !t.dead && hyp(t.x - e.x, t.z - e.z) - t.r <= e.D.range) { const a = face(t.x - e.x, t.z - e.z); e.aim = turn(e.aim, a, 5 * dt); if (e.cd <= 0 && Math.abs(turn(e.aim, a, 9) - e.aim) < .3 && this.sight(e, t)) this.shoot(e, t); }
      }
      if (e.built >= 1 && e.q.length) { const tb = this.tab(e.team); e.prog += dt / tb[e.q[0]].time; if (e.prog >= 1) {
        e.prog = 0; const t = e.q.shift(); if (tb[t].up === 2) { e.bomba = 1; this.ev.push(['a', e.id, e.team]); continue; } if (tb[t].up) { this.up[e.team][t]++; continue; } const s = e.team ? -1 : 1; for (let n = tb[t].n || 1; n--;) { const u = this.add(t, e.team, e.x + (Math.random() * 3 - 1.5), e.z - (e.r + 2) * s);
        if (e.rally) u.order = { k: 'move', x: e.rally[0], z: e.rally[1] };
        else if (t === 'coletor') u.order = { k: 'gather', n: this.nodeFor(e.x, e.z)?.i ?? 0 };
        else u.order = { k: 'move', x: e.x + (8 + Math.random() * 6) * s, z: e.z - (10 + Math.random() * 6) * s }; }
      } }
    }
    const us = [...this.ents.values()].filter(e => !e.D.b);
    for (let i = 0; i < us.length; i++) { const a = us[i]; // separação entre unidades; coletores atravessam uns aos outros
      for (let j = i + 1; j < us.length; j++) { const b = us[j]; if (!!a.D.air !== !!b.D.air || (a.order.k === 'gather' && b.order.k === 'gather')) continue;
        const dx = a.x - b.x, dz = a.z - b.z, m = a.r + b.r + .25; if (Math.abs(dx) > m || Math.abs(dz) > m) continue; const d = hyp(dx, dz) || .01; if (d >= m) continue;
        const p = (m - d) / d * .5, wa = b.r / (a.r + b.r) * (a.drive ? .2 : 1), wb = a.r / (a.r + b.r) * (b.drive ? .2 : 1); a.x += dx * p * wa; a.z += dz * p * wa; b.x -= dx * p * wb; b.z -= dz * p * wb; } }
    for (const u of us) if (!u.drive) collide(u, u.r, u.D.air ? [] : u.D.meio & AGUA ? this.secos : this.solids);
    const nv = rioNivel(this.time, calmo), larg = rioLargura(nv);
    for (const u of us) if (!u.D.air && !u.dead && u.y < .5) {
      const m = u.D.meio, lava = M.LAVA.some(l => hyp(u.x - l[0], u.z - l[1]) < l[2] - .4) || (M.rioLava && M.noLeito(u.x, u.z, larg - .4, nv >= RIO_COBRE)); if (lava && !(m & FOGO) && nv < .6) this.ambiente(u, 22 * dt, 2);
      if (u.hp < u.D.hp && (lava ? this.raca[u.team] === 1 : m & CHEIA && (M.noLeito(u.x, u.z, larg) && !M.rioLava || M.LAGOS.some(l => hyp(u.x - l[0], u.z - l[1]) < l[2])))) u.hp = Math.min(u.D.hp, u.hp + u.D.hp * .025 * dt); // em casa: Basalto na lava e Micélio na água se refazem
      if (nv >= .6 && !M.salvo(m) && M.noLeito(u.x, u.z, larg - 1.5, nv >= RIO_COBRE) /* na beirada é raso */) this.ambiente(u, (45 + u.D.hp * .3) * dt, M.rioLava ? 2 : 1); // mata antes que dê para atravessar
    }
    if (nv >= .6) this.cx = this.cx.filter(c => !M.noLeito(c.x, c.z, larg - 1.5, nv >= RIO_COBRE)); // a enxurrada leva as caixas
    for (const e of this.ents.values()) if (!e.dead) { const calmo2 = this.time - (e.hit || -9); if (e.D.esc && calmo2 > 4 && e.esc < e.D.esc && !(e.built < 1)) e.esc = Math.min(e.D.esc, e.esc + e.D.esc * .16 * dt); { const r = this.ef(e, 'r', 0); if (r && e.hp < e.D.hp) e.hp = Math.min(e.D.hp, e.hp + e.D.hp * r * dt); } if (e.D.regen && calmo2 > 5 && e.hp < e.D.hp && !(e.built < 1)) e.hp = Math.min(e.D.hp, e.hp + e.D.hp * e.D.regen * dt); }
    this.misseis = this.misseis.filter(m => { if (this.time < m.t) return true; this.explode(m); return false; });
    this.rads = this.rads.filter(q => { for (const e of this.ents.values()) if (!e.D.b && !e.dead && hyp(e.x - q.x, e.z - q.z) < BOMBA.radRaio) this.ambiente(e, BOMBA.radDano * dt, 3); return this.time < q.fim; });
    this.supplies();
    let re = 0; const luta = this.drive[0] || this.drive[1];
    for (const e of this.ents.values()) if (e.dead) {
      this.ents.delete(e.id); this.ev.push(['d', e.id, e.t, e.x, e.y, e.z, e.team, e.morte || 0]); if (e.D.b) re = 1; if (this.drive[e.team] === e) this.drive[e.team] = null;
      if (luta && !e.drive && e.t !== 'alvo') { const p = (e.D.b ? 1 : e.D.army ? (this.missao ? .3 : .12) : 0) * (e.t === 'cria' ? .5 : 1); if (Math.random() < p) this.drop(Math.random() < .6 ? CAIXA.mun : CAIXA.vida, e.x, e.z); }
    }
    if (re) this.regrid();
    if (!this.livre) for (const t of [0, 1]) if (!this.own(t, e => e.t === 'central').length) this.over = { win: 1 - t };
  }
  // Cada jogador recebe só o que suas unidades enxergam: o servidor não vaza o mapa.
  snap(team, all) {
    const eyes = this.own(team, () => true), sees = (x, z, r = 0) => all || eyes.some(u => hyp(u.x - x, u.z - z) < u.D.vis * (u.drive ? 2.6 : 1) + r), vis = new Set(), R = v => Math.round(v * 100) / 100, e = [];
    for (const u of this.ents.values()) {
      const s = u.team === team || sees(u.x, u.z, u.r); if (s) { vis.add(u.id); if (u.D.b) this.seen[team].add(u.id); } else if (!(u.D.b && this.seen[team].has(u.id))) continue;
      const row = [u.id, TYPES.indexOf(u.t), u.team, R(u.x), R(u.y), R(u.z), R(u.yaw), R(u.aim), Math.ceil(u.hp), u.D.b ? R(u.built) : u.carry ? 1 + (u.cg || 0) : 0, u.moving || (u.drive && (u.drive.f || u.drive.s)) ? 1 : 0, R(u.pitch)];
      if (u.team === team) row.push(u.D.b ? [u.q, R(u.prog), u.built < 1 && this.emObra(u) ? 1 : 0, u.bomba || 0] : u.order.k, u.drive ? 1 : 0); if (u.D.esc) { while (row.length < 14) row.push(0); row.push(Math.ceil(u.esc)); }
      const pw = u.pf > this.time ? -Math.ceil(u.pf - this.time) : u.team === team && u.pc > this.time ? Math.ceil(u.pc - this.time) : 0; if (pw) { while (row.length < 15) row.push(0); row.push(pw); } e.push(row); // poder: negativo ligado, positivo recarregando (só o dono vê)
    }
    const [s, c] = this.supply(team), me = this.drive[team];
    return { t: R(this.time), ore: this.ore[team], gas: this.gas[team], up: this.up[team], s, c, e, n: this.nodes.map(n => n.ore), me: me ? me.id : 0, cd: me ? R(me.cd) : 0, raca: this.raca, w: me && me.D.armas ? [me.arma, me.mun[me.arma], R(me.rl), me.res[me.arma] === Infinity ? -1 : me.res[me.arma]] : 0, cx: this.cx.filter(c => sees(c.x, c.z)).map(c => [c.id, c.k, R(c.x), R(c.z)]),m: this.missao ? this.missao.estado(this) : undefined, over: this.over, st: this.over ? this.stats : undefined, ev: this.ev.filter(v => v[0] === 'n' || v[0] === 'N' || (v[0] === 'a' && v[2] === team) || vis.has(v[1]) || (v[0] === 'd' ? v[6] === team || sees(v[3], v[5]) : sees(v[6], v[8]))).map(v => v.map(x => typeof x === 'number' ? R(x) : x)) };
  }
}

// Adversário controlado pela máquina. Usa os mesmos comandos de um jogador.
class Bot {
  constructor(team, hard = 1) { this.team = team; this.hard = hard; this.t = 0; this.wave = [150, 85, 50][hard]; this.n = [4, 7, 10][hard]; }
  think(S, dt) {
    this.t -= dt; this.wave -= dt; if (this.t > 0) return; this.t = [2.6, 1, .5][this.hard];
    const T = this.team, DT = S.tab(T), own = t => S.own(T, e => e.t === t), [bx, bz] = S.M.BASE[T], w = own('coletor'), c = own('central')[0]; if (!c) return;
    for (const u of w) if (u.order.k === 'idle') S.cmd(T, { k: 'gather', ids: [u.id], n: (T + (u.id % 6) * 2) });
    if (w.length >= 6 && w.filter(u => u.order.k === 'gather' && S.nodes[u.order.n]?.g).length < 3) { const u = w.find(u => u.order.k === 'gather' && !S.nodes[u.order.n].g && !u.carry); if (u) S.cmd(T, { k: 'gather', ids: [u.id], n: S.M.GAS0 + T }); }
    if (own('hangar').length && S.ore[T] > 330 && !c.q.length) S.cmd(T, { k: 'train', id: c.id, t: Math.random() < .5 ? 'arma' : 'couraca' });
    if (w.length < [8, 11, 14][this.hard] && !c.q.length) S.cmd(T, { k: 'train', id: c.id, t: 'coletor' });
    const want = ['quartel', 'fabrica', 'hangar'].find(t => !own(t).length) || (S.ore[T] > 450 ? ['quartel', 'fabrica', 'hangar'][Math.random() * 3 | 0] : S.time > 120 && own('torre').length < 2 + this.hard ? 'torre' : this.hard && S.time > 280 && !own('silo').length && S.gas[T] > 120 ? 'silo' : null);
    const busy = w.some(u => u.order.k === 'build');
    if (want && !busy && S.pay(T, DT[want]) && S.tech(T, want) && w.length) for (let i = 0; i < 30; i++) {
      const a = Math.random() * 6.28, r = 13 + Math.random() * 14, x = bx + Math.cos(a) * r, z = bz + Math.sin(a) * r;
      if (S.canPlace(want, x, z)) { S.cmd(T, { k: 'build', t: want, ids: [w[0].id], x, z }); break; }
    }
    const save = want && !busy && S.time > 40 && S.tech(T, want) && w.length >= 7 ? DT[want].cost * .6 : 0;
    if (S.ore[T] > 60) { const feridos = S.own(T, e => !VIVOS.includes(e.t) && (!e.D.b || e.built >= 1) && e.hp < e.D.hp * .7 && hyp(e.x - bx, e.z - bz) < 45 && !S.emSocorro(e)), em = w.filter(u => u.order.k === 'trata').length; if (feridos.length && em < 1 + this.hard) S.chama(T, w.filter(u => !u.carry), feridos.slice(0, 1 + this.hard - em)); } // conserta o que voltou ferido
    const faltaMed = own('medico').length < Math.floor(own('soldado').length / 5);
    for (const t of ['hangar', 'fabrica', 'quartel']) for (const b of own(t)) { const m = t === 'quartel' && faltaMed && !b.q.includes('medico') ? 'medico' : t === 'quartel' && Math.random() < (S.raca[T] === 2 ? .55 : .35) ? 'cria' : t === 'quartel' && S.tech(T, 'atirador') && S.pay(T, DT.atirador) && Math.random() < .22 ? 'atirador' : t === 'quartel' && Math.random() < .25 ? 'incendiario' : t === 'quartel' && S.pay(T, DT.guardiao) && Math.random() < .25 ? 'guardiao' : t === 'fabrica' && S.pay(T, DT.granadeiro) && Math.random() < .3 ? 'granadeiro' : t === 'fabrica' && Math.random() < .45 ? 'moto' : b.D.makes[0]; if (b.q.length < 2 && S.ore[T] - save >= DT[m].cost) S.cmd(T, { k: 'train', id: b.id, t: m }); }
    for (const b of own('silo')) { // bomba: mira no maior aglomerado inimigo que esteja à vista e longe da própria tropa
      if (!b.bomba) { if (!b.q.length && S.pay(T, DT.bomba)) S.cmd(T, { k: 'train', id: b.id, t: 'bomba' }); continue; }
      let best = null, bv = 320; for (const e of S.own(1 - T, e => e.D.b || e.D.army)) { if (!S.ve(T, e.x, e.z)) continue; let v = 0; for (const o of S.ents.values()) if (hyp(o.x - e.x, o.z - e.z) < 13) v += (o.team === T ? -2 : 1) * o.D.cost; if (v > bv) { bv = v; best = e; } } if (best) S.cmd(T, { k: 'bomba', id: b.id, x: best.x, z: best.z });
    }
    const army = S.own(T, e => e.D.army && !e.drive), idle = army.filter(u => u.order.k === 'idle').map(u => u.id);
    { const luta = army.filter(u => { if (u.pc > S.time || Math.random() > [.12, .5, 1][this.hard]) return false; if (u.D.cura) return S.own(T, e => VIVOS.includes(e.t) && e.hp < e.D.hp * .75 && hyp(e.x - u.x, e.z - u.z) < 8).length > 1; const a = S.ents.get(u.order.k === 'attack' ? u.order.id : u.tg); return a && !a.dead && hyp(a.x - u.x, a.z - u.z) - a.r < (u.D.melee ? 12 : u.D.range + 3); }).map(u => u.id); if (luta.length) S.cmd(T, { k: 'poder', ids: luta }); }
    const inv = S.own(1 - T, e => hyp(e.x - bx, e.z - bz) < 32)[0], goal = S.own(1 - T, e => e.t === 'central')[0];
    if (inv && idle.length) S.cmd(T, { k: 'amove', ids: idle, x: inv.x, z: inv.z });
    else if (this.wave <= 0 && army.length >= this.n && goal) { S.cmd(T, { k: 'amove', ids: army.map(u => u.id), x: goal.x, z: goal.z }); this.wave = [120, 75, 45][this.hard]; this.n = Math.min(this.n + 3, 24); }
    else { const far = army.filter(u => u.order.k === 'idle' && hyp(u.x - bx, u.z - bz) > 40).map(u => u.id); if (far.length && goal) S.cmd(T, { k: 'amove', ids: far, x: goal.x, z: goal.z }); }
  }
}
// ───────── Missões: roteiro em passos, rodando sobre a mesma simulação ─────────
const BASE = MAPAS[0].BASE; // as missões acontecem no Vale do Rio
const longe = (u, m) => !u || hyp(u.x - m[0], u.z - m[1]) > 4.5;
const chega = (S, M) => !!M.h && hyp(M.h.x - M.p.m[0], M.h.z - M.p.m[1]) < (M.p.raio || 4.5);
const usou = (S, M) => !!M.h && M.h.pf > S.time; // ligou o poder
const gasoso = S => S.own(0, u => u.t === 'coletor' && u.order.k === 'gather' && S.nodes[u.order.n]?.g).length > 0;
// Personagens com nome. t e k dizem qual modelo aparece no retrato; as falas ficam nos passos das missões (fala: [quem, texto]).
// Ao mudar uma fala, gere a voz de novo: python ferramentas/vozes.py PASTA_DOS_MODELOS elenco
const ELENCO = {
  duarte: { nome: 'Duarte', papel: 'Comando da Colônia', t: 'soldado', k: 0, txt: 'Comanda a Colônia pelo rádio. Promete reforço em cinco minutos desde o primeiro dia.' },
  bento: { nome: 'Bento', papel: 'Guardião', t: 'guardiao', k: 0, txt: 'Carrega o escudo na frente de todo mundo. Era porteiro de prédio.' },
  lia: { nome: 'Lia', papel: 'Atiradora', t: 'atirador', k: 0, txt: 'Fala pouco e erra menos ainda. Conta os tiros que não precisou dar.' },
  dora: { nome: 'Dora', papel: 'Granadeira', t: 'granadeiro', k: 0, txt: 'Demolidora de pedreira. Acha que toda porta é opcional.' },
  jonas: { nome: 'Jonas', papel: 'Médico', t: 'medico', k: 0, txt: 'Remenda a tropa e reclama da tropa, nessa ordem.' },
  rafa: { nome: 'Rafa', papel: 'Motoqueiro', t: 'moto', k: 0, txt: 'Mensageiro da Colônia. Nunca chegou atrasado, nem inteiro.' },
  taina: { nome: 'Tainá', papel: 'Piloto de Caça', t: 'caca', k: 0, txt: 'Voa baixo para ler as placas. Conhece o Pântano pelo cheiro.' },
  brasa: { nome: 'Brasa-Velha', papel: 'Anciã do Basalto', t: 'bruto', k: 1, txt: 'A pedra mais antiga da Caldeira. Lembra do planeta antes da primeira nave.' },
  raiz: { nome: 'Mãe-Raiz', papel: 'Voz do Micélio', t: 'bruto', k: 2, txt: 'Não é uma só. Quando ela diz nós, está contando você.' },
  aurora: { nome: 'Aurora', papel: 'Juíza da Auréola', t: 'bruto', k: 3, txt: 'Veio julgar as três facções. Já escreveu a sentença.' },
  cisco: { nome: 'Cisco', papel: 'Lasca recém-solta', t: 'soldado', k: 1, txt: 'Tem um dia de idade e pernas novas. Quer ficar com tudo o que brilha.' },
  fagulha: { nome: 'Fagulha', papel: 'Rastro', t: 'moto', k: 1, txt: 'Rola antes de pensar. Aposta corrida com a erupção, e às vezes ganha.' },
  broto: { nome: 'Broto', papel: 'Esporo desgarrado', t: 'soldado', k: 2, txt: 'Faz parte de nós, mas gosta muito de ser eu.' },
  tora: { nome: 'Tora', papel: 'Tronco', t: 'guardiao', k: 2, txt: 'Anda devagar. Chega.' },
  lume: { nome: 'Lume', papel: 'Vigília recém-acesa', t: 'soldado', k: 3, txt: 'Tinha nove perguntas quando acendeu. Já respondeu quatro.' },
  vesper: { nome: 'Vésper', papel: 'Olhar da Auréola', t: 'atirador', k: 3, txt: 'Julgou doze mundos sem um recurso. Este é o décimo terceiro.' }
};
const MISSOES = [
  { nome: 'Pouso de emergência', aula: 1, hora: 'noite', resumo: 'Soldado. Aprenda a atirar, recarregar e aguentar o enxame.', t: 'soldado', ini: [-70, -8], passos: [
    { fala: ['duarte', 'Sua nave caiu, mas você não. Levante e vá até o sinalizador.'], txt: 'Ande com {andar} até o sinalizador. {correr} corre, {subir} pula, {lanterna} liga a lanterna.', m: [-56, 4], ok: (S, M) => !longe(M.h, M.p.m) },
    { txt: 'Acerte os três alvos. Botão direito mira com precisão.', on: (S, M) => M.cria('alvo', [[-44, 2], [-42, 9], [-46, -3]]), limpa: 1 },
    { txt: 'Troque de arma com 1 a 4 e recarregue com {recarregar}.', on: (S, M) => { M.h.trocas = M.h.recargas = 0; if (M.h.mun[0] > 30) M.h.mun[0] = 30; }, ok: (S, M) => M.h && M.h.trocas > 0 && M.h.recargas > 0 },
    { fala: ['duarte', 'Movimento no radar. São muitos, e estão com pressa.'], txt: 'Enxame chegando. A escopeta resolve de perto, e {poder} liga a Adrenalina.', on: (S, M) => M.cria('cria', M.roda(-22, 4, 5, 7)), limpa: 1 },
    { txt: 'Siga até o posto avançado. Caixa amarela repõe munição, verde recupera vida.', m: [-18, 2], ok: (S, M) => !longe(M.h, M.p.m) },
    { txt: 'Atiradores à frente. Tiro na cabeça dobra o dano. Na luneta da Agulha (3), {noturna} liga a visão noturna.', on: (S, M) => { M.ajuda('soldado', [[-22, 5], [-22, 0]]); M.cria('soldado', [[8, -8], [12, -3], [4, -14]]); }, limpa: 1 },
    { fala: ['jonas', 'Aqui é o Jonas, médico do posto. Segura a porta que eu seguro o resto.'], txt: 'Defenda o posto. Aperte {tropa} para mandar a tropa atacar onde você mira.', m: [-18, 2], on: (S, M) => M.ondas([['cria', 9], ['cria', 12], ['soldado', 4], ['cria', 14]], [[18, -20], [-4, -34], [2, 30]], 13), limpa: 1 },
    { fala: ['brasa', 'Bichinho de lata. Esta areia já foi minha montanha.'], txt: 'Um Bruto. Dê a volta e acerte o núcleo exposto nas costas.', on: (S, M) => { M.cria('bruto', [[10, -24]]); M.cria('cria', M.roda(6, -26, 4, 5)); }, limpa: 1 },
    { fala: ['duarte', 'Resgate a caminho. Belo primeiro dia, soldado.'], txt: 'Corra até o ponto de resgate.', m: [-34, -38], ok: (S, M) => !longe(M.h, M.p.m) } ] },
  { nome: 'Casco e torre', hora: 'tarde', resumo: 'Tanque. Flanqueie blindados e derrube as defesas.', t: 'tanque', ini: [-56, 44], passos: [
    { fala: ['dora', 'Dora no rádio. Esse tanque é meu, então devolve sem arranhão.'], txt: '{esq} e {dir} giram o casco, o mouse gira a torre. Vá até o sinalizador.', m: [-34, 24], ok: (S, M) => !longe(M.h, M.p.m) },
    { txt: 'Esmague o enxame. O tiro explode em área.', on: (S, M) => M.cria('cria', M.roda(-8, 14, 6, 12)), limpa: 1 },
    { fala: ['dora', 'Dois obeliscos. Quer uma dica? Atira neles.'], txt: 'Derrube os dois obeliscos.', on: (S, M) => { M.ajuda('tanque', [[-38, 30]]); M.ajuda('soldado', [[-40, 26], [-42, 28], [-40, 32]]); M.cria('torre', [[-4, -14], [10, -32]]); S.regrid(); }, limpa: 1 },
    { txt: 'Blindados inimigos. A traseira sofre o dobro do dano.', on: (S, M) => M.cria('tanque', [[22, -24], [30, -30], [26, -40]]), limpa: 1 },
    { fala: ['brasa', 'Vocês quebram uma pedra e acham que venceram a serra.'], txt: 'Destrua o Arco e encerre a produção deles.', on: (S, M) => { M.cria('quartel', [[44, -44]]); S.regrid(); M.cria('soldado', [[38, -38], [42, -36], [36, -42], [46, -36]]); }, limpa: 1 } ] },
  { nome: 'Linha de suprimento', aula: 1, foto: ['coletor', 0], hora: 'tarde', resumo: 'Comando. Monte a base e junte as duas formas de jogar.', t: null, base: 1, passos: [
    { fala: ['duarte', 'Hoje você comanda. Sem gás, os tanques não saem do papel.'], txt: 'Selecione um Coletor e clique com o direito na fumarola verde para colher gás.', m: [BASE[0][0] - 10.7, BASE[0][1] - 9], ok: S => S.own(0, u => u.t === 'coletor' && u.order.k === 'gather' && S.nodes[u.order.n]?.g).length > 0 },
    { txt: 'Com um Coletor selecionado, construa uma Torre na entrada da base.', m: [BASE[0][0] + 23, BASE[0][1] - 9], ok: S => S.own(0, e => e.t === 'torre').length > 0 },
    { txt: 'Clique no Quartel e treine três Soldados.', m: [BASE[0][0] + 17, BASE[0][1] + 3], on: (S, M) => { M.n0 = S.own(0, e => e.t === 'soldado').length; }, ok: (S, M) => S.own(0, e => e.t === 'soldado').length >= M.n0 + 3 },
    { fala: ['bento', 'Bento no portão. Ninguém entra sem se identificar.'], txt: 'Ataque chegando. Selecione uma unidade e aperte {entrar} para lutar de dentro dela.', m: [BASE[0][0] + 23, BASE[0][1] - 9], on: (S, M) => M.ondas([['cria', 8], ['cria', 10], ['soldado', 4]], [[BASE[0][0] + 45, BASE[0][1] - 47], [BASE[0][0] + 29, BASE[0][1] - 61]], 12, 18), limpa: 1 },
    { fala: ['duarte', 'Agora é a nossa vez. Derrube a Cratera.'], txt: 'Contra-ataque: destrua a Cratera inimiga.', m: BASE[1], on: (S, M) => { const [x, z] = BASE[1]; S.ore[0] += 500; S.gas[0] += 200; M.cria('central', [[x, z]]); M.cria('torre', [[x - 12, z + 8]]); M.cria('soldado', [[x - 8, z + 10], [x - 10, z + 4], [x - 4, z + 12]]); S.regrid(); }, limpa: 1 } ] },
  { nome: 'Esporos ao anoitecer', hora: 'noite', resumo: 'Atirador contra o Micélio. Acerte de longe antes que o enxame chegue.', t: 'atirador', ini: [-78, 6], raca: [0, 2], passos: [
    { fala: ['lia', 'Aqui é a Lia. Respira, mira, espera. Nessa ordem.'], txt: 'Vá até o sinalizador. Botão direito usa a luneta, {noturna} liga a visão noturna.', m: [-60, 0], ok: (S, M) => !longe(M.h, M.p.m) },
    { txt: 'Três Ferrões vigiam o vale. Derrube um por um: tiro na cabeça dobra o dano.', on: (S, M) => { M.cria('atirador', [[-22, -6], [-16, 8], [-20, -22]]); for (const e of M.alvos) e.caca = 0; }, limpa: 1 },
    { fala: ['raiz', 'Um tiro. Nós ouvimos com o chão inteiro.'], txt: 'O enxame ouviu você. Segure a posição com a tropa.', m: [-60, 0], on: (S, M) => { M.ajuda('soldado', [[-57, 4], [-57, -4], [-60, 5]]); M.ajuda('incendiario', [[-54, 1], [-54, -3]]); M.ajuda('medico', [[-62, -2]]); M.ondas([['cria', 10], ['cria', 14], ['incendiario', 4], ['cria', 16]], [[-20, -20], [-14, 14], [-24, -2]], 14); }, limpa: 1 },
    { fala: ['lia', 'Esse é grande. As costas dele também.'], txt: 'O Colosso chegou. Dê a volta e mire nas costas.', on: (S, M) => { M.cria('bruto', [[-20, 0]]); }, limpa: 1 } ] },
  { nome: 'Alvorada', foto: ['silo', 0], hora: 'tarde', resumo: 'Comando contra a Auréola. Use a bomba atômica para abrir caminho.', t: null, base: 1, raca: [0, 3], passos: [
    { fala: ['aurora', 'Eu sou Aurora. Vim ouvir a defesa de vocês. Seja breve.'], txt: 'Um ataque da Auréola vem aí. O escudo deles volta sozinho: concentre o fogo.', m: [BASE[0][0] + 23, BASE[0][1] - 9], on: (S, M) => { S.ore[0] += 300; M.ondas([['soldado', 4], ['cria', 6], ['tanque', 1]], [[BASE[0][0] + 45, BASE[0][1] - 47], [BASE[0][0] + 29, BASE[0][1] - 61]], 15, 30); }, limpa: 1 },
    { txt: 'O silo tem uma bomba pronta. Leve um Caça até a fortaleza para enxergar o alvo.', m: [10, 8], on: (S, M) => { const [x, z] = BASE[0]; S.add('silo', 0, x - 2, z - 26, 1).bomba = 1; S.add('caca', 0, x + 10, z - 16); M.f = [[6, 4], [12, 4], [9, 10], [4, 11], [14, 12]].map(([a, b]) => S.add('torre', 1, a, b, 1)); M.f.push(S.add('tanque', 1, 10, 0), S.add('soldado', 1, 0, 7), S.add('soldado', 1, 3, 1)); S.regrid(); }, ok: S => S.ve(0, 9, 7) },
    { fala: ['duarte', 'É a única bomba que temos. Não erre, por favor.'], txt: 'Selecione o Silo, clique em Lançar e escolha a fortaleza. Afaste a tropa!', m: [9, 7], on: (S, M) => { M.alvos = M.f; }, limpa: 1 },
    { fala: ['aurora', 'Você apagou uma estrela para abrir uma porta. Está anotado.'], txt: 'Caminho aberto. Destrua o Trono da Auréola.', m: BASE[1], on: (S, M) => { const [x, z] = BASE[1]; S.ore[0] += 700; S.gas[0] += 300; M.ajuda('tanque', [[-70, 74], [-66, 78]]); M.ajuda('atirador', [[-72, 80], [-74, 76]]); M.cria('central', [[x, z]]); M.cria('torre', [[x - 12, z + 8]]); M.cria('soldado', [[x - 8, z + 10], [x - 10, z + 4], [x - 4, z + 12]]); S.regrid(); }, limpa: 1 } ] },
  { nome: 'Comboio no gelo', mapa: 2, hora: 'tarde', resumo: 'Leve o comboio do Jonas pela Geleira. O escudo segura o que vem de frente.', t: 'guardiao', quem: 'bento', ini: [-92, 40], passos: [
    { fala: ['bento', 'Bento na escolta. Jonas, fica atrás de mim.'], txt: 'Vá até o comboio. O escudo corta mais da metade do dano que vem de frente.', m: [-78, 20], ok: chega },
    { fala: ['jonas', 'Tem remédio para o inverno todo aqui. Devagar nas curvas.'], txt: 'Escolte o comboio. Ele só anda com você por perto e a estrada limpa.', recuo: 'O comboio caiu. De volta ao último ponto seguro.', perde: (S, M) => M.esc.e.dead,
      on: (S, M) => { const tropa = [...M.ajuda('soldado', [[-80, 24], [-76, 26], [-84, 22]]), ...M.ajuda('incendiario', [[-78, 16]])]; M.comboio('coletor', 'jonas', [-82, 18], [[-66, 4], [-40, -20], [-14, -8], [14, 8], [44, 16]], { 1: [['cria', 7]], 2: [['soldado', 3]], 3: [['cria', 8], ['incendiario', 1]], 4: [['guardiao', 1], ['soldado', 3]] }, tropa); }, ok: (S, M) => M.chegou() },
    { fala: ['jonas', 'O motor congelou. Me dá um minuto, e uma parede.'], txt: 'Segure a posição enquanto o comboio esquenta o motor.', m: [44, 16], on: (S, M) => { M.ajuda('incendiario', [[40, 20], [40, 12]]); M.ondas([['cria', 10], ['soldado', 5], ['moto', 4], ['cria', 14]], [[84, -6], [62, 58], [20, 52]], 14, 6); }, limpa: 1 },
    { fala: ['brasa', 'O gelo é só água com medo. Eu não tenho medo.'], txt: 'Um Bruto fecha a saída. Aguente de frente e deixe a tropa dar a volta.', on: (S, M) => { M.ajuda('granadeiro', [[38, 18], [38, 12]]); M.cria('bruto', [[82, 0]]); M.cria('soldado', [[84, 6], [84, -6]]); }, limpa: 1 } ] },
  { nome: 'Asas sobre o Pântano', mapa: 3, hora: 'tarde', resumo: 'Pilote o Caça da Tainá. Limpe o céu e salve quem ficou no chão.', t: 'caca', quem: 'taina', ini: [-84, 74], raca: [0, 2], passos: [
    { fala: ['taina', 'Tainá no ar. O cheiro está ótimo hoje. Mentira.'], txt: '{frente} avança para onde você olha. {subir} sobe, {descer} desce. Voe até o sinalizador.', m: [-44, 28], raio: 9, ok: chega },
    { fala: ['raiz', 'O vento é nosso. Você só está de passagem.'], txt: 'Derrube as três Revoadas. A cauda delas sofre o dobro do dano.', on: (S, M) => M.cria('caca', [[2, 4], [8, 14], [12, -8]]), limpa: 1 },
    { fala: ['taina', 'Espinhos no chão. Eles alcançam a gente, mas não juntos.'], txt: 'Destrua os quatro Espinhos. Ataque um de cada vez, por fora.', on: (S, M) => M.cria('torre', [[34, 22], [58, 4], [20, -30], [62, -40]]), limpa: 1 },
    { fala: ['bento', 'Aqui é o Bento! Estamos cercados, e a lama está ganhando.'], txt: 'Cubra a tropa do Bento até o ataque acabar.', recuo: 'A tropa do Bento caiu. Tente de novo.', m: [30, -2], raio: 9, perde: (S, M) => M.salva.every(e => e.dead),
      on: (S, M) => { M.salva = [M.heroi('guardiao', 'bento', [30, -2]), ...M.ajuda('soldado', [[27, 1], [33, 1], [30, 3]]), ...M.ajuda('medico', [[30, 0]])]; M.ondas([['cria', 10], ['soldado', 5], ['cria', 12], ['incendiario', 4]], [[70, -30], [10, -52], [80, 10]], 13, 8); }, limpa: 1 },
    { fala: ['taina', 'Tem um Ventre inchando no ninho. Se aquilo abrir, acabou o Pântano.'], txt: 'Destrua o Ventre antes que ele se abra.', recuo: 'O Ventre se abriu. Tente de novo, direto ao alvo.', tempo: 100, on: (S, M) => { M.cria('silo', [[76, -72]]); M.cria('torre', [[66, -62]]); M.cria('caca', [[84, -80], [70, -84]]); }, limpa: 1 } ] },
  { nome: 'Corrida na Caldeira', mapa: 1, hora: 'tarde', resumo: 'Moto, turbo e um vulcão acordando. Atravesse antes da erupção.', t: 'moto', quem: 'rafa', ini: [-94, 58], passos: [
    { fala: ['rafa', 'Rafa na pista! Entrega para o outro lado do vulcão. Moleza.'], txt: '{frente} acelera, {correr} dá turbo, o mouse guia. Vá até o primeiro sinalizador.', m: [-104, 10], raio: 7, ok: chega },
    { fala: ['duarte', 'Rafa, o radar está coalhado de Rastros. Não pare.'], txt: 'Passe pelos sinalizadores antes que o tempo acabe.', recuo: 'O tempo acabou. Volte ao último ponto.', tempo: 24, m: [-92, -50], raio: 7, on: (S, M) => { M.cria('moto', [[-60, -50], [-64, -56]]); }, ok: chega },
    { fala: ['rafa', 'Tem alguém no meu retrovisor. Tem um monte de alguém!'], txt: 'Derrube os Rastros que seguem você.', on: (S, M) => { M.cria('moto', [[-52, -34], [-48, -40], [-56, -28]]); }, limpa: 1 },
    { fala: ['duarte', 'O vulcão acordou! Cruze a ponte agora, ou não cruza mais!'], txt: 'Erupção chegando. Atravesse a ponte do meio antes que a lava suba.', recuo: 'A lava cobriu a ponte. Tente outra vez.', m: [34, -34], raio: 7, cheia: 138, tempo: 36, ok: chega },
    { fala: ['rafa', 'Cruzei! Perdi um retrovisor e toda a dignidade.'], txt: 'Última reta. Fure o bloqueio e entregue a carga.', cheia: 1, recuo: 'O tempo acabou. Volte ao último ponto.', tempo: 60, m: [96, -30], raio: 7, on: (S, M) => { M.cria('soldado', [[64, -40], [68, -28], [74, -36]]); M.cria('incendiario', [[80, -26]]); }, ok: chega } ] },
  { nome: 'Toda porta é opcional', mapa: 0, hora: 'noite', resumo: 'Granadeira contra as torres da Auréola. Atire de longe, por cima do problema.', t: 'granadeiro', quem: 'dora', ini: [-78, 34], raca: [0, 3], passos: [
    { fala: ['dora', 'Dora chegando com quatro no tambor e doze no bolso.'], txt: 'Vá até o sinalizador. A granada explode em área e dobra contra prédios.', m: [-56, 14], ok: chega },
    { fala: ['aurora', 'Os Faróis enxergam no escuro. Você, não.'], txt: 'Derrube os dois Faróis. Fique longe: seu alcance é maior que o deles.', on: (S, M) => { M.ajuda('guardiao', [[-52, 10], [-54, 18]]); M.cria('torre', [[-20, -4], [-26, 22]]); }, limpa: 1 },
    { fala: ['bento', 'Deixa que eu fico na frente. É literalmente o meu trabalho.'], txt: 'Contra-ataque das Centelhas. Atire no meio do bolo.', m: [-46, 12], on: (S, M) => { M.heroi('guardiao', 'bento', [-42, 10]); M.ajuda('medico', [[-50, 14]]); M.ajuda('incendiario', [[-41, 14], [-42, 6]]); M.ajuda('soldado', [[-45, 15], [-45, 8]]); M.ondas([['cria', 9], ['soldado', 3], ['cria', 12], ['guardiao', 2]], [[2, -12], [-6, 30], [-22, -34]], 13, 7); }, limpa: 1 },
    { fala: ['dora', 'Achei a porta da frente. Achava, né.'], txt: 'Destrua o Claustro e o Pilar que o protege.', on: (S, M) => { M.ajuda('soldado', [[-44, 6], [-44, 16], [-46, 2]]); M.cria('quartel', [[34, -30]]); M.cria('tanque', [[24, -22]]); M.cria('torre', [[28, -40]]); M.cria('soldado', [[30, -22], [38, -22], [26, -28]]); }, limpa: 1 } ] },
  { nome: 'A montanha se levanta', mapa: 1, hora: 'noite', resumo: 'Do outro lado: você é Brasa-Velha, e a Colônia cavou no lugar errado.', t: 'bruto', quem: 'brasa', firme: .6, ini: [-84, 70], raca: [1, 0], passos: [
    { fala: ['brasa', 'Barulho. Metal. Alguém acordou a montanha.'], txt: 'Você é o Bruto. Caminhe até a escavação. {correr} corre.', m: [-66, 24], ok: chega },
    { fala: ['duarte', 'Contato! É só uma pedra. A pedra está andando!'], txt: 'Esmague os Galgos e a patrulha.', on: (S, M) => { M.cria('cria', M.roda(-34, -4, 5, 8)); M.cria('soldado', [[-30, 0], [-28, -8], [-32, -12]]); }, limpa: 1 },
    { fala: ['brasa', 'Eles plantam torres. Eu arranco raiz de ferro.'], txt: 'Derrube as duas Torres. As Lascas vão com você.', on: (S, M) => { M.ajuda('soldado', [[-62, 20], [-66, 16], [-60, 26], [-70, 22]]); M.ajuda('medico', [[-70, 28]]); M.cria('torre', [[-46, -30], [-30, -52]]); M.cria('soldado', [[-40, -40], [-36, -36]]); }, limpa: 1 },
    { fala: ['duarte', 'Tanques para a frente! Alguém me diz que aquilo tem ponto fraco!'], txt: 'Os Tanques protegem a broca. Bata na traseira deles.', on: (S, M) => { M.cria('tanque', [[-24, -62], [-34, -72]]); M.cria('incendiario', [[-28, -56], [-38, -64]]); }, limpa: 1 },
    { fala: ['brasa', 'Aqui dorme a minha gente. Tirem a broca do berço.'], txt: 'Destrua o Quartel que cobre o ninho.', m: [-70, -84], on: (S, M) => { M.cria('quartel', [[-70, -84]]); M.cria('guardiao', [[-62, -78], [-66, -74]]); M.cria('soldado', [[-60, -84], [-72, -72], [-78, -74]]); }, limpa: 1 } ] },
  { nome: 'Nós, o Pântano', aula: 1, foto: ['bruto', 2], mapa: 3, hora: 'noite', resumo: 'Comande o Micélio. Tropa barata, muita tropa, e paciência nenhuma.', t: null, base: 1, raca: [2, 0], passos: [
    { fala: ['raiz', 'Acorda. Você é nós agora. Comece pela fome.'], txt: 'Selecione um Colhedor e clique com o direito na fumarola verde.', m: B => [B[0] - 10.7, B[1] - 9], ok: S => S.own(0, u => u.t === 'coletor' && u.order.k === 'gather' && S.nodes[u.order.n]?.g).length > 0 },
    { fala: ['raiz', 'Um Larvim é um lanche. Doze são um argumento.'], txt: 'No Casulo, treine Larvins até ter doze. Cada treino traz três.', m: B => [B[0] + 17, B[1] + 3], on: S => { S.ore[0] += 250; }, ok: S => S.own(0, e => e.t === 'cria').length >= 12 },
    { fala: ['bento', 'Colônia chegando. Quem deixou esse jardim crescer?'], txt: 'A Colônia vem limpar o Pântano. Cerque a tropa deles.', m: B => [B[0] + 23, B[1] - 9], on: (S, M) => { const [x, z] = M.B; S.ore[0] += 200; M.ondas([['soldado', 5], ['guardiao', 3], ['moto', 5]], [[x + 48, z - 40], [x + 26, z - 58]], 18, 15); }, limpa: 1 },
    { fala: ['raiz', 'Eles têm uma casa. Casas também apodrecem.'], txt: 'Destrua o posto avançado da Colônia, do outro lado da ponte.', on: (S, M) => { S.ore[0] += 500; S.gas[0] += 200; M.ajuda('tanque', [[-60, 70], [-64, 76]]); M.cria('quartel', [[34, -40]]); M.cria('torre', [[24, -30], [42, -28]]); M.cria('soldado', [[28, -36], [30, -30], [38, -32]]); M.cria('guardiao', [[26, -40]]); }, limpa: 1 } ] },
  { nome: 'Última fronteira', foto: ['bruto', 3], mapa: 2, hora: 'noite', resumo: 'Comando. Todo o elenco contra a Juíza da Auréola.', t: null, base: 1, raca: [0, 3], passos: [
    { fala: ['duarte', 'Todo mundo aqui. Até eu. Se der errado, foi um prazer.'], txt: 'O elenco chegou. Segure a base contra três ataques.', m: B => [B[0] + 23, B[1] - 9], on: (S, M) => { const [x, z] = M.B; S.ore[0] += 400; S.gas[0] += 150; S.add('fabrica', 0, x - 2, z + 22, 1); S.regrid(); M.heroi('guardiao', 'bento', [x + 24, z - 14]); M.heroi('atirador', 'lia', [x + 18, z - 12]); M.heroi('granadeiro', 'dora', [x + 20, z - 8]); M.heroi('medico', 'jonas', [x + 16, z - 8]); M.heroi('caca', 'taina', [x + 10, z - 14]); M.heroi('moto', 'rafa', [x + 22, z - 18]);
      M.ondas([['cria', 12], ['soldado', 6], ['tanque', 2]], [[x + 60, z - 40], [x + 30, z - 70]], 22, 25); }, limpa: 1 },
    { fala: ['aurora', 'Três povos, um planeta, nenhum acordo. A sentença é a luz.'], txt: 'Avance e destrua os Faróis e a Égide no meio da Geleira.', on: (S, M) => { S.ore[0] += 500; S.gas[0] += 200; M.cria('torre', [[4, 4], [-6, -16]]); M.cria('guardiao', [[0, -4], [6, -4]]); M.cria('granadeiro', [[8, 0]]); }, limpa: 1 },
    { fala: ['brasa', 'Gente de lata. A luz também queima a pedra. Desta vez, vamos juntos.'], txt: 'O Basalto mandou ajuda. Derrube o Trono e a Juíza.', m: (B, C) => C, on: (S, M) => { const [x, z] = M.C; S.ore[0] += 700; S.gas[0] += 300; M.ajuda('bruto', [[-60, 40], [-56, 46]]); M.cria('central', [[x, z]]); M.cria('torre', [[x - 14, z + 8], [x - 6, z + 16]]); M.cria('soldado', [[x - 10, z + 12], [x - 12, z + 4], [x - 4, z + 14]]); const j = M.cria('bruto', [[x - 16, z + 14]])[0]; j.caca = 0; j.quem = 'aurora'; j.firme = .6; }, limpa: 1 } ] },
  // ── Campanha do Basalto ──
  { nome: 'Uma lasca se solta', aula: 1, mapa: 1, hora: 'tarde', resumo: 'Aprenda o Basalto: andar, atirar, tomar banho de lava e cruzar o rio de fogo a pé.', t: 'soldado', quem: 'cisco', firme: .7, ini: [-78, 84], raca: [1, 0], passos: [
    { fala: ['brasa', 'Pequeno. Acorda. Mil anos de sono já chega.'], txt: 'Ande com {andar} até o sinalizador. {correr} corre, {subir} pula e o mouse olha em volta.', m: [-54, 88], ok: chega },
    { fala: ['cisco', 'Eu tenho pernas! Desde quando eu tenho pernas?'], txt: 'A Colônia deixou três alvos de treino. Clique para atirar; o botão direito mira.', on: (S, M) => M.cria('alvo', [[-44, 86], [-42, 94], [-48, 98]]), limpa: 1 },
    { fala: ['brasa', 'A lava não queima os nossos. Ela lembra quem você é.'], txt: 'Você está ferido. Entre na poça de lava: o Basalto anda nela e se cura.', m: [-34, 60], solto: 1, on: (S, M) => { M.h.hp = M.h.D.hp * .4; }, ok: (S, M) => chega(S, M) && M.h.hp > M.h.D.hp * .7 },
    { fala: ['cisco', 'Estou aceso por dentro. Isso é normal?'], txt: 'Aperte {poder} para ligar o Sangue de lava: você corre mais e atira mais rápido por alguns segundos.', ok: usou },
    { fala: ['duarte', 'Patrulha, relatório. Como assim, a areia está pegando fogo?'], txt: 'Os Galgos acharam você. Troque de arma com 1 a 4 e recarregue com {recarregar}.', on: (S, M) => M.cria('cria', M.roda(-6, 82, 5, 8)), limpa: 1 },
    { fala: ['brasa', 'As pontes são deles. O rio de fogo é nosso.'], txt: 'Atravesse o rio de lava a pé. A Colônia só passa pelas pontes.', m: [40, 2], raio: 6, ok: chega },
    { fala: ['cisco', 'Chegaram mais pedras! Oi, pedras!'], txt: 'As Lascas seguem você. Aperte {tropa} para mandar a tropa atacar onde você mira, e limpe o posto da Colônia.', on: (S, M) => { M.ajuda('soldado', [[34, 6], [38, 8], [32, 0], [36, -4]]); M.ajuda('medico', [[34, 2]]); M.cria('torre', [[70, -22]]); M.cria('soldado', [[62, -14], [66, -20], [72, -14]]); M.cria('incendiario', [[64, -26]]); }, limpa: 1 } ] },
  { nome: 'A montanha faz conta', aula: 1, foto: ['tanque', 1], mapa: 1, hora: 'noite', resumo: 'Aprenda a comandar o Basalto: gás, defesa, tropa e um ataque por dentro da lava.', t: null, base: 1, raca: [1, 0], passos: [
    { fala: ['brasa', 'Comandar é decidir qual pedra cai primeiro.'], txt: 'Arraste para selecionar os Cavadores e clique com o direito na fumarola verde para colher gás.', m: B => [B[0] - 10.7, B[1] - 9], ok: gasoso },
    { fala: ['cisco', 'Eu contei a gente. Deu muitos. Muitos é um número?'], txt: 'Com um Cavador selecionado, construa um Obelisco na entrada da base.', m: B => [B[0] + 23, B[1] - 9], on: S => { S.ore[0] += 200; }, ok: S => S.own(0, e => e.t === 'torre').length > 0 },
    { txt: 'Clique no Arco e treine três Lascas. O Arco é o prédio que faz a tropa a pé.', m: B => [B[0] + 17, B[1] + 3], on: (S, M) => { S.ore[0] += 200; M.n0 = S.own(0, e => e.t === 'soldado').length; }, ok: (S, M) => S.own(0, e => e.t === 'soldado').length >= M.n0 + 3 },
    { fala: ['brasa', 'O fogo guardado não esquenta ninguém. Solte.'], txt: 'Selecione as Lascas e aperte {poder} para ligar o poder de todas de uma vez.', ok: S => S.own(0, e => e.D.army && e.pf > S.time).length > 0 },
    { fala: ['duarte', 'Achamos a cratera deles. Entrem, saiam, e ninguém pisa no laranja.'], txt: 'A Colônia ataca. Quem está ferido se cura parado dentro da lava.', m: B => [B[0] + 23, B[1] - 9], on: (S, M) => { const [x, z] = M.B; M.ondas([['cria', 7], ['soldado', 5], ['moto', 4]], [[x + 40, z - 46], [x + 48, z - 30]], 16, 14); }, limpa: 1 },
    { fala: ['brasa', 'Eles vigiam as pontes. Que vigiem.'], txt: 'Mande a tropa direto pelo rio de lava e destrua o Quartel do outro lado.', on: (S, M) => { S.ore[0] += 600; S.gas[0] += 200; M.ajuda('tanque', [[-58, 66], [-54, 72]]); M.ajuda('soldado', [[-60, 74], [-56, 78], [-62, 70]]); M.cria('quartel', [[42, -34]]); M.cria('torre', [[8, -8], [50, -24]]); M.cria('soldado', [[36, -26], [44, -24], [34, -34]]); }, limpa: 1 } ] },
  { nome: 'Fogo no jardim', mapa: 3, hora: 'noite', resumo: 'Fornalha contra o Micélio. Queime o caminho antes que ele cresça de volta.', t: 'incendiario', quem: 'cisco', firme: .55, ini: [-78, 74], raca: [1, 2], passos: [
    { fala: ['cisco', 'Troquei de forma! Agora eu cuspo fogo. Desculpa, planta.'], txt: 'Vá até o sinalizador. O jato alcança pouco: chegue perto e segure o clique.', m: [-60, 62], ok: chega },
    { fala: ['raiz', 'Pedra quente. Nós já comemos pedra quente.'], txt: 'Queime o enxame. {poder} liga a Boca de fornalha, que alcança mais longe.', on: (S, M) => { M.ajuda('soldado', [[-64, 66], [-58, 68]]); M.cria('cria', M.roda(-26, 62, 6, 12)); }, limpa: 1 },
    { fala: ['cisco', 'Eles nadam? Ninguém me avisou que planta nadava!'], txt: 'O Micélio atravessa os lagos. Segure a margem com a tropa.', m: [-58, 58], on: (S, M) => { M.ajuda('guardiao', [[-52, 60], [-54, 54]]); M.ajuda('medico', [[-62, 62]]); M.ondas([['cria', 10], ['soldado', 5], ['cria', 14]], [[-32, 40], [-18, 70], [-50, 24]], 14, 8); }, limpa: 1 },
    { fala: ['brasa', 'Fundo de lago não é berço de montanha. Tire a gente daí.'], txt: 'Destrua o Casulo e os dois Espinhos que cresceram em cima do ninho.', on: (S, M) => { M.ajuda('tanque', [[-60, 52]]); M.ajuda('soldado', [[-62, 58], [-56, 64]]); M.cria('quartel', [[-14, 62]]); M.cria('torre', [[-24, 54], [-16, 74]]); M.cria('soldado', [[-22, 64], [-20, 58]]); }, limpa: 1 } ] },
  { nome: 'Roda de fogo', mapa: 1, hora: 'tarde', resumo: 'Rastro na erupção. A lava sobe, a Colônia foge, e você acelera para dentro.', t: 'moto', quem: 'fagulha', firme: .6, ini: [-94, 58], raca: [1, 0], passos: [
    { fala: ['fagulha', 'Fagulha na pista! A pista sou eu!'], txt: '{frente} acelera, o mouse guia e {poder} liga o Pedra que rola. Vá até o sinalizador.', m: [-60, 92], raio: 7, ok: chega },
    { fala: ['fagulha', 'Tem um atalho. Ele é laranja e borbulha.'], txt: 'Corte caminho pela poça de lava antes que o tempo acabe. Ela não queima você.', recuo: 'O tempo acabou. Vá em linha reta, por dentro da lava.', tempo: 22, m: [-34, 60], solto: 1, raio: 6, ok: chega },
    { fala: ['rafa', 'Ei! Essa é a minha pista! Quem deixou uma roda andar sozinha?'], txt: 'Derrube as Motos da Colônia.', on: (S, M) => M.cria('moto', [[-20, 30], [-14, 36], [-26, 24]]), limpa: 1 },
    { fala: ['duarte', 'Erupção! Todo mundo para longe do rio! Agora!'], txt: 'A lava está subindo. Atravesse por dentro dela enquanto a Colônia espera na margem.', recuo: 'O tempo acabou. Tente outra vez, sem medo da lava.', m: [34, -34], raio: 8, cheia: 150, tempo: 34, ok: chega },
    { fala: ['fagulha', 'Cheguei antes do rio! E eu vim por dentro dele!'], txt: 'Destrua o depósito da Colônia antes que a lava baixe.', cheia: 1, on: (S, M) => { M.ajuda('soldado', [[40, -30], [36, -40], [44, -36]]); M.ajuda('tanque', [[38, -36]]); M.cria('fabrica', [[66, -52]]); M.cria('soldado', [[58, -46], [62, -42]]); M.cria('torre', [[72, -42]]); }, limpa: 1 } ] },
  { nome: 'O berço da lava', foto: ['bruto', 1], mapa: 1, hora: 'noite', resumo: 'Comando contra a Auréola. A luz quer apagar o vulcão. O vulcão discorda.', t: null, base: 1, raca: [1, 3], passos: [
    { fala: ['aurora', 'O fogo de vocês consta como risco ao planeta. Será apagado.'], txt: 'A Auréola vem apagar a Cratera. Segure os três ataques: o escudo deles volta se você parar de bater.', m: B => [B[0] + 23, B[1] - 9], on: (S, M) => { const [x, z] = M.B; S.ore[0] += 500; S.gas[0] += 150; S.add('fabrica', 0, x - 2, z + 22, 1); S.regrid(); M.heroi('bruto', 'brasa', [x + 24, z - 16]); M.heroi('soldado', 'cisco', [x + 20, z - 12]); M.heroi('moto', 'fagulha', [x + 26, z - 8]); M.ondas([['cria', 8], ['soldado', 5], ['guardiao', 3]], [[x + 42, z - 46], [x + 50, z - 28]], 20, 25); }, limpa: 1 },
    { fala: ['cisco', 'Tem uma luz do outro lado do rio. Posso apagar? Posso?'], txt: 'Cruze o rio de lava e derrube os dois Faróis e o Claustro.', on: (S, M) => { S.ore[0] += 500; S.gas[0] += 200; M.ajuda('granadeiro', [[-64, 70], [-60, 66]]); M.cria('torre', [[34, -22], [22, -44]]); M.cria('quartel', [[42, -42]]); M.cria('soldado', [[34, -34], [40, -32], [30, -40]]); }, limpa: 1 },
    { fala: ['brasa', 'Vocês trouxeram um trono para um vulcão. O vulcão já tem dono.'], txt: 'Destrua o Trono da Auréola.', m: (B, C) => C, on: (S, M) => { const [x, z] = M.C; S.ore[0] += 700; S.gas[0] += 300; M.ajuda('bruto', [[-60, 74], [-64, 66]]); M.ajuda('tanque', [[-56, 66]]); M.cria('central', [[x, z]]); M.cria('torre', [[x - 14, z + 8]]); M.cria('soldado', [[x - 10, z + 12], [x - 12, z + 4], [x - 4, z + 14]]); M.cria('tanque', [[x - 16, z + 14]]); }, limpa: 1 } ] },
  // ── Campanha do Micélio ──
  { nome: 'Um esporo ao vento', aula: 1, mapa: 3, hora: 'tarde', resumo: 'Aprenda o Micélio: andar, atirar, nadar nos lagos e crescer de volta.', t: 'soldado', quem: 'broto', firme: .65, ini: [-78, 82], raca: [2, 0], passos: [
    { fala: ['raiz', 'Você caiu longe, Broto. Caminhe. Nós esperamos em todo lugar.'], txt: 'Ande com {andar} até o sinalizador. {correr} corre, {subir} pula e o mouse olha em volta.', m: [-68, 62], ok: chega },
    { fala: ['broto', 'Eu sou nós? Mas eu gosto tanto de ser eu.'], txt: 'Acerte os três alvos da Colônia. Clique para atirar; o botão direito mira.', on: (S, M) => M.cria('alvo', [[-62, 52], [-68, 48], [-56, 58]]), limpa: 1 },
    { fala: ['raiz', 'Água é o nosso sangue emprestado. Entre.'], txt: 'Você está ferido. Entre no lago: o Micélio nada nele e se cura. Os outros precisam dar a volta.', m: [-44, 48], solto: 1, on: (S, M) => { M.h.hp = M.h.D.hp * .4; }, ok: (S, M) => chega(S, M) && M.h.hp > M.h.D.hp * .7 },
    { fala: ['broto', 'Minha cabeça está fazendo cócegas. Vou espirrar!'], txt: 'Aperte {poder} para ligar a Febre de esporos: você corre, atira mais rápido e recupera vida.', ok: usou },
    { fala: ['bento', 'Tem um cogumelo olhando para mim. Duarte, isso é permitido?'], txt: 'A patrulha da Colônia viu você. Troque de arma com 1 a 4 e recarregue com {recarregar}.', on: (S, M) => { M.cria('soldado', [[-14, 40], [-10, 34], [-16, 30]]); }, limpa: 1 },
    { fala: ['raiz', 'Ninguém é um só. Olhe para trás.'], txt: 'O enxame segue você. Aperte {tropa} para mandar a tropa atacar onde você mira, e derrube a Torre.', on: (S, M) => { M.ajuda('cria', M.roda(-40, 36, 4, 9)); M.ajuda('soldado', [[-44, 34], [-38, 30]]); M.cria('torre', [[-8, 22]]); M.cria('soldado', [[-12, 28], [-4, 28]]); }, limpa: 1 } ] },
  { nome: 'Três silêncios', mapa: 2, hora: 'noite', resumo: 'Ferrão contra a Auréola. Apague as luzes da Geleira uma por uma.', t: 'atirador', quem: 'broto', firme: .55, ini: [-86, 44], raca: [2, 3], passos: [
    { fala: ['broto', 'Raiz, está frio. Fungo não tem casaco.'], txt: 'Vá até o sinalizador. O botão direito usa a luneta e {noturna} liga a visão noturna.', m: [-72, 14], ok: chega },
    { fala: ['aurora', 'Vigílias em posição. Nada cresce sem autorização.'], txt: 'Derrube as três Vigílias. {poder} liga o Ferrão venenoso: o próximo tiro vale mais que o dobro.', on: (S, M) => { M.cria('soldado', [[-34, -8], [-28, 6], [-36, -26]]); for (const e of M.alvos) e.caca = 0; }, limpa: 1 },
    { fala: ['broto', 'Elas brilham quando ficam bravas. Todas elas ficaram bravas.'], txt: 'Segure a posição com a tropa. O lago gelado é passagem para você.', m: [-62, 2], on: (S, M) => { M.ajuda('guardiao', [[-56, 0], [-56, 8]]); M.ajuda('cria', M.roda(-60, -4, 3, 6)); M.ajuda('medico', [[-66, 4]]); M.ondas([['cria', 8], ['soldado', 4], ['cria', 10]], [[-22, -20], [-14, 14], [-34, -44]], 14, 8); }, limpa: 1 },
    { fala: ['raiz', 'A última luz é a maior. Também é a mais sozinha.'], txt: 'Destrua o Farol e o Pilar. Atire de longe e deixe o enxame chegar perto.', on: (S, M) => { M.ajuda('tanque', [[-58, -6]]); M.ajuda('cria', M.roda(-56, 4, 3, 6)); M.cria('torre', [[-8, -14]]); M.cria('tanque', [[-14, -22]]); }, limpa: 1 } ] },
  { nome: 'A cheia é nossa', mapa: 3, hora: 'tarde', resumo: 'Tronco na enchente. A água que afoga a Colônia é a sua estrada.', t: 'guardiao', quem: 'tora', firme: .5, ini: [-50, 72], raca: [2, 0], passos: [
    { fala: ['tora', 'Tora anda devagar. Tora chega.'], txt: 'Vá até a margem do rio. A casca corta mais da metade do dano que vem de frente.', m: [-26, 10], raio: 6, ok: chega },
    { fala: ['duarte', 'Segurem a ponte. Nada verde passa daqui.'], txt: 'Segure a margem contra a tropa da ponte. {poder} liga a Casca grossa.', on: (S, M) => { M.ajuda('soldado', [[-32, 12], [-30, 18], [-36, 8]]); M.ajuda('medico', [[-36, 14]]); M.ondas([['soldado', 4], ['incendiario', 3], ['soldado', 5]], [[14, -14], [22, -4]], 14, 6); }, limpa: 1 },
    { fala: ['raiz', 'A chuva da serra desceu. Entre no rio, Tora. Entre fundo.'], txt: 'A enchente chegou. Entre no meio do rio: o Micélio não se afoga.', recuo: 'A água baixou. Tente outra vez e vá direto ao rio.', cheia: 152, tempo: 34, m: [-30, -32], solto: 1, raio: 7, ok: (S, M) => chega(S, M) && S.time % RIO_CICLO > 173 },
    { fala: ['bento', 'Eles estão saindo da água. Por que eles estão saindo da água?'], txt: 'Suba do outro lado e pegue a Torre da ponte por trás.', cheia: 1, on: (S, M) => { M.ajuda('cria', M.roda(-26, -40, 4, 9)); M.ajuda('soldado', [[-30, -44], [-22, -44]]); M.cria('torre', [[16, -20]]); M.cria('soldado', [[10, -26], [20, -26]]); M.cria('guardiao', [[14, -28]]); }, limpa: 1 } ] },
  { nome: 'Esporo na engrenagem', mapa: 0, hora: 'noite', resumo: 'Trufa contra a Colônia. Ferrugem é só mais um tipo de fungo.', t: 'granadeiro', quem: 'broto', firme: .55, ini: [-80, 40], raca: [2, 0], passos: [
    { fala: ['broto', 'Raiz, eu engoli uma coisa redonda e ela está fazendo tique.'], txt: 'Vá até o sinalizador. A trufa explode em área e dobra contra prédios.', m: [-56, 14], ok: chega },
    { fala: ['dora', 'Quem é que joga bomba na minha bomba?'], txt: 'Derrube as duas Torres. Seu alcance é maior que o delas.', on: (S, M) => { M.ajuda('guardiao', [[-52, 10], [-54, 18]]); M.cria('torre', [[-20, -4], [-26, 22]]); }, limpa: 1 },
    { fala: ['dora', 'Achei o cogumelo! É esse aí, o que está rindo!'], txt: 'Segure o contra-ataque. {poder} liga as Trufas em série.', m: [-46, 12], on: (S, M) => { M.ajuda('cria', M.roda(-42, 12, 4, 9)); M.ajuda('incendiario', [[-41, 16], [-42, 6]]); M.ajuda('medico', [[-50, 14]]); M.ondas([['cria', 8], ['soldado', 5], ['moto', 4]], [[2, -12], [-6, 30], [-22, -34]], 14, 7); }, limpa: 1 },
    { fala: ['raiz', 'Coma o ferro devagar. O ferro não foge.'], txt: 'Destrua a Fábrica e o Tanque que a protege.', on: (S, M) => { M.ajuda('tanque', [[-44, 4]]); M.ajuda('soldado', [[-44, 16], [-46, 2]]); M.cria('fabrica', [[34, -30]]); M.cria('tanque', [[24, -22]]); M.cria('soldado', [[30, -22], [38, -22], [26, -28]]); }, limpa: 1 } ] },
  { nome: 'Raiz funda', foto: ['tanque', 2], mapa: 3, hora: 'noite', resumo: 'Comando contra o Basalto. O fogo desceu a serra para secar o Pântano.', t: null, base: 1, raca: [2, 1], passos: [
    { fala: ['brasa', 'Vocês cresceram sobre os meus mortos. Hoje eu podo.'], txt: 'Três ataques do Basalto. Recue os feridos para o lago: na água eles se curam.', m: B => [B[0] + 23, B[1] - 9], on: (S, M) => { const [x, z] = M.B; S.ore[0] += 500; S.gas[0] += 150; S.add('fabrica', 0, x - 2, z + 22, 1); S.regrid(); M.heroi('soldado', 'broto', [x + 20, z - 12]); M.heroi('guardiao', 'tora', [x + 24, z - 14]); M.ajuda('cria', M.roda(x + 22, z - 18, 4, 9)); M.ondas([['cria', 10], ['incendiario', 4], ['soldado', 6]], [[x + 48, z - 40], [x + 26, z - 58]], 20, 22); }, limpa: 1 },
    { fala: ['broto', 'Eles são feitos de chão. A gente mora no chão. Dá para conversar?'], txt: 'Atravesse o rio em qualquer ponto e destrua o Arco e os Obeliscos.', on: (S, M) => { S.ore[0] += 500; S.gas[0] += 200; M.ajuda('tanque', [[-60, 70], [-64, 76]]); M.cria('quartel', [[36, -42]]); M.cria('torre', [[24, -28], [44, -28]]); M.cria('soldado', [[28, -36], [30, -30], [38, -32]]); }, limpa: 1 },
    { fala: ['raiz', 'Pedra, escute. Onde a raiz entra, a montanha não cai.'], txt: 'Destrua a Cratera do Basalto e termine a guerra no Pântano.', m: (B, C) => C, on: (S, M) => { const [x, z] = M.C; S.ore[0] += 700; S.gas[0] += 300; M.ajuda('bruto', [[-58, 72], [-62, 66]]); M.cria('central', [[x, z]]); M.cria('torre', [[x - 14, z + 8]]); M.cria('soldado', [[x - 10, z + 12], [x - 12, z + 4], [x - 4, z + 14]]); const j = M.cria('bruto', [[x - 16, z + 14]])[0]; j.caca = 0; j.quem = 'brasa'; j.firme = .6; }, limpa: 1 } ] },
  // ── Campanha da Auréola ──
  { nome: 'Primeira luz', aula: 1, mapa: 2, hora: 'tarde', resumo: 'Aprenda a Auréola: atirar, cuidar do escudo e flutuar sobre os lagos.', t: 'soldado', quem: 'lume', firme: .7, ini: [-88, 52], raca: [3, 1], passos: [
    { fala: ['aurora', 'Lume. Você foi acesa hoje. Tente não se apagar hoje.'], txt: 'Ande com {andar} até o sinalizador. {correr} corre, {subir} pula e o mouse olha em volta.', m: [-76, 40], ok: chega },
    { fala: ['lume', 'Eu tenho uma pergunta. Na verdade, eu tenho nove.'], txt: 'Acerte os três alvos. Clique para atirar; o botão direito mira.', on: (S, M) => M.cria('alvo', [[-70, 46], [-66, 50], [-72, 54]]), limpa: 1 },
    { fala: ['aurora', 'O gelo não sustenta os outros povos. Você não precisa de sustento.'], txt: 'A Auréola flutua. Passe por cima do lago, em linha reta.', m: [-30, 32], solto: 1, ok: chega },
    { fala: ['lume', 'O meu escudo quebrou. Eu quebrei?'], txt: 'Seu escudo zerou. Fique alguns segundos sem levar tiro e ele volta sozinho.', on: (S, M) => { M.h.esc = 0; M.h.hit = S.time; }, ok: (S, M) => !!M.h && M.h.esc >= M.h.D.esc * .9 },
    { txt: 'Aperte {poder} para ligar a Salva solar: você atira mais rápido e recupera parte do escudo na hora.', ok: usou },
    { fala: ['cisco', 'Olha, uma luzinha! Posso ficar com ela?'], txt: 'As Estilhas do Basalto acharam você. Troque de arma com 1 a 4 e recarregue com {recarregar}.', on: (S, M) => M.cria('cria', M.roda(4, 20, 5, 8)), limpa: 1 },
    { fala: ['aurora', 'Suas irmãs chegaram. Aponte, e elas obedecem.'], txt: 'Aperte {tropa} para mandar a tropa atacar onde você mira. Derrube o Obelisco.', on: (S, M) => { M.ajuda('soldado', [[-20, 28], [-18, 22], [-22, 18]]); M.ajuda('medico', [[-24, 24]]); M.cria('torre', [[16, 4]]); M.cria('soldado', [[10, 10], [18, 12], [8, 2]]); }, limpa: 1 } ] },
  { nome: 'O tribunal desce', aula: 1, foto: ['bruto', 3], mapa: 0, hora: 'tarde', resumo: 'Aprenda a comandar a Auréola: poucos, caros e com escudo que volta.', t: null, base: 1, raca: [3, 0], passos: [
    { fala: ['aurora', 'O tribunal está instalado. Alimente a luz.'], txt: 'Arraste para selecionar os Servos e clique com o direito na fumarola verde para colher gás.', m: B => [B[0] - 10.7, B[1] - 9], ok: gasoso },
    { fala: ['lume', 'Se a gente veio julgar, por que trouxe canhão?'], txt: 'Com um Servo selecionado, construa um Farol na entrada da base.', m: B => [B[0] + 23, B[1] - 9], on: S => { S.ore[0] += 250; }, ok: S => S.own(0, e => e.t === 'torre').length > 0 },
    { txt: 'Clique no Claustro e treine duas Vigílias. Cada uma custa mais e vale mais.', m: B => [B[0] + 17, B[1] + 3], on: (S, M) => { S.ore[0] += 250; M.n0 = S.own(0, e => e.t === 'soldado').length; }, ok: (S, M) => S.own(0, e => e.t === 'soldado').length >= M.n0 + 2 },
    { txt: 'Selecione as Vigílias e aperte {poder}. O poder da Auréola devolve parte do escudo.', ok: S => S.own(0, e => e.D.army && e.pf > S.time).length > 0 },
    { fala: ['duarte', 'Tribunal? Eu nem recebi a intimação!'], txt: 'A Colônia ataca. Recue quem perdeu o escudo, espere voltar e avance de novo.', m: B => [B[0] + 23, B[1] - 9], on: (S, M) => { const [x, z] = M.B; M.ondas([['cria', 7], ['soldado', 5], ['guardiao', 3]], [[x + 45, z - 47], [x + 29, z - 61]], 17, 14); }, limpa: 1 },
    { fala: ['aurora', 'Primeira sentença. Execute.'], txt: 'Passe por cima do rio em qualquer ponto e destrua o Quartel da Colônia.', on: (S, M) => { S.ore[0] += 600; S.gas[0] += 200; M.ajuda('tanque', [[-62, 62]]); M.ajuda('soldado', [[-66, 60], [-60, 68], [-68, 66]]); M.cria('quartel', [[36, -34]]); M.cria('torre', [[26, -22]]); M.cria('soldado', [[30, -30], [38, -24], [32, -40]]); }, limpa: 1 } ] },
  { nome: 'Prova de fogo', mapa: 1, hora: 'noite', resumo: 'Pilar contra o Basalto. Um julgamento na boca do vulcão.', t: 'tanque', quem: 'vesper', firme: .7, ini: [-72, 80], raca: [3, 1], passos: [
    { fala: ['vesper', 'Vésper na escuta. Já julguei doze mundos. Nenhum pediu recurso.'], txt: '{esq} e {dir} giram o corpo, o mouse gira o canhão. Vá até o sinalizador, longe da lava: ela queima a Auréola.', m: [-50, 90], ok: chega },
    { fala: ['cisco', 'Moça da luz! Isso aqui é a nossa casa, sabia?'], txt: 'Quebre as Estilhas. O tiro explode em área.', on: (S, M) => M.cria('cria', M.roda(-18, 74, 6, 11)), limpa: 1 },
    { fala: ['lume', 'Vésper, ele falou casa. Isso não estava no processo.'], txt: 'Dois Aríetes. A traseira sofre o dobro do dano, e {poder} liga a Lança da aurora.', on: (S, M) => { M.ajuda('soldado', [[-52, 86], [-48, 94]]); M.ajuda('medico', [[-54, 92]]); M.cria('tanque', [[-16, 66], [-10, 78]]); }, limpa: 1 },
    { fala: ['brasa', 'Julgue a pedra, luz. Ela estava aqui antes da lei.'], txt: 'Destrua o Arco e o Obelisco na beira do rio.', on: (S, M) => { M.ajuda('guardiao', [[-44, 86], [-46, 80]]); M.cria('quartel', [[2, 64]]); M.cria('torre', [[-10, 60]]); M.cria('soldado', [[-6, 68], [-4, 74], [4, 74]]); }, limpa: 1 } ] },
  { nome: 'O olho do céu', mapa: 3, hora: 'tarde', resumo: 'Véu contra o Micélio. Do alto, o Pântano inteiro parece uma pessoa só.', t: 'caca', quem: 'lume', ini: [-84, 74], raca: [3, 2], passos: [
    { fala: ['lume', 'Eu estou voando! Isso responde a quarta pergunta!'], txt: '{frente} avança para onde você olha. {subir} sobe, {descer} desce. Voe até o sinalizador.', m: [-44, 28], raio: 9, ok: chega },
    { fala: ['broto', 'Tem uma estrela aqui embaixo... digo, aí em cima!'], txt: 'Derrube as três Revoadas. {poder} liga o Véu cortante, que dobra a cadência.', on: (S, M) => M.cria('caca', [[2, 4], [8, 14], [12, -8]]), limpa: 1 },
    { fala: ['vesper', 'Minha patrulha ficou presa na lama. Não faça perguntas. Atire.'], txt: 'Cubra a patrulha até o ataque acabar.', recuo: 'A patrulha caiu. Tente de novo.', m: [30, -2], raio: 9, perde: (S, M) => M.salva.every(e => e.dead),
      on: (S, M) => { M.salva = [M.heroi('atirador', 'vesper', [30, -2]), ...M.ajuda('soldado', [[27, 1], [33, 1], [30, 3]]), ...M.ajuda('guardiao', [[34, -4], [26, -4]])]; M.ondas([['cria', 9], ['soldado', 5], ['cria', 12]], [[70, -30], [10, -52], [80, 10]], 13, 8); }, limpa: 1 },
    { fala: ['raiz', 'Vocês olham de cima e chamam isso de ver.'], txt: 'Destrua os dois Espinhos e o Viveiro.', on: (S, M) => { M.cria('torre', [[58, -46], [74, -58]]); M.cria('hangar', [[66, -66]]); }, limpa: 1 } ] },
  { nome: 'A testemunha', mapa: 0, hora: 'noite', resumo: 'Olhar na escolta. Leve o Servo que gravou tudo até o fim do vale.', t: 'atirador', quem: 'vesper', firme: .5, ini: [-84, 30], raca: [3, 0], passos: [
    { fala: ['vesper', 'Um Servo gravou o que aconteceu na Caldeira. Quero ouvir.'], txt: 'Vá até o Servo. O botão direito usa a luneta e {noturna} liga a visão noturna.', m: [-70, 24], ok: chega },
    { fala: ['lume', 'Sou eu, Vésper. Fui eu que mandei gravar.'], txt: 'Escolte o Servo. Ele só anda com você por perto e o caminho limpo.', recuo: 'O Servo caiu. De volta ao último ponto seguro.', perde: (S, M) => M.esc.e.dead,
      on: (S, M) => { const tropa = [...M.ajuda('soldado', [[-72, 28], [-68, 28], [-74, 22]]), ...M.ajuda('guardiao', [[-64, 20]])]; M.comboio('coletor', 'lume', [-72, 22], [[-56, 6], [-36, -10], [-44, -40], [-70, -44]], { 1: [['cria', 6]], 2: [['soldado', 3]], 3: [['cria', 7], ['soldado', 2]] }, tropa); }, ok: (S, M) => M.chegou() },
    { fala: ['duarte', 'Aquele Servo tem provas? Provas de quê? Ah. Daquilo.'], txt: 'A Colônia quer calar a testemunha. Segure a posição.', m: [-70, -44], on: (S, M) => { M.ajuda('incendiario', [[-64, -42], [-66, -50]]); M.ondas([['cria', 9], ['soldado', 5], ['moto', 4]], [[-34, -30], [-40, -66], [-60, -6]], 14, 6); }, limpa: 1 },
    { fala: ['vesper', 'Eles só queriam ficar em casa. Todos eles. Isso muda o caso.'], txt: 'Um Tanque fecha a saída. Mire nas costas dele.', on: (S, M) => { M.ajuda('granadeiro', [[-66, -46]]); M.cria('tanque', [[-90, -88]]); M.cria('soldado', [[-84, -84], [-94, -82]]); }, limpa: 1 } ] },
  { nome: 'A sentença', foto: ['atirador', 3], mapa: 2, hora: 'noite', resumo: 'Comando. A Colônia não aceitou o acordo, e a Juíza mudou de ideia.', t: null, base: 1, raca: [3, 0], passos: [
    { fala: ['aurora', 'Ouvi a gravação. Fui eu que errei. Escrevam isso em algum lugar.'], txt: 'A Colônia veio destruir a prova. Segure a base contra três ataques.', m: B => [B[0] + 23, B[1] - 9], on: (S, M) => { const [x, z] = M.B; S.ore[0] += 500; S.gas[0] += 200; S.add('fabrica', 0, x - 2, z + 22, 1); S.regrid(); M.heroi('bruto', 'aurora', [x + 24, z - 16]); M.heroi('atirador', 'vesper', [x + 18, z - 10]); M.heroi('soldado', 'lume', [x + 20, z - 14]); M.ondas([['cria', 9], ['soldado', 6], ['tanque', 2]], [[x + 60, z - 40], [x + 30, z - 70]], 22, 25); }, limpa: 1 },
    { fala: ['lume', 'Nona pergunta. Dá para vencer sem apagar ninguém?'], txt: 'Passe por cima dos lagos e destrua as Torres no meio da Geleira.', on: (S, M) => { S.ore[0] += 500; S.gas[0] += 200; M.ajuda('tanque', [[-64, 48]]); M.cria('torre', [[4, 4], [-6, -16]]); M.cria('guardiao', [[0, -4], [6, -4]]); M.cria('soldado', [[8, 0], [2, -10]]); }, limpa: 1 },
    { fala: ['duarte', 'Está bem, está bem! Derrubem a Central e a gente conversa!'], txt: 'Destrua a Central e encerre o julgamento.', m: (B, C) => C, on: (S, M) => { const [x, z] = M.C; S.ore[0] += 700; S.gas[0] += 300; M.ajuda('bruto', [[-60, 40]]); M.ajuda('granadeiro', [[-56, 46], [-62, 46]]); M.cria('central', [[x, z]]); M.cria('torre', [[x - 14, z + 8], [x - 6, z + 16]]); M.cria('soldado', [[x - 10, z + 12], [x - 12, z + 4], [x - 4, z + 14]]); M.cria('tanque', [[x - 16, z + 14]]); }, limpa: 1 } ] }
];
// Uma campanha por facção, com as missões na ordem de jogar. O progresso é salvo pelo índice em MISSOES: missão nova entra sempre no fim da lista de lá.
const CAMPANHAS = [
  { nome: 'Os que caíram do céu', txt: 'A Colônia pousou no planeta errado e resolveu ficar.', m: [0, 1, 2, 3, 4, 5, 6, 7, 8, 11] },
  { nome: 'A pedra acordou', txt: 'Uma Lasca de um dia de idade e uma anciã de mil anos defendem o vulcão.', m: [12, 13, 14, 9, 15, 16] },
  { nome: 'Nós', txt: 'O Pântano inteiro é um corpo só. Broto ainda não decidiu se concorda.', m: [17, 10, 18, 19, 20, 21] },
  { nome: 'O julgamento', txt: 'A Auréola veio dar a sentença. Lume veio fazer perguntas.', m: [22, 23, 24, 25, 26, 27] }
];
class Missao {
  constructor(S, i) {
    this.def = MISSOES[i]; this.i = i; [this.B, this.C] = S.M.BASE; this.novos = []; this.nf = 0; this.n = -1; this.alvos = []; this.fila = []; this.volta = 0; this.mortes = 0; this.h = null; S.livre = 1; S.missao = this; S.bots = [this]; this.S = S;
    if (this.def.base) { const [x, z] = this.B; S.ore = [300, 0]; S.gas = [60, 0]; S.add('central', 0, x, z, 1); S.add('quartel', 0, x + 17, z + 3, 1); for (let k = 0; k < 6; k++) S.add('coletor', 0, x + 7, z - 4 + k * 2).order = { k: 'gather', n: (k % 6) * 2 }; for (let k = 0; k < 3; k++) S.add('soldado', 0, x + 12 + k * 2, z - 10); S.add('tanque', 0, x + 6, z - 13); }
    else { S.regrid(); this.pos = this.vaga(this.def.ini, .8); this.nasce(S, this.pos); }
    S.regrid(); this.avanca(S);
  }
  nasce(S, p) { this.h = S.add(this.def.t, 0, ...p); if (this.def.quem) this.h.quem = this.def.quem; if (this.def.firme) this.h.firme = this.def.firme; this.olha(S); }
  avanca(S, refaz) { if (!refaz && this.p && this.p.m) this.pos = this.p.m; this.n++; const p = this.def.passos[this.n]; this.p = p && { ...p }; this.alvos = []; this.fila = []; this.novos = []; this.esc = null; this.tp = 0; if (p && p.cheia > 1) S.time = p.cheia; if (p && typeof p.m === 'function') this.p.m = p.m(this.B, this.C); else if (p && p.m && this.def.t && !p.solto /* solto: o ponto fica na lava ou na água de propósito */) this.p.m = this.vaga(p.m, 1); if (!this.p) { S.over = { win: 0 }; return; } if (this.p.on) this.p.on(S, this);
    if (this.def.t && this.p.m && this.n > 0) { const [x, z] = this.p.m; S.drop(CAIXA.vida, x + 2.5, z - 2, 1e9); if (DEF[this.def.t].armas) S.drop(CAIXA.mun, x - 2.5, z - 2, 1e9); } /* suprimento nos pontos de passagem */ this.total = this.alvos.length + this.fila.reduce((a, f) => a + f.n, 0); }
  // Falhou no passo (tempo, comboio ou tropa perdida): desfaz o que ele criou e recomeça dali
  refaz(S) {
    for (const e of this.novos) S.ents.delete(e.id); S.regrid(); this.aviso = [++this.nf, this.p.recuo || 'Tente de novo.']; this.n--; const h = this.h;
    if (h && !h.dead) { [h.x, h.z] = this.vaga(this.pos, h.r); h.hp = h.D.hp; h.hit = -9; h.v = 0; } this.avanca(S, 1); if (h && !h.dead) h.prot = S.time + 4;
  }
  // Ponto livre de rocha, lago, lava, prédio e leito do rio, o mais perto possível de [x, z]
  vaga([x0, z0], r) {
    const S = this.S, livre = (x, z) => Math.max(Math.abs(x), Math.abs(z)) < HALF - r - 2 && S.solids.every(s => hyp(s[0] - x, s[1] - z) > s[2] + r + .6) && S.M.LAVA.every(l => hyp(l[0] - x, l[1] - z) > l[2] + r + 1) && !S.M.noLeito(x, z, RIO_CALMO + r + 1);
    for (let q = 0; q < 40; q += 1.5) for (let i = 0; i < (q ? 16 : 1); i++) { const x = x0 + Math.cos(i * .3927) * q, z = z0 + Math.sin(i * .3927) * q; if (livre(x, z)) return [x, z]; } return [x0, z0];
  }
  // Lugar livre mais perto de p e a pelo menos `folga` metros de qualquer inimigo armado; sem saída, o mais longe deles que houver
  seguro(S, [x0, z0], folga) {
    const ini = folga ? S.own(1, e => e.D.army || e.t === 'torre') : [], f = S.field(x0, z0, 0); let b = [x0, z0], bk = 1e9;
    for (let r = 0; r <= 78; r += 6) for (let i = 0; i < (r ? 20 : 1); i++) {
      const x = x0 + Math.cos(i * .31416) * r, z = z0 + Math.sin(i * .31416) * r, c = S.cell(x, z); if (Math.max(Math.abs(x), Math.abs(z)) > HALF - 5 || S.grid[c] || f[c] >= 1e9 || S.M.naAgua(x, z)) continue;
      const d = ini.reduce((a, e) => Math.min(a, hyp(e.x - x, e.z - z)), 1e9), k = r + Math.max(0, folga - d) * 4; if (k < bk) { bk = k; b = [x, z]; }
    } return b;
  }
  olha(S) { const h = this.h, a = S.near(S.own(1, e => !e.dead), h.x, h.z), m = a ? [a.x, a.z] : this.p && this.p.m; if (m) h.yaw = h.aim = face(m[0] - h.x, m[1] - h.z); } // nasce virado para o que importa
  // Quem chega andando nasce longe do herói, nunca em cima dele
  afasta(t, l) {
    const h = this.h, D = DEF[t]; if (!h || h.dead || D.b || !l.length) return l; const n = l.length, cx = l.reduce((a, p) => a + p[0], 0) / n, cz = l.reduce((a, p) => a + p[1], 0) / n, dx = cx - h.x, dz = cz - h.z, d = hyp(dx, dz) || 1; if (d >= 36) return l;
    const [x, z] = this.seguro(this.S, [clamp(h.x + dx / d * 38, 6 - HALF, HALF - 6), clamp(h.z + dz / d * 38, 6 - HALF, HALF - 6)], 0); return l.map(p => [p[0] - cx + x, p[1] - cz + z]);
  }
  poe(t, eq, l) { const D = DEF[t], r = l.map(p => { const e = this.S.add(t, eq, ...(D.air || t === 'alvo' ? p : this.vaga(p, D.r)), 1); this.novos.push(e); if (D.b) this.S.regrid(); return e; }); return r; }
  cria(t, l) { const r = this.poe(t, 1, this.afasta(t, l)); for (const e of r) { this.alvos.push(e); if (e.D.army && t !== 'tanque' && !e.D.cura) e.caca = 1; } return r; }
  ajuda(t, l) { return this.poe(t, 0, l); }
  heroi(t, quem, p) { const e = this.poe(t, 0, [p])[0]; e.quem = quem; e.firme = .5; return e; }
  // Comboio: segue a rota só com o herói por perto e sem inimigo em volta. bote: { ponto da rota: [[tipo, quantos], ...] }
  comboio(t, quem, p, rota, bote, tropa = []) { const e = this.heroi(t, quem, p); e.firme = .06; this.esc = { e, i: 0, bote, tropa, rota: rota.map(q => this.vaga(q, 1.5)) }; }
  chegou() { return this.esc.i >= this.esc.rota.length && this.alvos.every(e => e.dead); }
  guia(S) {
    const { e, rota, bote } = this.esc, h = this.h, q = rota[this.esc.i]; if (e.dead || !q) return;
    if (hyp(e.x - q[0], e.z - q[1]) < 4) { this.esc.i++; const n = rota[this.esc.i] || q, a = Math.atan2(n[1] - q[1], n[0] - q[0]); (bote[this.esc.i] || []).forEach(([t, k], i) => { const b = a + (i ? -.7 : .5); this.cria(t, this.roda(clamp(q[0] + Math.cos(b) * 40, 8 - HALF, HALF - 8), clamp(q[1] + Math.sin(b) * 40, 8 - HALF, HALF - 8), 4, k)); }); return; }
    const pode = h && !h.dead && hyp(h.x - e.x, h.z - e.z) < 26 && !this.alvos.some(a => !a.dead && hyp(a.x - e.x, a.z - e.z) < 42); if (!pode) { if (e.order.k !== 'idle') e.order = { k: 'idle' }; } else if (e.order.k !== 'move' || e.order.i !== this.esc.i) e.order = { k: 'move', x: q[0], z: q[1], i: this.esc.i };
    this.esc.tropa.forEach((u, i) => { if (!u.dead && !u.drive && u.order.k === 'idle' && hyp(u.x - e.x, u.z - e.z) > 9) u.order = { k: 'amove', x: e.x + Math.cos(i * 1.7) * 5, z: e.z + Math.sin(i * 1.7) * 5 }; }); // a tropa acompanha
  }
  roda(x, z, r, n) { return Array.from({ length: n }, (_, i) => [x + Math.cos(i * 2.4) * r * Math.sqrt((i + 1) / n), z + Math.sin(i * 2.4) * r * Math.sqrt((i + 1) / n)]); }
  ondas(l, pts, dt, antes = 10) { this.fila = l.map(([t, n], i) => ({ t, n, em: antes + i * dt, p: pts[i % pts.length] })); }
  think(S, dt) {
    this.cl = (this.cl || 0) - dt; for (const f of this.fila) if ((f.em -= dt) <= 0) { this.cria(f.t, this.roda(...f.p, 5, f.n)); f.foi = 1; } this.fila = this.fila.filter(f => !f.foi);
    if (this.h && this.h.dead) { this.h = null; this.volta = 3; this.mortes++; } if (!this.h && this.def.t && (this.volta -= dt) <= 0) { this.nasce(S, this.seguro(S, this.pos, 38)); this.h.prot = S.time + 4; }
    if (this.h && S.time - (this.h.hit || -9) > 4) this.h.hp = Math.min(this.h.D.hp, this.h.hp + this.h.D.hp * .12 * dt); // o herói se recupera fora de combate
    if (this.cl <= 0) { this.cl = 1; for (const e of this.alvos) if (e.caca && !e.dead && e.order.k === 'idle' && !S.ents.get(e.tg)) { const a = this.h || S.near(S.own(0, () => true), e.x, e.z); if (a) e.order = { k: 'amove', x: a.x, z: a.z }; } }
    if (this.esc && !(this.tg > S.tick)) { this.tg = S.tick + 5; this.guia(S); }
    this.tp += dt; if (this.p && ((this.p.tempo && this.tp > this.p.tempo && !(this.p.ok && this.p.ok(S, this))) || (this.p.perde && this.p.perde(S, this)))) return this.refaz(S);
    if (this.p && (this.p.limpa ? !this.fila.length && this.alvos.every(e => e.dead) : this.p.ok(S, this))) this.avanca(S);
  }
  estado() { const p = this.p; return { i: this.i, n: this.n, de: this.def.passos.length, txt: p ? p.txt : '', fala: p && p.fala, aviso: this.aviso, ch: p && p.cheia ? 1 : 0, tempo: p && p.tempo ? Math.max(0, Math.ceil(p.tempo - this.tp)) : -1, nomes: [...this.S.ents.values()].filter(e => e.quem).map(e => [e.id, e.quem]), m: p && (this.esc && !this.esc.e.dead ? [this.esc.e.x, this.esc.e.z] : p.m), h: this.h ? this.h.id : 0, so: this.def.t ? 1 : 0, falta: p && p.limpa ? this.alvos.filter(e => !e.dead).length + this.fila.reduce((a, f) => a + f.n, 0) : 0, onda: p && this.fila.length && !this.alvos.some(e => !e.dead) ? Math.ceil(Math.min(...this.fila.map(f => f.em))) : 0, prot: this.h && this.h.prot > this.S.time ? 1 : 0, total: this.total, vivos: this.alvos.filter(e => !e.dead).slice(0, 30).map(e => [Math.round(e.x), Math.round(e.z)]), mortes: this.mortes }; }
}
// ───────── Salvar e retomar: a partida inteira vira um objeto que cabe em JSON ─────────
// Uma unidade citada dentro de outra vira { $: id }. Quem já caiu volta como um resto marcado de morto.
const SALVO = 1; // mude quando um jogo salvo antigo deixar de servir
const guarda = v => v === Infinity ? '∞' : !v || typeof v !== 'object' ? v : v.D && v.id ? { $: v.id } : Array.isArray(v) ? v.map(guarda) : guardaObj(v, []);
const guardaObj = (o, fora) => Object.fromEntries(Object.entries(o).filter(([k, v]) => !fora.includes(k) && typeof v !== 'function').map(([k, v]) => [k, guarda(v)]));
const CAMPOS = ['raca', 'misseis', 'rads', 'nid', 'time', 'tick', 'ore', 'gas', 'up', 'stats', 'cx', 'cid', 'perigo', 'livre'];
function salva(S) {
  const d = { v: SALVO, mapa: MAPAS.indexOf(S.M) }; for (const k of CAMPOS) d[k] = guarda(S[k]);
  d.nodes = S.nodes.map(n => n.ore); d.seen = S.seen.map(s => [...s].filter(i => S.ents.has(i)));
  d.ents = [...S.ents.values()].map(e => { const o = guardaObj(e, ['D', 'drive', 'team']); o.team = e.team; if (e.drive) { o.order = { k: 'idle' }; o.pitch = o.v = 0; if (!e.D.air) o.y = o.vy = 0; } return o; }); // quem estava sendo pilotado volta parado
  if (S.missao) d.missao = guardaObj(S.missao, ['S', 'def', 'aviso', 'B', 'C']); else d.bots = S.bots.map(b => guardaObj(b, [])); return d;
}
// Devolve a simulação pronta para continuar, ou null se o jogo salvo não serve mais
function retoma(d) {
  try {
    if (!d || d.v !== SALVO || !MAPAS[d.mapa] || !d.raca.every(k => RACAS[k]) || !d.ents.every(e => DEF[e.t]) || (d.missao && !(MISSOES[d.missao.i] && MISSOES[d.missao.i].passos[d.missao.n]))) return null;
    const S = new Sim(true, d.raca, d.mapa), fora = {}, volta = v => v === '∞' ? Infinity : !v || typeof v !== 'object' ? v : Array.isArray(v) ? v.map(volta) : v.$ ? S.ents.get(v.$) || (fora[v.$] = fora[v.$] || { id: v.$, dead: 1, order: {} }) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, volta(x)]));
    for (const k of CAMPOS) if (d[k] !== undefined) S[k] = volta(d[k]); if (S.nodes.length !== d.nodes.length) return null; S.nodes.forEach((n, i) => { n.ore = d.nodes[i]; }); S.seen = d.seen.map(l => new Set(l));
    for (const o of d.ents) S.ents.set(o.id, { ...volta(o), D: S.tab(o.team)[o.t] }); S.regrid();
    if (d.missao) { const M = Object.assign(Object.create(Missao.prototype), volta(d.missao)); M.S = S; M.def = MISSOES[M.i]; [M.B, M.C] = S.M.BASE; M.p = { ...M.def.passos[M.n], ...M.p }; S.missao = M; S.bots = [M]; }
    else S.bots = d.bots.map(b => Object.assign(new Bot(b.team, b.hard), b));
    for (const m of S.misseis) S.ev.push(['n', 0, m.team, m.x, m.z, m.x, m.z, Math.max(.1, m.t - S.time)]); // bomba no ar: o círculo e a contagem voltam
    return S;
  } catch (e) { return null; }
}
const FILA = new Set(['move', 'amove', 'attack', 'gather', 'build', 'obra', 'trata', 'stop']); // comandos que mudam a ordem da unidade
const api = { salva, retoma, PODER, TOQUE, RACAS, TAB, BOMBA, Sim, Bot, Missao, MISSOES, CAMPANHAS, ELENCO, ESCUDO, ARMAS, CAIXA, DEF, VIVOS, trata, TYPES, MAPAS, HALF, driveStep, clamp, fwd,
  RIO_CALMO, RIO_CHEIO, RIO_CICLO, RIO_FECHA, RIO_COBRE, rioNivel, rioPerigo, rioLargura };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FV = api;
})(globalThis);
