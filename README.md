# Frente Viva

RTS no navegador em que você pode assumir qualquer unidade em primeira pessoa. Tem quatro facções, cinco missões, partidas contra o bot e online 1x1 com conta e senha.

## Facções

Escolha a sua e a do inimigo no menu, antes de "Jogar contra o bot". Todas têm as mesmas funções de tropa e de prédio, com nomes, vozes, modelos e números próprios.

| Facção | Estilo |
|---|---|
| **Colônia** | Humanos. Equilibrada, com armas e máquinas. |
| **Basalto** | Pedra viva. Aguenta a lava. |
| **Micélio** | Enxame de fungos. Barato, rápido e frágil. Recupera vida fora de combate e treina Larvins de três em três. |
| **Auréola** | Porcelana e luz. Unidades caras, com escudo (barra rosa) que volta sozinho depois de um tempo sem levar dano. |

No online, a partida continua sendo Colônia contra Basalto.

## Atirador, Incendiário e bomba atômica

- **Atirador:** Quartel, depois de ter a Fábrica. Tem o maior alcance a pé e pouca vida. Em primeira pessoa usa a Agulha com luneta; tiro na cabeça vale por dois.
- **Incendiário:** Quartel. Lança-chamas de curto alcance, bom contra enxames. Não acerta o caça.
- **Bomba atômica:** o Coletor constrói o Silo (tecla N, exige o Hangar). No Silo, monte a bomba (220 de minério e 200 de gás), clique em "Lançar" e escolha o alvo no terreno ou no mapa. Só dá para lançar onde alguém seu está vendo. O impacto vem em 9 segundos, com sirene e círculo vermelho para os dois lados. Ela atinge também as suas tropas, e a radiação fica no lugar por 12 segundos.

## Primeira e terceira pessoa

Selecione uma unidade e aperte E para entrar nela. Dentro da unidade:

- **V** alterna entre primeira pessoa e câmera atrás do ombro. Ao mirar com o botão direito, a câmera volta para a primeira pessoa. A escolha fica salva no navegador.
- **Espaço** faz o soldado pular.
- **F** liga a lanterna. **N** liga a visão noturna na luneta da Agulha (3).
- **R** recarrega usando a munição de reserva. O Fuzil nunca acaba. Escopeta, Agulha e Morteiro se repõem em caixas amarelas ou ao chegar perto da Central ou do Quartel. Caixas verdes são kits médicos.
- As caixas caem de unidades destruídas enquanto alguém luta em primeira ou terceira pessoa, e nas missões elas ficam nos pontos de passagem.
- **Moto:** a Fábrica treina motos rápidas e baratas, só com minério. Pilotando, W acelera, S freia, Shift dá turbo e o mouse guia e mira. Na Colônia é uma moto blindada; no Basalto é o Rastro, um monociclo de pedra e lava.
- Em "Controles", no menu, dá para inverter o eixo vertical do mouse e ajustar a sensibilidade.

## Grupos, conserto e cura

- **Grupos:** Ctrl + 1 a 9 salva a seleção. O número chama o grupo, e dois toques levam a câmera até ele. Shift + número acrescenta a seleção ao grupo. Os grupos aparecem acima do painel e também podem ser clicados.
- **Conserto:** o Coletor conserta tanques, motos, caças, outros Coletores e prédios. Selecione um Coletor e clique com o direito na máquina avariada, ou aperte R e escolha. Com a máquina selecionada, T chama o Coletor mais próximo. O conserto completo custa 25% do minério da peça; depois dele, o Coletor volta a coletar.
- **Médico:** treinado no Quartel por 75 de minério (no Basalto, é o Âmbar). Cura sozinho a tropa a pé que estiver por perto, de graça, e não ataca. Em primeira pessoa, aponte para o aliado ferido e segure o botão.

## Vozes e obras

- **Vozes:** cada unidade responde com voz própria ao ser selecionada, receber ordens, entrar na fila de treino e ficar pronta. Clicar várias vezes na mesma unidade irrita ela. A voz sai de onde a unidade está: muda de lado e de volume com a distância e ecoa perto das rochas. A tecla M desliga o som.
- **Vozes de monstro:** Basalto, Micélio e Auréola falam português com várias gargantas ao mesmo tempo, e a fala também aparece escrita. Cada personagem tem o próprio arquivo em `public/a/voz/`, como `micelio_esporo.mp3`; os terminados em `_inimigo` tocam quando ele está contra você.
- **Vozes do inimigo:** a tropa adversária fala quando vê você, ataca, abate alguém seu ou cai, com a voz da facção dela e do lugar onde está. Contra o bot, o comandante inimigo também fala no começo, ao lançar a bomba, quando a sede dele corre perigo e no fim. Clicar numa unidade inimiga faz ela responder.
- **Cenário:** vento, rio (mais forte na cheia), lava, máquinas da base e marteladas nas obras, mais altos conforme você se aproxima.
- **Obra parada:** se o Coletor sair no meio da construção, selecione um Coletor e clique com o direito no prédio, ou selecione o prédio e use "Retomar obra". Continua de onde parou, sem pagar de novo.

