# Frente Viva

RTS no navegador em que você pode assumir qualquer unidade em primeira pessoa. Tem três missões, partidas contra o bot e online 1x1 com conta e senha.

## Primeira e terceira pessoa

Selecione uma unidade e aperte E para entrar nela. Dentro da unidade:

- **V** alterna entre primeira pessoa e câmera atrás do ombro. Ao mirar com o botão direito, a câmera volta para a primeira pessoa. A escolha fica salva no navegador.
- **Espaço** faz o soldado pular.
- **F** liga a lanterna. **N** liga a visão noturna na luneta da Agulha (3).
- **R** recarrega usando a munição de reserva. O Fuzil nunca acaba. Escopeta, Agulha e Morteiro se repõem em caixas amarelas ou ao chegar perto da Central ou do Quartel. Caixas verdes são kits médicos.
- As caixas caem de unidades destruídas enquanto alguém luta em primeira ou terceira pessoa, e nas missões elas ficam nos pontos de passagem.
- **Moto:** a Fábrica treina motos rápidas e baratas, só com minério. Pilotando, W acelera, S freia, Shift dá turbo e o mouse guia e mira. Na Colônia é uma moto blindada; no Basalto é o Rastro, um monociclo de pedra e lava.
- Em "Controles", no menu, dá para inverter o eixo vertical do mouse e ajustar a sensibilidade.

## Rodar no seu computador

Precisa de Node 22.13 ou mais novo.

    npm install
    npm start

Abra http://localhost:3000. Para testar o online sozinho, use uma janela normal e uma anônima, crie duas contas e digite o mesmo código de sala.

## Colocar no ar

O projeto traz `Dockerfile`, `railway.json` e `render.yaml`.

**Railway:** crie um projeto a partir do repositório, adicione um volume montado em `/dados` e gere um domínio na aba de rede.
**Render:** use "New > Blueprint" apontando para o repositório. O disco persistente exige plano pago.
**Servidor próprio:** `docker build -t frente-viva . && docker run -d -p 3000:3000 -v fv-dados:/dados frente-viva`, com Caddy ou Nginx na frente para o HTTPS.

Pontos importantes:

- Sem disco persistente em `/dados`, contas e ranking somem a cada atualização.
- Use uma instância só: as salas ficam na memória do processo.
- O proxy precisa aceitar WebSocket e repassar `Host` e `X-Forwarded-For`.
- `HTTPS=1` marca o cookie como seguro. `PROXY=1` lê o IP anotado pelo proxy para limitar tentativas de login. Sem proxy na frente, use `PROXY=0`.

## Arquivos

| Arquivo | Função |
|---|---|
| `public/sim.js` | Regras, armas (`ARMAS`), caixas de suprimento (`CAIXA`), unidades (`DEF`), bot e missões (`MISSOES`). Roda no servidor e no navegador. |
| `public/models.js` | Materiais, modelos, terreno, céu e partículas. |
| `public/game.js` | Câmera, primeira pessoa, efeitos, som e interface. |
| `public/a/` | Texturas e sons. |
| `server.js` | Contas, sessões, salas e ranking (SQLite). |

## Créditos

Texturas: ambientCG (Ground054, Ground103, Rock058, Concrete047A, Metal063, Metal055A), CC0. Sons de disparo: The Free Firearm Sound Library, CC0. Motor 3D: Three.js, MIT. Os arquivos CC0 foram obtidos pelo repositório petroulacl/fps-asset-kit.

## Antes de abrir ao público

Recuperação de senha por e-mail, política de privacidade (LGPD), cópia de segurança do banco e teste de carga.
