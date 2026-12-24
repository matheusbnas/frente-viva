/* Frente Viva: banco de dados. SQLite num arquivo só, com migrações numeradas, transações e cópia de segurança diária.
   Todo acesso a dados passa por aqui: se um dia o jogo precisar de Postgres, é este arquivo que muda. */
const fs = require('fs'), path = require('path'), { DatabaseSync } = require('node:sqlite');

// Cada item leva o banco de uma versão para a seguinte. Nunca edite um item já publicado: acrescente outro no fim.
const MIGRACOES = [
  // 1: tabelas da primeira versão do jogo
  `CREATE TABLE IF NOT EXISTS usuarios(id INTEGER PRIMARY KEY, nome TEXT UNIQUE COLLATE NOCASE NOT NULL, hash TEXT NOT NULL, v INT DEFAULT 0, d INT DEFAULT 0, criado TEXT DEFAULT CURRENT_TIMESTAMP);
   CREATE TABLE IF NOT EXISTS sessoes(token TEXT PRIMARY KEY, uid INT NOT NULL, expira INT NOT NULL);
   CREATE TABLE IF NOT EXISTS partidas(id INTEGER PRIMARY KEY, vencedor INT, perdedor INT, segundos INT, em TEXT DEFAULT CURRENT_TIMESTAMP);`,
  // 2: detalhes da partida, progresso nas missões e preferências por conta
  `ALTER TABLE usuarios ADD COLUMN visto TEXT;
   ALTER TABLE partidas ADD COLUMN mapa TEXT; ALTER TABLE partidas ADD COLUMN faccao_v INT; ALTER TABLE partidas ADD COLUMN faccao_p INT;
   ALTER TABLE partidas ADD COLUMN abates_v INT; ALTER TABLE partidas ADD COLUMN abates_p INT; ALTER TABLE partidas ADD COLUMN motivo TEXT;
   CREATE TABLE missoes(uid INT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE, missao INT NOT NULL, vezes INT NOT NULL DEFAULT 1, melhor INT, em TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(uid, missao)) WITHOUT ROWID;
   CREATE TABLE preferencias(uid INTEGER PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE, dados TEXT NOT NULL, em TEXT DEFAULT CURRENT_TIMESTAMP);
   CREATE INDEX partidas_v ON partidas(vencedor, id); CREATE INDEX partidas_p ON partidas(perdedor, id);
   CREATE INDEX sessoes_uid ON sessoes(uid); CREATE INDEX sessoes_expira ON sessoes(expira); CREATE INDEX usuarios_ranking ON usuarios(v DESC, d);`
];

