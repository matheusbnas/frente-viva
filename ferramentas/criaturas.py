"""Vozes de monstro, usadas por vozes.py. Falam português, mas não soam como gente.

Cada fala vira várias gargantas ao mesmo tempo (camadas mais graves e mais agudas da mesma frase) e parte do som
é trocada: pedra raspando no Basalto, sopro rouco no Micélio, coro no caso da Auréola.
"""
import zlib
import numpy as np

TAXA, N, H = 44100, 1024, 256
JAN = np.hanning(N + 1)[:-1]


def semente(s):
    return np.random.default_rng(zlib.crc32(s.encode()))


def stft(x):
    x = np.pad(x, (N, N))
    return np.array([np.fft.rfft(x[i:i + N] * JAN) for i in range(0, len(x) - N, H)])


def istft(S, n):
    y = np.zeros(len(S) * H + N + H)
    for i, q in enumerate(np.fft.irfft(S, N)):
        y[i * H:i * H + N] += q * JAN
    return y[N:N + n] / 1.5


def alisa(M, k):
    nucleo = np.hanning(k + 2)[1:-1]
    return np.array([np.convolve(m, nucleo / nucleo.sum(), 'same') for m in M])


def molda(fala, fonte, forma):
    """A boca de `fala` molda o som de `fonte`. forma < 1: garganta maior que a de uma pessoa."""
    A, B = stft(fala), stft(fonte)
    n = min(len(A), len(B))
    env, f = alisa(np.abs(A[:n]), 9), np.arange(N // 2 + 1)
    env = np.array([np.interp(f / forma, f, e) for e in env])
    return istft(B[:n] / (alisa(np.abs(B[:n]), 25) + 1e-3) * env, len(fala))


def volume(x, ms=25):
    k = int(TAXA * ms / 1000)
    return np.sqrt(np.convolve(x ** 2, np.ones(k) / k, 'same') + 1e-12)


def lento(r, n, passo, a, b):
    """Curva aleatória suave entre a e b, com um ponto a cada `passo` segundos."""
    m = int(n / TAXA / passo) + 3
    return np.interp(np.arange(n) / TAXA / passo, np.arange(m), r.uniform(a, b, m))


def pulsos(r, f0, irregular):
    """Trem de pulsos: a frequência vem da curva f0 e cada pulso falha um pouco."""
    fase = np.cumsum(f0) / TAXA
    onde = np.flatnonzero(np.diff(np.floor(fase + irregular * np.interp(fase, np.arange(int(fase[-1]) + 3), r.uniform(-.5, .5, int(fase[-1]) + 3)))) > 0)
    y = np.zeros(len(f0))
    y[onde] = r.uniform(1 - irregular, 1, len(onde))
    return y


def soma_ecos(x, ecos):
    y = np.zeros(len(x) + int(TAXA * max(t for t, _ in ecos)))
    y[:len(x)] = x
    for t, g in ecos:
        i = int(t * TAXA)
        y[i:i + len(x)] += x * g
    return y


def mistura(fala, camadas):
    """Soma camadas, cada uma no volume pedido em relação à fala original."""
    ref = np.std(fala)
    y = np.zeros(len(fala))
    for x, g in camadas:
        x = np.asarray(x)[:len(y)]
        y[:len(x)] += x / (np.std(x) + 1e-9) * ref * g
    return y


def clareia(x):
    """Tira o grave que só embola e realça a faixa das consoantes, para a frase continuar clara."""
    f = np.fft.rfftfreq(len(x), 1 / TAXA)
    ganho = 1 / (1 + (95 / np.maximum(f, 1)) ** 4) * (1 + 2.4 / (1 + (900 / np.maximum(f, 1)) ** 3))
    return np.fft.irfft(np.fft.rfft(x) * ganho, len(x))


def aspera(x, r, a, b, k):
    """Rouquidão: o volume treme depressa e de forma irregular, entre a e b vezes por segundo."""
    return x * (1 - k + k * (.5 + .5 * np.sin(6.283 * np.cumsum(lento(r, len(x), .07, a, b)) / TAXA)))


def basalto(fala, tom, r, altura):
    n = len(fala)
    grave = altura(fala, .74 * tom ** .5)
    raspa = molda(grave, pulsos(r, 52 * tom * lento(r, n, .16, .85, 1.2), .3) * 9 + r.normal(0, .6, n), .95)
    y = mistura(fala, [(grave, 1), (altura(fala, .56 * tom ** .5), .35), (raspa, .4)])
    y = aspera(y, r, 24, 36, .25)
    return soma_ecos(clareia(y), [(.041, .22), (.083, .14)])


def aureola(fala, tom, r, altura, garganta=1):  # garganta < 1: voz mais grossa
    fala = altura(fala, garganta)
    n, t = len(fala), np.arange(len(fala)) / TAXA
    coro = sum(g * np.sin(6.283 * 140 * tom * k * t + .6 * np.sin(6.283 * 4.5 * t + k)) for k, g in ((1, 1), (1.5, .8), (2, .8), (3, .7), (4, .6), (6, .5), (8, .45), (12, .4), (16, .3), (24, .25)))
    y = mistura(fala, [(altura(fala, .9 * tom ** .3), 1), (altura(fala, .64 * tom ** .3), .35), (altura(fala, 1.3), .22), (molda(fala, coro + r.normal(0, .2, n), 1), .35)])
    return soma_ecos(clareia(y), [(.031, .3), (.12, .2), (.21, .15), (.34, .1), (.5, .06)])


def micelio(fala, tom, r, altura, garganta=1):
    fala = altura(fala, garganta)
    n = len(fala)
    meio = altura(fala, .8 * tom ** .7)
    sopro = molda(meio, r.normal(0, 1, n), 1)
    ronco = molda(meio, pulsos(r, 58 * tom * lento(r, n, .06, .75, 1.3), .5) * 9, .9)
    y = mistura(fala, [(aspera(meio, r, 38, 62, .55), 1), (altura(fala, .55 * tom ** .7), .35), (altura(fala, 1.35 * tom ** .5), .25), (sopro, .5), (ronco, .35)])
    return soma_ecos(clareia(y), [(.019, .25), (.037, .15)])
