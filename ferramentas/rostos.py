"""Prepara os rostos dos humanos: grava modelos/rostos.bin, que ferramentas/assa.js funde às figuras.

A forma vem da malha-base e dos alvos do MakeHuman (dados CC0, https://github.com/makehumancommunity/makehuman).
A pele é pintada aqui, ponto a ponto: tom, sangue nas bochechas e no nariz, lábios, sobrancelhas, barba e olhos.
Só é preciso rodar de novo ao mudar um rosto. Requer numpy e internet. Uso:

    python ferramentas/rostos.py PASTA_TEMPORARIA        (os arquivos baixados ficam nela)
"""
import json, os, struct, sys, urllib.request, zlib
import numpy as np

RAIZ = 'https://raw.githubusercontent.com/makehumancommunity/makehuman/master/makehuman/data/'
AQUI = os.path.dirname(os.path.abspath(__file__))
PASTA = sys.argv[1] if len(sys.argv) > 1 else '.'

# macro: mistura dos alvos principais; feitio: ajustes finos; pele em sRGB; barba e sobrancelha de 0 a 1
ROSTOS = {
    'soldado': dict(macro={'caucasian-male-young': .6, 'african-male-young': .4}, idade=.25, feitio={'chin/chin-width-incr': .5, 'head/head-square': .4, 'nose/nose-hump-incr': .4, 'eyebrows/eyebrows-angle-down': .5},
                    pele=(176, 124, 92), pelo=(38, 27, 20), barba=.55, sobra=.95, iris=(82, 58, 34)),
    'medico': dict(macro={'african-male-young': 1}, idade=.45, feitio={'head/head-oval': .5, 'mouth/mouth-angles-up': .25}, pele=(104, 67, 47), pelo=(30, 25, 24), barba=.35, sobra=.85, iris=(56, 36, 22)),
    'guardiao': dict(macro={'caucasian-male-young': 1}, idade=.7, feitio={'head/head-rectangular': .6, 'chin/chin-prominent-incr': .6, 'nose/nose-scale-horiz-incr': .5, 'eyebrows/eyebrows-angle-down': .6},
                     pele=(190, 140, 112), pelo=(96, 84, 74), barba=1, sobra=1, iris=(84, 100, 104)),
    'atirador': dict(macro={'asian-female-young': .8, 'caucasian-female-young': .2}, idade=.12, feitio={'head/head-oval': .5, 'eyebrows/eyebrows-angle-down': .35}, pele=(206, 158, 128), pelo=(24, 19, 18), barba=0, sobra=.8, iris=(52, 33, 22)),
    'granadeiro': dict(macro={'african-female-young': .55, 'caucasian-female-young': .45}, idade=.3, feitio={'head/head-round': .35, 'mouth/mouth-angles-up': .4, 'cheek/l-cheek-bones-incr': .4, 'cheek/r-cheek-bones-incr': .4},
                       pele=(140, 92, 66), pelo=(34, 22, 18), barba=0, sobra=.9, iris=(88, 60, 30)),
}


def arquivo(nome):
    p = os.path.join(PASTA, nome.replace('/', '_'))
    if not os.path.exists(p):
        os.makedirs(PASTA, exist_ok=True)
        with urllib.request.urlopen(urllib.request.Request(RAIZ + nome, headers={'User-Agent': 'curl/8'}), timeout=60) as r, open(p, 'wb') as f:
            f.write(r.read())
    return p


def le_base():
    v, grupos, g = [], {}, None
    with open(arquivo('3dobjs/base.obj'), encoding='utf-8') as f:
        for l in f:
            if l.startswith('v '):
                v.append([float(x) for x in l.split()[1:4]])
            elif l.startswith('g '):
                g = grupos.setdefault(l[2:].strip(), [])
            elif l.startswith('f '):
                q = [int(p.split('/')[0]) - 1 for p in l.split()[1:]]
                g.append(q if len(q) == 4 else q + q[-1:])
    return np.array(v), {k: np.array(q) for k, q in grupos.items()}


def alvo(nome, n):
    d = np.zeros((n, 3))
    with open(arquivo('targets/' + nome + '.target'), encoding='utf-8') as f:
        for l in f:
            p = l.split()
            if len(p) == 4 and p[0] != '#':
                d[int(p[0])] = [float(x) for x in p[1:]]
    return d


