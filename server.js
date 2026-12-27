/* Frente Viva: servidor online. Contas, salas 1x1 e simulação autoritativa.
   Uso: npm install && npm start  →  http://localhost:3000 */
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib');
const { promisify } = require('util'), { WebSocketServer } = require('ws'), banco = require('./banco.js');
const { Sim, MAPAS, MISSOES, RACAS } = require('./public/sim.js');
const PORT = process.env.PORT || 3000, HTTPS = process.env.HTTPS === '1', scrypt = promisify(crypto.scrypt);

const db = banco.abre(process.env.DB || path.join(__dirname, 'frente-viva.db')), sha = t => crypto.createHash('sha256').update(t).digest('hex');
const DUMMY = crypto.randomBytes(16).toString('hex') + ':' + crypto.randomBytes(64).toString('hex');
async function hash(p, salt = crypto.randomBytes(16).toString('hex')) { return salt + ':' + (await scrypt(p, salt, 64)).toString('hex'); }
async function check(p, h) { return crypto.timingSafeEqual(Buffer.from(await hash(p, h.split(':')[0])), Buffer.from(h)); }
const tokenDe = req => { const m = /(?:^|;\s*)fv=([a-f0-9]{64})/.exec(req.headers.cookie || ''); return m && sha(m[1]); }, userOf = req => { const t = tokenDe(req); return t && db.quem(t); };

// Limite de tentativas por IP. Com PROXY=1, usa o último endereço de X-Forwarded-For, que é o anotado pelo proxy da hospedagem.
const ipOf = req => process.env.PROXY === '1' ? (req.headers['x-forwarded-for'] || '').split(',').pop().trim() || req.socket.remoteAddress : req.socket.remoteAddress;
const tries = new Map(); setInterval(() => tries.clear(), 10 * 60e3).unref();
const limited = ip => { const n = (tries.get(ip) || 0) + 1; tries.set(ip, n); return n > 30; };
const sameOrigin = req => { try { return new URL(req.headers.origin).host === req.headers.host; } catch { return false; } };