function abre(arquivo, { copias = path.join(path.dirname(arquivo), 'copias'), guarda = 7, avisa = console.log } = {}) {
  const db = new DatabaseSync(arquivo); db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=4000;');
  const preparados = new Map(), q = s => { let p = preparados.get(s); if (!p) preparados.set(s, p = db.prepare(s)); return p; };
  const tudo = faz => { db.exec('BEGIN IMMEDIATE'); try { const r = faz(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } }; // ou grava tudo, ou nada

  // Cópia íntegra com o jogo rodando. Escreve num nome provisório e só então troca, para nunca deixar uma cópia pela metade.
  function copia(nome) {
    fs.mkdirSync(copias, { recursive: true }); const fim = path.join(copias, nome + '.db'), tmp = fim + '.parcial'; fs.rmSync(tmp, { force: true }); db.prepare('VACUUM INTO ?').run(tmp); fs.renameSync(tmp, fim);
    const velhas = fs.readdirSync(copias).filter(f => /^dia-\d{4}-\d\d-\d\d\.db$/.test(f)).sort().slice(0, -guarda); for (const f of velhas) fs.rmSync(path.join(copias, f)); return fim;
  }
  const diaria = () => { const n = 'dia-' + new Date().toISOString().slice(0, 10); if (!fs.existsSync(path.join(copias, n + '.db'))) try { copia(n); } catch (e) { avisa('Cópia de segurança falhou: ' + e.message); } };

  const versao = db.prepare('PRAGMA user_version').get().user_version, usado = db.prepare("SELECT count(*) n FROM sqlite_master WHERE type='table'").get().n > 0;
  if (versao > MIGRACOES.length) { db.close(); throw new Error(`Banco na versão ${versao}, mais nova que este programa (${MIGRACOES.length}). Atualize o jogo.`); }
  if (versao < MIGRACOES.length) { if (usado) copia('antes-da-versao-' + MIGRACOES.length); for (let i = versao; i < MIGRACOES.length; i++) tudo(() => { db.exec(MIGRACOES[i]); db.exec('PRAGMA user_version=' + (i + 1)); }); if (usado) avisa(`Banco atualizado da versão ${versao} para a ${MIGRACOES.length}. A cópia anterior está em ${copias}.`); }
  diaria(); const relogio = setInterval(() => { diaria(); q('DELETE FROM sessoes WHERE expira<?').run(Date.now()); }, 36e5); relogio.unref();

  return {
    versao: MIGRACOES.length, copia,
    fecha() { clearInterval(relogio); db.close(); },
    // Contas e sessões
    cria: (nome, hash) => Number(q('INSERT INTO usuarios(nome,hash) VALUES(?,?)').run(nome, hash).lastInsertRowid),
    porNome: nome => q('SELECT id,hash FROM usuarios WHERE nome=?').get(nome),
    senha: uid => q('SELECT hash FROM usuarios WHERE id=?').get(uid)?.hash,
    entra(token, uid, dias) { tudo(() => { q('INSERT INTO sessoes VALUES(?,?,?)').run(token, uid, Date.now() + dias * 864e5); q('UPDATE usuarios SET visto=CURRENT_TIMESTAMP WHERE id=?').run(uid); }); },
    quem: token => q('SELECT u.id,u.nome,u.v,u.d FROM sessoes s JOIN usuarios u ON u.id=s.uid WHERE s.token=? AND s.expira>?').get(token, Date.now()),
    sai: token => q('DELETE FROM sessoes WHERE token=?').run(token),
    trocaSenha(uid, hash, fica) { tudo(() => { q('UPDATE usuarios SET hash=? WHERE id=?').run(hash, uid); q('DELETE FROM sessoes WHERE uid=? AND token<>?').run(uid, fica); }); }, // derruba os outros aparelhos
    // Apaga a conta e tudo o que é dela. As partidas ficam sem nome, porque também são do adversário.
    apaga(uid) { tudo(() => { q('DELETE FROM sessoes WHERE uid=?').run(uid); q('UPDATE partidas SET vencedor=NULL WHERE vencedor=?').run(uid); q('UPDATE partidas SET perdedor=NULL WHERE perdedor=?').run(uid); q('DELETE FROM usuarios WHERE id=?').run(uid); }); },
    // Partidas
    ranking: (n = 5) => q('SELECT nome,v FROM usuarios WHERE v>0 ORDER BY v DESC, d ASC LIMIT ?').all(n),
    partida({ vencedor, perdedor, segundos, mapa, faccoes, abates, motivo }) {
      tudo(() => { q('UPDATE usuarios SET v=v+1 WHERE id=?').run(vencedor); q('UPDATE usuarios SET d=d+1 WHERE id=?').run(perdedor);
        q('INSERT INTO partidas(vencedor,perdedor,segundos,mapa,faccao_v,faccao_p,abates_v,abates_p,motivo) VALUES(?,?,?,?,?,?,?,?,?)').run(vencedor, perdedor, segundos, mapa, ...faccoes, ...abates, motivo); });
    },
    historico: (uid, n = 8) => q(`SELECT p.vencedor=?1 AS ganhou, coalesce(o.nome,'conta apagada') AS contra, p.segundos, p.mapa, p.motivo, CASE WHEN p.vencedor=?1 THEN p.abates_v ELSE p.abates_p END AS abates, p.em
      FROM (SELECT * FROM partidas WHERE vencedor=?1 UNION ALL SELECT * FROM partidas WHERE perdedor=?1) p LEFT JOIN usuarios o ON o.id=CASE WHEN p.vencedor=?1 THEN p.perdedor ELSE p.vencedor END ORDER BY p.id DESC LIMIT ?2`).all(uid, n),
    // Progresso e preferências
    missoes: uid => q('SELECT missao,vezes,melhor FROM missoes WHERE uid=? ORDER BY missao').all(uid),
    concluiu(uid, missao, segundos) { q(`INSERT INTO missoes(uid,missao,melhor) VALUES(?,?,?) ON CONFLICT(uid,missao) DO UPDATE SET vezes=vezes+1, melhor=min(coalesce(melhor,excluded.melhor),coalesce(excluded.melhor,melhor)), em=CURRENT_TIMESTAMP`).run(uid, missao, segundos); },
    junta(uid, lista) { tudo(() => { for (const m of lista) q('INSERT OR IGNORE INTO missoes(uid,missao) VALUES(?,?)').run(uid, m); }); }, // o que foi concluído antes de entrar na conta
    preferencias: uid => { const r = q('SELECT dados FROM preferencias WHERE uid=?').get(uid); return r ? JSON.parse(r.dados) : null; },
    prefere(uid, dados) { q('INSERT INTO preferencias(uid,dados) VALUES(?,?) ON CONFLICT(uid) DO UPDATE SET dados=excluded.dados, em=CURRENT_TIMESTAMP').run(uid, JSON.stringify(dados)); }
  };
}
module.exports = { abre, MIGRACOES };