## Mapas

Escolha no menu, antes de "Jogar contra o bot". No online vale o mapa de quem criou a sala. As missões se passam sempre no Vale do Rio.

| Mapa | O que muda |
|---|---|
| **Vale do Rio** | Deserto, com o rio que enche e inunda a várzea. |
| **Caldeira** | O rio é de lava: só se atravessa pelas pontes, e na erupção ela queima quem estiver na margem. |
| **Geleira** | Neve e lagos congelados, sem rio no meio. |
| **Pântano** | Lama, musgo e rio que inunda. |

Cada mapa tem 260 por 260 metros. As bases ficam em cantos opostos, e cada lado tem duas expansões de minério e gás.

- **Rio:** corta o mapa na diagonal, entre as duas bases. Raso, ele só atrasa quem atravessa. A cada 3 min 20 s ele enche e inunda toda a várzea, cerca de 19 metros para cada lado: toca uma sirene, você tem 15 segundos para sair do vale, e quem ficar lá se afoga. As tropas sem ordem saem sozinhas; quem estiver trocando tiro fica e corre o risco. As duas pontes ficam sempre secas, e durante a cheia as rotas passam por elas. A barra de cima mostra quanto falta para a próxima cheia. Nas missões o rio fica calmo.
- **Lagos:** ninguém atravessa a pé, mas o caça passa por cima.
- **Lava:** queima quem pisa. O Basalto aguenta bem mais que a Colônia. Não dá para construir perto da lava nem no leito do rio.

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
| `public/sim.js` | Regras, armas (`ARMAS`), caixas de suprimento (`CAIXA`), unidades (`DEF`), facções (`RACAS`), bomba (`BOMBA`), bot e missões (`MISSOES`). Roda no servidor e no navegador. |
| `public/mapa.js` | Cenário de cada mapa: chão, lava, água, gelo, plantas e pedras. |
| `public/terreno.js` | Relevo dos mapas: C compilado para WebAssembly. Gerado, não edite. |
| `public/modelos.js` | Carrega os modelos prontos de `public/a/modelos0.bin` a `modelos3.bin`, um por facção. |
| `public/models.js` | Materiais em camadas, céu, partículas e acabamento da imagem. |
| `modelos/` | Esculturas das unidades e prédios em código: `escultura.js` (ferramenta), `maquinas.js`, `tropa.js` e `facoes.js`. O navegador não lê esta pasta. |
| `ferramentas/terreno.c` | Erosão, sombra de contato e luz da lava. |
| `ferramentas/assa.js` | Refina as esculturas e grava os arquivos `.bin`. |
| `public/game.js` | Câmera, primeira pessoa, efeitos, som e interface. |
| `public/a/` | Texturas, sons e vozes (`voz/`). |
| `public/vozes.js` | Índice das falas, gerado por `ferramentas/vozes.py`, onde ficam os textos e timbres. Os efeitos de monstro estão em `ferramentas/criaturas.py`. |
| `server.js` | Contas, sessões, salas e ranking (SQLite). |

## Mudar modelos ou relevo

O jogo já vem com os arquivos gerados. Só refaça se mexer na origem:

- **Modelos** (pasta `modelos/`): `npm install --no-save meshoptimizer` e depois `node ferramentas/assa.js`. Leva uns três minutos e usa vários núcleos. Para uma facção só, passe o número dela, de 0 a 3.
- **Relevo** (`ferramentas/terreno.c`): `pip install ziglang` e depois `python ferramentas/terreno.py`.

## Créditos

Texturas: ambientCG (Ground054, Ground103, Rock058, Concrete047A, Metal063, Metal055A, Snow014, Ice003, Ground068, Ground106, Lava001), CC0. Sons de disparo: The Free Firearm Sound Library, CC0. Vozes: sintetizadas com Piper, modelos pt_BR faber e cadu (dados CC0), com textos originais. Motor 3D: Three.js, MIT. Os arquivos CC0 foram obtidos pelo repositório petroulacl/fps-asset-kit.

## Antes de abrir ao público

Recuperação de senha por e-mail, política de privacidade (LGPD), cópia de segurança do banco e teste de carga.