// Arquivos do jogo lidos uma vez e guardados já comprimidos. Só o que está em public/ é servido.
const MIME = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', jpg: 'image/jpeg', mp3: 'audio/mpeg', bin: 'application/octet-stream' }, FILES = {};
(function carrega(dir, url) { for (const f of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, f.name), u = url + f.name, ext = f.name.split('.').pop(); if (f.isDirectory()) carrega(p, u + '/'); else if (MIME[ext]) { let d = fs.readFileSync(p); if (u === '/index.html') d = Buffer.from(d.toString().replace('<html ', '<html data-online="1" ')); const texto = ext === 'js' || ext === 'html' || ext === 'bin'; FILES[u] = { d, z: texto && zlib.gzipSync(d), t: MIME[ext], e: '"' + crypto.createHash('sha1').update(d).digest('hex').slice(0, 16) + '"' }; } } })(path.join(__dirname, 'public'), '/');
FILES['/'] = FILES['/index.html'];
// Só guarda preferências conhecidas, dentro dos limites
const limpa = p => { const o = {}, n = (v, a, b) => Number.isInteger(v) && v >= a && v < b; if (Number.isFinite(p.sens)) o.sens = Math.min(5, Math.max(.05, p.sens)); if (typeof p.inv === 'boolean') o.inv = p.inv; if (typeof p.terceira === 'boolean') o.terceira = p.terceira; if (n(p.mapa, 0, MAPAS.length)) o.mapa = p.mapa; if (Array.isArray(p.faccoes) && p.faccoes.length === 2 && p.faccoes.every(k => n(k, 0, RACAS.length)) && p.faccoes[0] !== p.faccoes[1]) o.faccoes = p.faccoes; if (Number.isFinite(p.vol)) o.vol = Math.min(1, Math.max(0, p.vol)); if (typeof p.borda === 'boolean') o.borda = p.borda; if (p.teclas && typeof p.teclas === 'object') o.teclas = Object.fromEntries(Object.entries(p.teclas).slice(0, 40).filter(([a, k]) => /^[a-z]\w{1,11}$/.test(a) && typeof k === 'string' && /^\w{0,20}$/.test(k))); return o; };
const body = req => new Promise((ok, no) => { let b = ''; req.on('data', c => { b += c; if (b.length > 2000) { no(new Error('grande')); req.destroy(); } }); req.on('end', () => { try { ok(JSON.parse(b || '{}')); } catch (e) { no(e); } }); req.on('error', no); });
const server = http.createServer(async (req, res) => {
  const url = req.url.split('?')[0], json = (c, o, h = {}) => { res.writeHead(c, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...h }); res.end(JSON.stringify(o)); };
  const cookie = (t, age) => ({ 'Set-Cookie': `fv=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${HTTPS ? '; Secure' : ''}` });
  try {
    if (url === '/saude') return json(200, { ok: true, salas: new Set(playing.values()).size, conectados: wss.clients.size });
    if ((req.method === 'GET' || req.method === 'HEAD') && Object.hasOwn(FILES, url)) {
      const f = FILES[url], h = { 'Content-Type': f.t, ETag: f.e, 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Cache-Control': url.startsWith('/a/') ? 'public, max-age=86400' : 'no-cache' }; if (req.headers['if-none-match'] === f.e) { res.writeHead(304, h); return res.end(); }
      const z = f.z && /gzip/.test(req.headers['accept-encoding'] || ''); if (z) h['Content-Encoding'] = 'gzip'; h.Vary = 'Accept-Encoding'; res.writeHead(200, h); return res.end(req.method === 'HEAD' ? undefined : z ? f.z : f.d);
    }
    if (url === '/api/me') return json(200, { user: userOf(req) || null, ranking: db.ranking() });
    if (url === '/api/perfil') { const u = userOf(req); return u ? json(200, { missoes: db.missoes(u.id), preferencias: db.preferencias(u.id), partidas: db.historico(u.id) }) : json(401, { erro: 'Entre na sua conta' }); }
    if (req.method === 'POST' && url.startsWith('/api/')) {
      if (!sameOrigin(req)) return json(403, { erro: 'Origem inválida' });
      if (url === '/api/logout') { const t = tokenDe(req); if (t) db.sai(t); return json(200, {}, cookie('', 0)); }
      if (['/api/missao', '/api/preferencias', '/api/senha', '/api/apagar'].includes(url)) {
        const u = userOf(req); if (!u) return json(401, { erro: 'Entre na sua conta' }); const b = await body(req);
        if (url === '/api/missao') { // { feitas: [..] } junta o progresso do navegador; { missao, segundos } registra uma vitória
          const ok = m => Number.isInteger(m) && m >= 0 && m < MISSOES.length; if (Array.isArray(b.feitas)) db.junta(u.id, b.feitas.filter(ok)); else if (ok(b.missao)) db.concluiu(u.id, b.missao, Number.isFinite(b.segundos) ? Math.min(86400, Math.max(1, b.segundos | 0)) : null); else return json(400, { erro: 'Dados inválidos' });
          return json(200, { missoes: db.missoes(u.id) });
        }
        if (url === '/api/preferencias') { db.prefere(u.id, limpa(b)); return json(200, {}); }
        if (limited(ipOf(req))) return json(429, { erro: 'Muitas tentativas. Aguarde alguns minutos.' });
        if (typeof b.senha !== 'string' || b.senha.length > 100 || !await check(b.senha, db.senha(u.id) || DUMMY)) return json(401, { erro: 'Senha atual incorreta' });
        if (url === '/api/apagar') { if (playing.has(u.id)) return json(409, { erro: 'Termine a partida antes de apagar a conta' }); db.apaga(u.id); for (const w of wss.clients) if (w.user.id === u.id) w.close(); return json(200, {}, cookie('', 0)); }
        if (typeof b.nova !== 'string' || b.nova.length < 8 || b.nova.length > 100) return json(400, { erro: 'A senha precisa de pelo menos 8 caracteres' }); db.trocaSenha(u.id, await hash(b.nova), tokenDe(req)); return json(200, {});
      }
      if (url === '/api/login' || url === '/api/register') {
        if (limited(ipOf(req))) return json(429, { erro: 'Muitas tentativas. Aguarde alguns minutos.' });
        const { nome, senha } = await body(req); let uid;
        if (typeof nome !== 'string' || typeof senha !== 'string' || senha.length > 100) return json(400, { erro: 'Dados inválidos' });
        if (url === '/api/register') {
          if (!/^[\p{L}\d_]{3,16}$/u.test(nome)) return json(400, { erro: 'Usuário: 3 a 16 letras, números ou _' }); if (senha.length < 8) return json(400, { erro: 'A senha precisa de pelo menos 8 caracteres' });
          const h = await hash(senha); try { uid = db.cria(nome, h); } catch { return json(409, { erro: 'Esse usuário já existe' }); }
        } else { const u = db.porNome(nome), ok = await check(senha, u ? u.hash : DUMMY); if (!u || !ok) return json(401, { erro: 'Usuário ou senha incorretos' }); uid = u.id; }
        const t = crypto.randomBytes(32).toString('hex'); db.entra(sha(t), uid, 7);
        return json(200, {}, cookie(t, 7 * 86400));
      }
    }
    json(404, { erro: 'Não encontrado' });
  } catch (e) { if (!res.headersSent) json(400, { erro: 'Pedido inválido' }); }
});

