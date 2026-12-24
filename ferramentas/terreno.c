/* Frente Viva: gerador de terreno em C, compilado para WebAssembly (public/terreno.wasm).
   Faz o que seria lento em JavaScript: erosão por gotas de chuva, normais, sombra de contato e a luz que a lava joga em volta.
   Compilar: python ferramentas/terreno.py
   Duas grades: "fora" (montanhas em volta, malha grossa) e "dentro" (campo de batalha, 27 cm por ponto). */
#define EXP(n) __attribute__((export_name(#n)))
#define N 1024 /* dentro: cobre de -ED a ED */
#define F 512  /* fora: cobre de -EF a EF */
#define LL 128 /* grade grossa da luz da lava */
static const float ED = 140, EF = 390, HALF = 130;
typedef unsigned char u8; typedef unsigned int u32;

static float hd[N * N], ha[N * N], tmp[N * N], tmp2[N * N], hf[F * F], fluxo[N * N], fluxoF[F * F], luz[LL * LL], rioG[256 * 256];
static u8 mapaA[N * N * 4], mapaB[N * N * 4]; /* A: umidade, calor, profundidade, sulcos. B: normal x, normal z, sombra de contato, luz da lava */
/* Entrada, escrita pelo JavaScript: [rochas][lagos][lava][rio] em trios ou pares, com as contagens em p[] */
static float in[8192]; static float p[32];
EXP(entrada) float *entrada(void) { return in; } EXP(param) float *param(void) { return p; }
EXP(altDentro) float *altDentro(void) { return hd; } EXP(altFora) float *altFora(void) { return hf; }
EXP(pixA) u8 *pixA(void) { return mapaA; } EXP(pixB) u8 *pixB(void) { return mapaB; }

static inline float sq(float x) { return __builtin_sqrtf(x); } static inline float fl(float x) { return __builtin_floorf(x); } static inline float ab(float x) { return __builtin_fabsf(x); }
static inline float mn(float a, float b) { return a < b ? a : b; } static inline float mx(float a, float b) { return a > b ? a : b; } static inline float cl(float v, float a, float b) { return mn(mx(v, a), b); }
static inline float sm(float a, float b, float x) { float t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
static u32 sem = 1; static inline float rnd(void) { sem ^= sem << 13; sem ^= sem >> 17; sem ^= sem << 5; return (sem >> 8) / 16777216.f; }
static inline float hash(int x, int y) { u32 h = (u32)x * 374761393u ^ (u32)y * 668265263u; h = (h ^ h >> 13) * 1274126177u; return ((h ^ h >> 16) & 0xffffff) / 16777216.f; }
static float ruido(float x, float y) { float a = fl(x), b = fl(y), u = x - a, v = y - b; int i = (int)a, j = (int)b; u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10); float k = hash(i, j), l = hash(i, j + 1); k += (hash(i + 1, j) - k) * u; l += (hash(i + 1, j + 1) - l) * u; return k + (l - k) * v; }
/* Ruído de gradiente, girado: as cristas não ficam presas à grade */
static inline float gr(int i, int j, float x, float y) { float a = hash(i, j) * 6.2831853f - 3.1415927f, b = a + 1.5707963f; if (b > 3.1415927f) b -= 6.2831853f; float s = 1.2732395f * a - .40528473f * a * ab(a), c = 1.2732395f * b - .40528473f * b * ab(b); return c * x + s * y; }
static float grad(float x, float y) { float a = fl(x), b = fl(y), u = x - a, v = y - b; int i = (int)a, j = (int)b; float p = u * u * u * (u * (u * 6 - 15) + 10), q = v * v * v * (v * (v * 6 - 15) + 10), k = gr(i, j, u, v), l = gr(i, j + 1, u, v - 1); k += (gr(i + 1, j, u - 1, v) - k) * p; l += (gr(i + 1, j + 1, u - 1, v - 1) - l) * p; return k + (l - k) * q; }
static float fbm(float x, float y, int o) { float s = 0, a = .5f, n = 0; for (; o--; a *= .5f) { s += a * ruido(x, y); n += a; float t = x * 1.62f + y * 1.2f + 7; y = y * 1.62f - x * 1.2f + 3; x = t; } return s / n; }
static float crista(float x, float y, int o) { float s = 0, a = .5f, n = 0, w = 1; for (; o--; a *= .5f) { float r = 1 - cl(ab(grad(x, y)) * 2.1f, 0, 1); r *= r * w; w = cl(r * 1.8f, 0, 1); s += a * r; n += a; float t = x * 1.62f + y * 1.2f + 11; y = y * 1.62f - x * 1.2f + 5; x = t; } return s / n; }