def divide(v, q, at):
    """Um passo de Catmull-Clark; at são canais que acompanham os vértices."""
    n = len(v)
    X = np.concatenate([v, at], 1)
    centro = X[q].mean(1)
    a = np.concatenate([np.sort(np.stack([q[:, i], q[:, (i + 1) % 4]], 1), 1) for i in range(4)])
    f = np.tile(np.arange(len(q)), 4)
    ar, inv, cont = np.unique(a, axis=0, return_inverse=True, return_counts=True)
    inv = inv.reshape(-1)
    soma = np.zeros((len(ar), X.shape[1]))
    np.add.at(soma, inv, centro[f])
    meio = X[ar].mean(1)
    dentro = cont == 2
    pa = np.where(dentro[:, None], (meio * 2 + soma) / 4, meio)
    # vértices antigos
    F, nf = np.zeros_like(X), np.zeros(n)
    for i in range(4):
        np.add.at(F, q[:, i], centro)
        np.add.at(nf, q[:, i], 1)
    R, ne, borda = np.zeros_like(X), np.zeros(n), np.zeros(n, bool)
    for i in range(2):
        np.add.at(R, ar[:, i], meio)
        np.add.at(ne, ar[:, i], 1)
        borda[ar[~dentro][:, i]] = True
    k = np.maximum(nf, 1)[:, None]
    novo = (F / k + 2 * R / np.maximum(ne, 1)[:, None] + (k - 3) * X) / k
    B, nb = np.zeros_like(X), np.zeros(n)
    for i in range(2):
        np.add.at(B, ar[~dentro][:, i], meio[~dentro])
        np.add.at(nb, ar[~dentro][:, i], 1)
    novo[borda] = (B[borda] / np.maximum(nb[borda], 1)[:, None] + X[borda]) / 2
    e = inv.reshape(4, -1) + n
    c = np.arange(len(q)) + n + len(ar)
    qs = np.concatenate([np.stack([q[:, i], e[i], c, e[(i + 3) % 4]], 1) for i in range(4)])
    T = np.concatenate([novo, pa, centro])
    return T[:, :3], qs, T[:, 3:]


def ruido(p, s, semente):
    """Ruído suave em 3D, de -1 a 1."""
    r = np.random.default_rng(semente)
    t = r.uniform(-1, 1, 4096)
    a = np.floor(p * s).astype(int)
    f = p * s - a
    f = f * f * (3 - 2 * f)
    o = 0
    for i in range(8):
        d = np.array([i & 1, i >> 1 & 1, i >> 2])
        c = a + d
        o = o + t[(c[:, 0] * 127 + c[:, 1] * 1031 + c[:, 2] * 2203) & 4095] * np.prod(np.where(d, f, 1 - f), 1)
    return o


sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def main():
    V0, G = le_base()
    n = len(V0)
    peso = lambda *l: (lambda d: d / d.max())(sum(np.linalg.norm(alvo(a, n), axis=1) for a in l))  # onde um alvo mexe diz que parte do rosto é
    labio = peso('mouth/mouth-lowerlip-volume-incr', 'mouth/mouth-upperlip-volume-incr')
    sobra = peso('eyebrows/eyebrows-trans-forward')
    nariz = peso('nose/nose-point-up', 'nose/nose-nostrils-width-incr')
    boche = peso('cheek/l-cheek-volume-incr', 'cheek/r-cheek-volume-incr')
    orelha = peso('ears/l-ear-scale-incr', 'ears/r-ear-scale-incr')
    olheira = peso('eyes/l-eye-bag-incr', 'eyes/r-eye-bag-incr')
    canais = np.stack([labio, sobra, nariz, boche, orelha, olheira], 1)
    junta = lambda v, g: v[np.unique(G[g])].mean(0)
    corpo, saida, indice, nomes = G['body'], [], None, []
    corte = None
    for quem, D in ROSTOS.items():
        v = V0.copy()
        for nome, w in D['macro'].items():
            v += alvo('macrodetails/' + nome, n) * w * (1 - D['idade'])
            v += alvo('macrodetails/' + nome.replace('young', 'old'), n) * w * D['idade']
        sexo = 'female' if 'female' in next(iter(D['macro'])) else 'male'
        v += alvo(f'macrodetails/universal-{sexo}-young-averagemuscle-averageweight', n)
        for nome, w in D['feitio'].items():
            v += alvo(nome, n) * w
        oe, od = junta(v, 'joint-l-eye'), junta(v, 'joint-r-eye')
        raio = np.ptp(v[np.unique(G['helper-l-eye'])], 0).max() / 2
        meio = (oe + od) / 2
        if corte is None:  # mesma malha para todos: rosto, orelhas e a frente do pescoço
            c0 = v[corpo].mean(1) - meio
            corte = corpo[(c0[:, 1] > -1.75) & (c0[:, 2] > -1.05) & (np.abs(c0[:, 0]) < .95)]
            usados, volta = np.unique(corte, return_inverse=True)
            corte = volta.reshape(corte.shape)
        p, q, a = v[usados] - meio, corte, canais[usados]
        for _ in range(2):
            p, q, a = divide(p, q, a)
        lab, sob, nar, boc, ore, olh = np.clip(a, 0, 1).T
        x, y, z = p.T
        pele, pelo = np.array(D['pele'], float), np.array(D['pelo'], float)
        esc = pele.mean() / 170
        c = np.tile(pele, (len(p), 1))
        c *= (1 + .07 * ruido(p, 2.2, 1) + .045 * ruido(p, 7, 2) + .03 * ruido(p, 24, 3))[:, None]
        sangue = np.clip(.55 * nar + .5 * boc + .7 * ore, 0, 1) * (.75 + .25 * ruido(p, 5, 4))
        c += sangue[:, None] * np.array([8, -17, -13]) * esc
        c += (sm(.3, 1, olh) * .8)[:, None] * np.array([-22, -24, -14]) * esc
        c += (sm(.25, .9, y) * .5)[:, None] * np.array([8, 5, -2]) * esc  # testa mais queimada de sol
        # lábios
        L = sm(.30, .62, lab)[:, None]
        cl = pele * np.array([.86, .70, .69]) + np.array([4, 0, 2])
        c = c * (1 - L) + cl * L * (1 + .06 * ruido(p, 30, 5))[:, None]
        # sobrancelhas: faixa arqueada acima de cada olho, com fios
        for o in (oe - meio, od - meio):
            dx, dy = (x - o[0]) * np.sign(o[0]), y - o[1]
            arco = .15 + .035 * np.cos((dx - .05) * 6) - .035 * sm(.1, .26, dx)
            larg = .042 * (1 - .6 * sm(.0, .26, dx))
            fio = ruido(np.stack([x * 1 + y * .9, y * .35, z * 0], 1), 42, 6)
            S = np.exp(-((dy - arco) / larg) ** 2 * 1.3) * sm(-.21, -.12, dx) * (1 - sm(.2, .29, dx)) * (z > .15)
            S = np.clip(S * (1.05 + .5 * fio), 0, 1) * D['sobra']
            c = c * (1 - S[:, None]) + pelo * S[:, None]
            d = np.sqrt((dx * .8) ** 2 + (dy * 1.25) ** 2)  # pálpebra e cílios
            P = (1 - sm(.17, .36, d)) * .35
            c *= (1 - P * .55)[:, None]
        # barba: queixo, maxilar e bigode, com falhas
        if D['barba']:
            b = sm(-.42, -.72, y) * sm(-.55, .05, z) + sm(.3, .12, np.abs(x)) * sm(-.44, -.52, y) * sm(-.72, -.6, y) * (z > 0)
            b = np.clip(b, 0, 1) * (1 - sm(-1.35, -1.6, y)) * (1 - L[:, 0]) * (1 - .6 * nar)
            b *= np.clip(.8 + .35 * ruido(p * [1, .5, 1], 60, 7) + .12 * ruido(p, 6, 8), 0, 1) * (.18 + .74 * D['barba'])
            b = np.clip(b, 0, .93)[:, None]
            c = c * (1 - b) + pelo * b
            nn = p / np.linalg.norm(p - [0, 0, -.4], axis=1)[:, None]
            p = p + nn * b * (.03 + .02 * ruido(p * [1, .4, 1], 45, 9)[:, None]) * (D['barba'] > .8)
        classe = np.zeros(len(p), np.uint8)
        # olhos: esfera com esclera, íris raiada, pupila e um pouco de sombra da pálpebra
        N, M = 26, 20
        th, ph = np.meshgrid(np.linspace(0, np.pi * .62, M), np.linspace(0, 2 * np.pi, N, endpoint=False), indexing='ij')
        ex = np.stack([np.sin(th) * np.cos(ph), np.sin(th) * np.sin(ph), np.cos(th)], -1).reshape(-1, 3)
        qe = np.array([[i * N + j, (i + 1) * N + j, (i + 1) * N + (j + 1) % N, i * N + (j + 1) % N] for i in range(M - 1) for j in range(N)])
        t, f = th.reshape(-1), ph.reshape(-1)
        iris = np.array(D['iris'], float)
        ce = np.tile(np.array([212., 200, 190]), (len(ex), 1)) - (sm(.6, 1.3, t) * 45)[:, None] * [.3, 1, 1]
        ce = np.where((t < .50)[:, None], iris * (.75 + .5 * np.abs(np.sin(f * 9)))[:, None], ce)
        ce = np.where(((t > .43) & (t < .52))[:, None], iris * .35, ce)
        ce = np.where((t < .20)[:, None], 8, ce)
        ce *= (1 - .45 * sm(.25, .9, ex[:, 1]))[:, None]
        for o in (oe - meio, od - meio):
            q = np.concatenate([q, qe + len(p)])
            p = np.concatenate([p, ex * raio * .985 + o])
            c = np.concatenate([c, ce])
            classe = np.concatenate([classe, np.ones(len(ex), np.uint8)])
        # do jeito do jogo: metros, olhando para -z, olhos na origem
        p = np.stack([-p[:, 0], p[:, 1], -p[:, 2]], 1) * .1
        if indice is None:
            indice = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]).astype('<u4')
        saida += [np.round(p * 1e5).astype('<i2').tobytes(), np.clip(c, 0, 255).astype(np.uint8).tobytes(), classe.tobytes()]
        nomes.append(quem)
        print(quem, len(p), 'pontos', len(indice), 'triângulos', p.min(0).round(3), p.max(0).round(3))
    cab = json.dumps({'nomes': nomes, 'nv': len(p), 'ni': indice.size}).encode()
    with open(os.path.join(AQUI, '..', 'modelos', 'rostos.bin'), 'wb') as f:
        f.write(zlib.compress(struct.pack('<I', len(cab)) + cab + indice.tobytes() + b''.join(saida), 9))


main()