// ── Salas ──
const waiting = new Map(), playing = new Map(); // código → jogador, uid → sala
const send = (ws, o) => { if (ws && ws.readyState === 1 && ws.bufferedAmount < 1e6) ws.send(JSON.stringify(o)); };
class Room {
  constructor(a, b) {
    this.p = [a, b].map(w => ({ ws: w, u: w.user, gone: 0 })); this.S = new Sim(0, [0, 1], a.mapa); this.ev = [];
    this.p.forEach((p, t) => { playing.set(p.u.id, this); this.hello(t); }); this.last = performance.now(); this.acc = 0; this.n = 0; this.timer = setInterval(() => this.loop(), 25);
  }
  hello(t) { const p = this.p[t]; p.ws.room = this; p.ws.team = t; p.gone = 0; send(p.ws, { k: 'start', team: t, mapa: MAPAS.indexOf(this.S.M), names: this.p.map(p => p.u.nome) }); }
  rejoin(ws) { const t = this.p.findIndex(p => p.u.id === ws.user.id), old = this.p[t].ws; this.p[t].ws = ws; if (old && old !== ws) { old.room = null; old.close(); } this.hello(t); send(this.p[1 - t].ws, { k: 'info', t: ws.user.nome + ' voltou à partida' }); }
  left(ws) { const p = this.p[ws.team]; if (p.ws !== ws || this.S.over) return; p.ws = null; p.gone = Date.now(); this.S.release(ws.team); send(this.p[1 - ws.team].ws, { k: 'info', t: p.u.nome + ' caiu. Tem 45 segundos para voltar.' }); }
  loop() {
    const now = performance.now(); this.acc = Math.min(this.acc + (now - this.last) / 1000, .25); this.last = now;
    while (this.acc >= .05) { this.acc -= .05; this.S.step(.05); this.n++;
      this.p.forEach((p, t) => { if (p.gone && Date.now() - p.gone > 45e3 && !this.S.over) { this.S.over = { win: 1 - t }; this.motivo = 'abandono'; } });
      if (this.n % 2 === 0 || this.S.over) { this.p.forEach((p, t) => send(p.ws, { k: 'snap', s: this.S.snap(t) })); this.S.ev = []; } if (this.S.over) return this.end(); }
  }
  end() {
    clearInterval(this.timer); const w = this.S.over.win, S = this.S; for (const p of this.p) { playing.delete(p.u.id); if (p.ws) p.ws.room = null; }
    try { db.partida({ vencedor: this.p[w].u.id, perdedor: this.p[1 - w].u.id, segundos: S.time | 0, mapa: S.M.id, faccoes: [S.raca[w], S.raca[1 - w]], abates: [S.stats[w].k, S.stats[1 - w].k], motivo: this.motivo || 'base destruída' }); } catch (e) { console.error('Partida não gravada:', e.message); }
  }
}
const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
server.on('upgrade', (req, sock, head) => {
  const user = req.url === '/ws' && sameOrigin(req) && userOf(req); if (!user) { sock.write('HTTP/1.1 401 Unauthorized\r\n\r\n'); return sock.destroy(); }
  wss.handleUpgrade(req, sock, head, ws => { ws.user = user; ws.alive = true; ws.quota = 90; wss.emit('connection', ws); });
});
const unqueue = ws => { for (const [c, w] of waiting) if (w === ws) waiting.delete(c); };
wss.on('connection', ws => {
  ws.on('pong', () => ws.alive = true); ws.on('error', () => {});
  ws.on('message', d => {
    if (--ws.quota < 0) return; let c; try { c = JSON.parse(d); } catch { return; } if (!c || typeof c !== 'object') return;
    if (c.k === 'queue') {
      if (ws.room) return; const cur = playing.get(ws.user.id); if (cur) return cur.rejoin(ws);
      ws.mapa = Number.isInteger(c.mapa) && MAPAS[c.mapa] ? c.mapa : 0; /* vale o mapa de quem criou a sala */ const code = String(c.code || '').slice(0, 12).toLowerCase(), o = waiting.get(code); unqueue(ws);
      if (o && o !== ws && o.readyState === 1 && o.user.id !== ws.user.id) { unqueue(o); new Room(o, ws); } else { waiting.set(code, ws); send(ws, { k: 'wait' }); }
    } else if (ws.room) ws.room.S.cmd(ws.team, c);
  });
  ws.on('close', () => { unqueue(ws); if (ws.room) ws.room.left(ws); });
});
setInterval(() => { for (const w of wss.clients) w.quota = 90; }, 1000).unref(); // até 90 mensagens por segundo
setInterval(() => { for (const w of wss.clients) { if (!w.alive) { w.terminate(); continue; } w.alive = false; w.ping(); } }, 15e3).unref();
server.listen(PORT, () => console.log(`Frente Viva em http://localhost:${PORT}`));

// Encerramento limpo em novos deploys
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { for (const w of wss.clients) w.close(1012); server.close(); setTimeout(() => { db.fecha(); process.exit(0); }, 400); });