/* Erosão: cada gota desce a encosta, arranca terra onde acelera e larga onde freia. h fica em unidades de 0 a 1. */
static void chuva(float *h, float *fx, int n, int gotas, int vida, float forca) {
  enum { R = 2 }; static float pinc[(2 * R + 1) * (2 * R + 1)]; float tot = 0;
  for (int j = -R; j <= R; j++) for (int i = -R; i <= R; i++) { float w = mx(0, R + .5f - sq(i * i + j * j)); pinc[(j + R) * (2 * R + 1) + i + R] = w; tot += w; }
  for (int k = 0; k < (2 * R + 1) * (2 * R + 1); k++) pinc[k] /= tot;
  while (gotas--) {
    float x = R + 1 + rnd() * (n - 2 * R - 4), y = R + 1 + rnd() * (n - 2 * R - 4), dx = 0, dy = 0, v = 1, agua = 1, terra = 0;
    for (int t = 0; t < vida; t++) {
      int i = (int)x, j = (int)y, q = j * n + i; float u = x - i, w = y - j, a = h[q], b = h[q + 1], c = h[q + n], d = h[q + n + 1];
      float gx = (b - a) * (1 - w) + (d - c) * w, gy = (c - a) * (1 - u) + (d - b) * u, z = a * (1 - u) * (1 - w) + b * u * (1 - w) + c * (1 - u) * w + d * u * w;
      dx = dx * .06f - gx * .94f; dy = dy * .06f - gy * .94f; float l = sq(dx * dx + dy * dy); if (l < 1e-9f) break; dx /= l; dy /= l; x += dx; y += dy; fx[q] += agua;
      if (x < R + 1 || y < R + 1 || x >= n - R - 2 || y >= n - R - 2) break;
      int i2 = (int)x, j2 = (int)y, q2 = j2 * n + i2; float u2 = x - i2, w2 = y - j2, dz = (h[q2] * (1 - u2) + h[q2 + 1] * u2) * (1 - w2) + (h[q2 + n] * (1 - u2) + h[q2 + n + 1] * u2) * w2 - z;
      float cap = mx(-dz * v * agua * 4, .0004f);
      if (terra > cap || dz > 0) { float s = dz > 0 ? mn(dz, terra) : (terra - cap) * .3f; terra -= s; h[q] += s * (1 - u) * (1 - w); h[q + 1] += s * u * (1 - w); h[q + n] += s * (1 - u) * w; h[q + n + 1] += s * u * w; }
      else { float s = mn((cap - terra) * forca, -dz); terra += s; for (int b2 = -R, k = 0; b2 <= R; b2++) for (int a2 = -R; a2 <= R; a2++, k++) h[q + b2 * n + a2] -= s * pinc[k]; }
      v = sq(mx(0, v * v - dz * 4)); agua *= .985f;
    }
  }
}
/* Média em caixa, duas passadas: separa o relevo fino do grosso */
static void borra(const float *a, float *o, float *t, int n, int r) {
  for (int k = 0; k < 2; k++) { const float *s = k ? o : a;
    for (int j = 0; j < n; j++) { float c = 0; for (int i = -r; i <= r; i++) c += s[j * n + (i < 0 ? 0 : i)]; for (int i = 0; i < n; i++) { t[j * n + i] = c / (2 * r + 1); int e = i - r, d = i + r + 1; c += s[j * n + (d >= n ? n - 1 : d)] - s[j * n + (e < 0 ? 0 : e)]; } }
    for (int i = 0; i < n; i++) { float c = 0; for (int j = -r; j <= r; j++) c += t[(j < 0 ? 0 : j) * n + i]; for (int j = 0; j < n; j++) { o[j * n + i] = c / (2 * r + 1); int e = j - r, d = j + r + 1; c += t[(d >= n ? n - 1 : d) * n + i] - t[(e < 0 ? 0 : e) * n + i]; } } }
}
static int nRoc, nLag, nLav, nRio; static float *roc, *lag, *lav, *rio;
static float dRio(float x, float z) { float b = 1e9f; for (int i = 1; i < nRio; i++) { float ax = rio[i * 2 - 2], az = rio[i * 2 - 1], dx = rio[i * 2] - ax, dz = rio[i * 2 + 1] - az; float ex = x - ax, ez = z - az; if (ex * ex + ez * ez > 90 * 90) continue; float t = cl((ex * dx + ez * dz) / (dx * dx + dz * dz), 0, 1), px = ex - dx * t, pz = ez - dz * t, d = px * px + pz * pz; if (d < b) b = d; } return sq(b); }
/* p: 0 semente, 1 altura das montanhas, 2 relevo fino, 3 rio de lava, 4 largura da cheia, 5 cone de vulcão, 6 a 9 contagens, 10 e 11 base, 12 dunas */
static void le(void) { nRoc = p[6]; nLag = p[7]; nLav = p[8]; nRio = p[9]; roc = in; lag = roc + nRoc * 3; lav = lag + nLag * 3; rio = lav + nLav * 3; sem = 7919 + (u32)p[0] * 104729u; }
static void gradeRio(void) { for (int k = 0; k < 256 * 256; k++) rioG[k] = nRio ? dRio((k % 256) * (2 * ED / 255) - ED, (k / 256) * (2 * ED / 255) - ED) : 1e9f; }
static float dRioG(float x, float z) { float u = cl((x + ED) * (255 / (2 * ED)), 0, 254.99f), v = cl((z + ED) * (255 / (2 * ED)), 0, 254.99f); int i = (int)u, j = (int)v; u -= i; v -= j; float *h = rioG + j * 256 + i; return (h[0] * (1 - u) + h[1] * u) * (1 - v) + (h[256] * (1 - u) + h[257] * u) * v; }
static inline float perfil(float d, float fim) { return -2 + .95f * sm(2.2f, 5, d) + 1.05f * cl((d - 5) / (fim - 5), 0, 1); }

EXP(fora) void fora(void) {
  le(); float s = p[0] * 13.7f, c = 2 * EF / F;
  for (int j = 0; j < F; j++) for (int i = 0; i < F; i++) {
    float x = (i + .5f) * c - EF, z = (j + .5f) * c - EF, o = mx(ab(x), ab(z)) - HALF - 4 + (fbm(x * .03f + s, z * .03f, 3) - .5f) * 14, h = 0;
    if (o > 0) { float k = sm(0, 70, o); h = k * (crista(x * .0085f + s, z * .0085f + 40, 5) * .75f + fbm(x * .02f + 9, z * .02f + s, 4) * .35f - .06f) * p[1]; h = mx(h, 0) + k * fbm(x * .05f, z * .05f + s, 3) * 3; }
    if (p[5] > 0) { float dx = x + 235, dz = z + 235, d = sq(dx * dx + dz * dz) * (.92f + .2f * fbm(x * .02f, z * .02f, 3)); if (d < 170) { float q = 1 - d / 170, v = q * q * p[5]; if (d < 26) v = mn(v, p[5] * .717f - (26 - d) * 1.1f); h = mx(h, v); } }
    if (nRio && o > -14) h *= sm(18, 60, dRio(x, z));
    hf[j * F + i] = h / 60; fluxoF[j * F + i] = 0;
  }
  chuva(hf, fluxoF, F, 90000, 48, .3f);
  for (int k = 0; k < F * F; k++) { int i = k % F, j = k / F; float x = (i + .5f) * c - EF, z = (j + .5f) * c - EF; hf[k] = hf[k] * 60 * sm(HALF - 2, HALF + 12, mx(ab(x), ab(z))); }
}
/* O leito das montanhas entra por último, para não somar com o de dentro */
EXP(leito) void leito(void) { le(); if (!nRio) return; float c = 2 * EF / F; for (int k = 0; k < F * F; k++) { float x = (k % F + .5f) * c - EF, z = (k / F + .5f) * c - EF; if (mx(ab(x), ab(z)) < ED - 6) continue; float d = dRio(x, z); if (d < p[4] + 1) hf[k] += perfil(d, p[4] + 1); } }
static float leF(float x, float z) { float c = 2 * EF / F, u = cl((x + EF) / c - .5f, 0, F - 1.01f), v = cl((z + EF) / c - .5f, 0, F - 1.01f); int i = (int)u, j = (int)v; u -= i; v -= j; float *h = hf + j * F + i; return (h[0] * (1 - u) + h[1] * u) * (1 - v) + (h[F] * (1 - u) + h[F + 1] * u) * v; }

EXP(dentro) void dentro(void) {
  le(); gradeRio(); float s = p[0] * 9.1f, c = 2 * ED / N;
  for (int k = 0; k < N * N; k++) { float x = (k % N + .5f) * c - ED, z = (k / N + .5f) * c - ED; tmp[k] = fbm(x * .035f + s, z * .035f + 20, 5) * .8f + crista(x * .02f + s, z * .02f + 60, 4) * .5f; fluxo[k] = 0; }
  chuva(tmp, fluxo, N, 200000, 34, .35f);
  borra(tmp, ha, tmp2, N, 14); /* relevo fino = erodido menos a média em volta */
  for (int k = 0; k < N * N; k++) {
    float x = (k % N + .5f) * c - ED, z = (k / N + .5f) * c - ED, bor = mx(ab(x), ab(z)), dt = cl((tmp[k] - ha[k]) * 16, -1, .8f), am = p[2];
    float w = 0, q = 0, n1 = fbm(x * .16f + s, z * .16f + 5, 4) - .5f, n2 = ruido(x * .9f + 9, z * .9f + 9) - .5f, n3 = grad(x * .55f, z * .55f) + grad(x * 1.3f + 5, z * 1.3f) * .5f, h = 0, plano = 0, dr = 1e9f, leit = 0, o = sm(HALF + 1, ED - 1, bor);
    for (int b = 0; b < 2; b++) { float sg = b ? -1 : 1, dx = x - sg * p[10], dz = z - sg * p[11]; plano = mx(plano, 1 - sm(16, 32, sq(dx * dx + dz * dz))); }
    h = dt * am * (1 - .75f * plano) + (fbm(x * .03f + 3, z * .03f + s, 3) - .5f) * p[12] * (1 - plano);
    for (int i = 0; i < nRoc; i++) { float dx = x - roc[i * 3], dz = z - roc[i * 3 + 1], r = roc[i * 3 + 2], d = dx * dx + dz * dz; if (d > (r + 5) * (r + 5)) continue; d = sq(d) + n1 * 3; float t = 1 - sm(r - 1.2f, r + 2.8f, d); h += t * (.75f + n2 * .5f + dt * .3f) * mn(1, r / 4); }
    if (nRio && ab(x - z) < 90) { dr = dRioG(x, z); float fim = p[4] + 1; if (dr < fim + 4) { float d = dr + (n1 * 9 + n2 * 1.2f) * (p[3] > 0 ? sm(1.6f, 6, dr) * .8f : sm(4, 9, dr)) * (1 - o); leit = perfil(d, fim); h = h * sm(6, fim + 3, d) + dt * .22f * sm(5, 8, d) * (1 - sm(fim - 3, fim + 3, d));
        if (p[3] > 0) { h += .55f * sm(4.4f, 5.6f, dr + n1 * 1.5f) * (1 - sm(6, 9, dr)) * (.8f + n3 * 1.5f); q = mx(q, 1 - sm(4, 16, dr)); } else w = mx(w, (1 - sm(4, 9, dr)) * .5f); } }
    for (int i = 0; i < nLag; i++) { float dx = x - lag[i * 3], dz = z - lag[i * 3 + 1], r = lag[i * 3 + 2], d = dx * dx + dz * dz; if (d > (r + 8) * (r + 8)) continue; d = sq(d) + n1 * 3.4f + n2 * .3f; float b = -1.7f * (1 - sm(r - 4, r + 1.2f, d)); h = h * sm(r - 1, r + 4, d) + b; w = mx(w, 1 - sm(r, r + 5, d)); }
    for (int i = 0; i < nLav; i++) { float dx = x - lav[i * 3], dz = z - lav[i * 3 + 1], r = lav[i * 3 + 2], d = dx * dx + dz * dz; if (d > (r + 13) * (r + 13)) continue; d = sq(d); q = mx(q, 1 - sm(r, r + 11, d)); d += n1 * 5 + n3 * .7f; /* cratera com borda alta de lava já dura */
      float b = -1.5f * (1 - sm(r - 2.4f, r + .5f, d)) + .62f * sm(r - .4f, r + 1.1f, d) * (1 - sm(r + 1.2f, r + 4.5f, d)) * (.8f + n3 * 1.3f + dt * .4f); h = h * sm(r - 1, r + 3, d) + b; }
    hd[k] = h * (1 - o) + leit + leF(x, z);
    u8 *a = mapaA + k * 4; a[0] = cl(w, 0, 1) * 255; a[1] = cl(q, 0, 1) * 255; a[2] = cl(-hd[k] / 2.2f, 0, 1) * 255; float f = fluxo[k]; a[3] = cl(f / (f + 9), 0, 1) * 255;
  }
  /* alturas com as rochas, só para a sombra de contato */
  for (int k = 0; k < N * N; k++) tmp[k] = hd[k];
  for (int i = 0; i < nRoc; i++) { float rx = roc[i * 3], rz = roc[i * 3 + 1], r = roc[i * 3 + 2]; int a = (int)cl((rx - r + ED) / c, 0, N - 1), b = (int)cl((rx + r + ED) / c, 0, N - 1), e = (int)cl((rz - r + ED) / c, 0, N - 1), g = (int)cl((rz + r + ED) / c, 0, N - 1);
    for (int j = e; j <= g; j++) for (int l = a; l <= b; l++) { float x = (l + .5f) * c - ED - rx, z = (j + .5f) * c - ED - rz, d = (x * x + z * z) / (r * r); if (d < .8f) tmp[j * N + l] = mx(tmp[j * N + l], r * 1.1f * (1 - d * d)); } }
  static const float DX[8] = {1, .707f, 0, -.707f, -1, -.707f, 0, .707f}, DY[8] = {0, .707f, 1, .707f, 0, -.707f, -1, -.707f}; static const int PS[7] = {1, 2, 4, 7, 12, 20, 32};
  for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) {
    int k = j * N + i, i0 = i ? i - 1 : 0, i1 = i < N - 1 ? i + 1 : i, j0 = j ? j - 1 : 0, j1 = j < N - 1 ? j + 1 : j; u8 *b = mapaB + k * 4;
    float gx = (hd[j * N + i1] - hd[j * N + i0]) / (2 * c), gz = (hd[j1 * N + i] - hd[j0 * N + i]) / (2 * c), l = 1 / sq(1 + gx * gx + gz * gz), ao = 0;
    for (int d = 0; d < 8; d++) { float t = 0; for (int q = 0; q < 7; q++) { int a = i + (int)(DX[d] * PS[q]), e = j + (int)(DY[d] * PS[q]); if (a < 0 || e < 0 || a >= N || e >= N) break; float v = (tmp[e * N + a] - hd[k]) / (PS[q] * c) * (1 - q * .1f); if (v > t) t = v; } ao += t / sq(1 + t * t); }
    b[0] = cl(-gx * l * .5f + .5f, 0, 1) * 255; b[1] = cl(-gz * l * .5f + .5f, 0, 1) * 255; b[2] = cl(1 - ao / 8 * 1.25f, 0, 1) * 255;
  }
  /* Luz da lava: soma a contribuição de cada trecho aceso (cai com o quadrado da distância) */
  static float px[LL * LL], pz[LL * LL], pw[LL * LL]; int np = 0; float g = 2 * ED / LL;
  for (int k = 0; k < LL * LL; k++) { float x = (k % LL + .5f) * g - ED, z = (k / LL + .5f) * g - ED, a = 0; for (int i = 0; i < nLav; i++) { float dx = x - lav[i * 3], dz = z - lav[i * 3 + 1]; a = mx(a, 1 - sm(lav[i * 3 + 2] - 1.5f, lav[i * 3 + 2] + .7f, sq(dx * dx + dz * dz))); } if (p[3] > 0 && ab(x - z) < 60) a = mx(a, 1 - sm(3, 5.2f, dRioG(x, z))); if (a > .02f) { px[np] = x; pz[np] = z; pw[np++] = a * g * g; } }
  for (int k = 0; k < LL * LL; k++) { float x = (k % LL + .5f) * g - ED, z = (k / LL + .5f) * g - ED, a = 0; for (int i = 0; i < np; i++) { float dx = x - px[i], dz = z - pz[i], d = dx * dx + dz * dz; if (d < 900) { d += 5; a += pw[i] * 1.6f / (d * sq(d)) * (1 - (d - 5) / 900); } } luz[k] = a; }
  for (int k = 0; k < N * N; k++) { float u = cl((k % N + .5f) / N * LL - .5f, 0, LL - 1.01f), v = cl((k / N + .5f) / N * LL - .5f, 0, LL - 1.01f); int i = (int)u, j = (int)v; u -= i; v -= j; float *h = luz + j * LL + i, a = (h[0] * (1 - u) + h[1] * u) * (1 - v) + (h[LL] * (1 - u) + h[LL + 1] * u) * v; mapaB[k * 4 + 3] = cl(sq(a / 4), 0, 1) * 255; }
}
