"""Gera as falas das unidades: public/a/voz/<facção>_<personagem>.mp3 e o índice public/vozes.js.

Só é preciso rodar de novo ao mudar textos ou timbres. Requer ffmpeg no PATH e `pip install piper-tts`.
Baixe os modelos faber e cadu (pt_BR, medium, dados CC0) de https://huggingface.co/rhasspy/piper-voices
e salve como faber.onnx, faber.onnx.json etc. numa pasta. Uso:

    python ferramentas/vozes.py PASTA_DOS_MODELOS [chave ...]      (ex.: 0soldado 1tanque; i1soldado é o Lasca como inimigo;
                                                                   elenco refaz os personagens das missões)
"""
import json, os, subprocess, sys, tempfile, wave
from concurrent.futures import ProcessPoolExecutor

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public')
TAXA, PAUSA = 44100, .35

# Efeitos do ffmpeg: valem para a Colônia, que fala pelo rádio. As outras têm voz de monstro: ver criaturas.py.
# O grave fica: cortar abaixo de 300 Hz, como num rádio de verdade, tira o peito da voz e ela soa fina.
PEITO = 'bass=g=-3:f=170:w=0.7,equalizer=f=420:t=o:w=1.2:g=-3,equalizer=f=2700:t=o:w=1.6:g=8'
RADIO = f'highpass=f=70,{PEITO},lowpass=f=5000,acompressor=threshold=0.08:ratio=6:makeup=2,acrusher=bits=9:mix=0.18:mode=log'
CABINE = f'highpass=f=80,{PEITO},lowpass=f=4200,acompressor=threshold=0.06:ratio=9:makeup=2,acrusher=bits=8:mix=0.28:mode=log'
CASCO = f'highpass=f=55,{PEITO},lowpass=f=5500,acompressor=threshold=0.08:ratio=4:makeup=2,aecho=0.9:0.5:19:0.18'
RADIO_F = 'highpass=f=320,lowpass=f=3600,acompressor=threshold=0.08:ratio=6:makeup=2,acrusher=bits=9:mix=0.25:mode=log'  # Lia e Dora
CABINE_F = 'highpass=f=480,lowpass=f=2900,acompressor=threshold=0.06:ratio=9:makeup=2,acrusher=bits=8:mix=0.4:mode=log'  # Tainá
PEDRA = None
BRASA = None
FUNGO = None
LUZ = None
ROBO = 'bass=g=4:f=150,flanger=delay=3:depth=1:regen=30:speed=0.2:width=45,tremolo=f=50:d=0.3,acrusher=bits=8:mix=0.25:mode=log,highpass=f=70'

# voz base, tom (1 = original; muda também o timbre), duração (maior = mais lento), efeito, falas
# p: ficou pronto, t: entrou na fila, s: selecionado, o: ordem, a: ataque, c: construir ou socorrer, x: clicado demais
FALAS = {
  '0coletor': ('cadu', 0.96, 1, RADIO, {
    'p': ['Coletor na área. Cadê o serviço?'], 't': ['Já vou, já vou!'],
    's': ['Pois não, chefe?', 'Broca ligada.', 'O que vai ser agora?'],
    'o': ['Tô indo!', 'Pode deixar.', 'É pra já.'], 'a': ['Com a broca? Tá bom...', 'Sobrou pra mim!'],
    'c': ['Mãos à obra.', 'Vou levantar isso aí.'],
    'x': ['Eu recebo por hora, viu?', 'Se me cutucar de novo, eu entro de greve.']}),
  '0soldado': ('cadu', 0.9, 0.95, RADIO, {
    'p': ['Soldado pronto pro combate!'], 't': ['Equipando a tropa.'],
    's': ['Na escuta.', 'Às ordens, comandante.', 'Fuzil carregado.'],
    'o': ['Entendido.', 'Em movimento.', 'Deixa comigo.'], 'a': ['Abrindo fogo!', 'Avançar, avançar!'],
    'x': ['Comandante, o inimigo fica pro outro lado.', 'Eu me alistei pra ver o mundo. Só vi poeira.']}),
  '0tanque': ('cadu', 0.88, 1.08, CASCO, {
    'p': ['Tanque em operação. Saiam da frente.'], 't': ['Aquecendo os motores.'],
    's': ['Canhão a postos.', 'Blindagem firme.', 'Diga o alvo.'],
    'o': ['Esteiras rodando.', 'A caminho, sem pressa.', 'Avançando.'], 'a': ['Carregar! Fogo!', 'Vou abrir um buraco neles.'],
    'x': ['Aqui dentro faz cinquenta graus. Seja breve.', 'Não tem buzina. Eu já procurei.']}),
  '0moto': ('cadu', 0.97, 0.88, CABINE, {
    'p': ['Moto na pista! Bora!'], 't': ['Enchendo o tanque!'],
    's': ['Acelera?', 'Motor quente!', 'Fala rápido!'],
    'o': ['Fui!', 'Já tô lá!', 'Segura essa poeira!'], 'a': ['Vou passar por cima!', 'Pega eles na curva!'],
    'x': ['Parado eu enferrujo, chefe!', 'Capacete eu tenho. Juízo, não.']}),
  '0caca': ('cadu', 0.93, 0.95, CABINE, {
    'p': ['Caça no ar. Céu limpo.'], 't': ['Preparando a decolagem.'],
    's': ['Aqui é o Caça, prossiga.', 'Altitude estável.', 'Asas prontas.'],
    'o': ['Rota confirmada.', 'Copiado, mudando o curso.', 'Voando pra lá.'], 'a': ['Alvo travado!', 'Mergulhando pro ataque!'],
    'x': ['Torre, tem alguém brincando com o rádio.', 'Daqui de cima, você parece bem pequeno.']}),
  '0cria': ('cadu', 0.86, 1.05, ROBO, {
    'p': ['Matilha ativada.'], 't': ['Montando unidade Galgo.'],
    's': ['Galgo. Aguardando.', 'Sensores ativos.', 'Farejando.'],
    'o': ['Correndo.', 'Rota aceita.', 'Comando recebido.'], 'a': ['Caçar!', 'Morder! Morder!'],
    'x': ['Erro. Carinho não reconhecido.', 'Unidade não busca gravetos.']}),
  '1coletor': ('cadu', .8, 1.05, PEDRA, {
    'p': ['O Cavador desperta.'], 't': ['A pedra se move.'],
    's': ['A terra me chama?', 'Cavo.', 'Sinto o veio.'],
    'o': ['A pedra cede.', 'Sim, eu cavo.', 'Mais fundo.'], 'a': ['Vou quebrar ossos.', 'Pedra contra carne!'],
    'c': ['Que a rocha se erga.', 'Moldo o basalto.'],
    'x': ['Mil anos dormindo, e você me cutuca.', 'Cuidado. Eu desabo.']}),
  '1soldado': ('faber', .84, .95, BRASA, {
    'p': ['Uma Lasca se solta da montanha.'], 't': ['A brasa acende.'],
    's': ['Eu queimo.', 'Fale, núcleo.', 'Afiada e pronta.'],
    'o': ['Pelo fogo.', 'A brasa caminha.', 'Assim será.'], 'a': ['Que eles ardam!', 'Virem cinzas!'],
    'x': ['Quem toca na brasa se queima.', 'De novo? Nem a lava insiste tanto.']}),
  '1tanque': ('cadu', .76, 1.15, PEDRA, {
    'p': ['O Aríete acordou.'], 't': ['A montanha se junta.'],
    's': ['Eu sou a muralha.', 'O chão treme.', 'Peso e fúria.'],
    'o': ['A montanha anda.', 'Nada me detém.', 'Eu esmago o caminho.'], 'a': ['Desmoronem!', 'Rocha sobre vocês!'],
    'x': ['Não se apressa uma montanha.', 'Você é pequeno. E insistente.']}),
  '1moto': ('cadu', .9, .78, BRASA, {
    'p': ['O Rastro está aceso!'], 't': ['A roda gira.'],
    's': ['Eu rolo!', 'A lava corre em mim.', 'Mais rápido!'],
    'o': ['Deixo só fumaça!', 'Rolando!', 'O fogo corre!'], 'a': ['Atropelar!', 'Queimem no meu rastro!'],
    'x': ['Estou ficando tonto.', 'Uma roda só. E nunca caí.']}),
  '1caca': ('faber', .92, 1.05, PEDRA, {
    'p': ['A Cinza sobe ao céu.'], 't': ['A fumaça ganha forma.'],
    's': ['Eu pairo.', 'O vento me escuta.', 'Vejo tudo daqui.'],
    'o': ['Com o vento.', 'A nuvem passa.', 'Eu flutuo até lá.'], 'a': ['Chuva de fogo!', 'O céu cai sobre eles!'],
    'x': ['Não se segura a fumaça.', 'Cinza nos olhos resolve isso.']}),
  '1cria': ('faber', 1.25, 1.0, BRASA, {
    'p': ['Estilhas! Estilhas!'], 't': ['Quebrando em pedaços.'],
    's': ['Fome!', 'Dentes de pedra.', 'Nós ouvimos.'],
    'o': ['Corre, corre!', 'Todas juntas!', 'Nós vamos.'], 'a': ['Rasgar!', 'Morder a carne!'],
    'x': ['A mão... parece gostosa.', 'Nós mordemos o dono também.']}),
  '0medico': ('cadu', 0.95, 1.02, RADIO, {
    'p': ['Médico na linha. Quem está ferido?'], 't': ['Separando as bandagens.'],
    's': ['Onde dói?', 'Kit pronto.', 'Diga quem precisa de mim.'],
    'o': ['Já estou indo.', 'Aguenta firme!', 'A caminho.'], 'a': ['Eu curo, não atiro!', 'Fico logo atrás de vocês!'],
    'c': ['Segura aí, vai passar.', 'Deixa eu ver essa ferida.'],
    'x': ['Tome dois comprimidos e pare de clicar.', 'A consulta é cobrada por clique, viu?']}),
  '1medico': ('faber', .9, 1.08, PEDRA, {
    'p': ['O Âmbar escorre e desperta.'], 't': ['A resina aquece.'],
    's': ['Eu fecho as rachaduras.', 'O brilho escuta.', 'Quem se partiu?'],
    'o': ['Eu escorro até lá.', 'A luz vai.', 'Assim será.'], 'a': ['Minha luz não fere.', 'Sigo os que lutam.'],
    'c': ['Volte a ser inteiro.', 'A pedra se fecha.'],
    'x': ['Até o âmbar perde a paciência.', 'Você não está rachado. Ainda.']}),
  '0atirador': ('cadu', 0.87, 1.08, RADIO, {
    'p': ['Atirador em posição.'], 't': ['Regulando a luneta.'],
    's': ['Vento fraco.', 'Um tiro basta.', 'No aguardo.'], 'o': ['Mudando de posição.', 'Sem barulho.', 'Já fui.'],
    'a': ['Respira... e atira.', 'Alvo na mira.'],
    'x': ['Você está na frente da minha luneta.', 'Shhh. Estou contando o vento.']}),
  '0incendiario': ('cadu', 0.88, 0.93, CABINE, {
    'p': ['Quem pediu churrasco?'], 't': ['Enchendo os tanques.'],
    's': ['Tá quente aqui?', 'Chama piloto acesa!', 'Fala, que eu queimo!'], 'o': ['Abram caminho!', 'Tô chegando!', 'Bora esquentar!'],
    'a': ['Queima! Queima!', 'Ao ponto ou bem passado?'],
    'x': ['Não fume perto de mim.', 'Perdi as sobrancelhas de novo.']}),
  '0guardiao': ('cadu', 0.87, 1.08, CASCO, {
    'p': ['Guardião na porta.'], 't': ['Polindo o escudo.'],
    's': ['Fica atrás de mim.', 'Escudo firme.', 'Quem vai entrar?'], 'o': ['Um passo de cada vez.', 'Abrindo caminho.', 'Vou na frente.'],
    'a': ['Bate que eu aguento!', 'Vem de frente, vem!'],
    'x': ['Só entra com o nome na lista.', 'O escudo pesa trinta quilos. Você também está pesando.']}),
  '0granadeiro': ('cadu', 0.92, 0.97, RADIO, {
    'p': ['Granadeiro pronto. Tampem os ouvidos.'], 't': ['Contando as granadas.'],
    's': ['Onde eu faço o buraco?', 'Seis no tubo.', 'Pino no lugar. Por enquanto.'], 'o': ['Mudando de ângulo.', 'Vou com cuidado. Quase.', 'Certo!'],
    'a': ['Vai pelo alto!', 'Fogo no buraco!'],
    'x': ['Para de sacudir! Isso aqui explode!', 'Perdi um pino. Alguém viu?']}),
  '1guardiao': ('faber', 0.72, 1.12, PEDRA, {
    'p': ['A Muralha está de pé.'], 't': ['Uma laje se solta.'],
    's': ['Eu não passo. Eu fico.', 'Sou parede.'], 'o': ['O chão vem comigo.', 'A parede anda.'],
    'a': ['Quebrem-se em mim!', 'Eu fecho o caminho.'], 'x': ['Bater em parede só machuca a sua mão.']}),
  '1granadeiro': ('cadu', 0.74, 1.02, BRASA, {
    'p': ['O Gêiser acordou com pressão!'], 't': ['A pressão sobe.'],
    's': ['Segurem... segurem...', 'Vou estourar.'], 'o': ['Levo a fervura.', 'Ali também ferve.'],
    'a': ['Chuva de rocha!', 'Agora sim!'], 'x': ['Não me tampe. É sério.']}),
  '2guardiao': ('faber', 0.8, 1.08, FUNGO, {
    'p': ['O Tronco criou raiz.'], 't': ['A casca engrossa.'],
    's': ['Eu cresço devagar.', 'Encoste em mim.'], 'o': ['Arrasto a raiz.', 'Vou, com o musgo.'],
    'a': ['A casca aguenta.', 'Esmagar com calma.'], 'x': ['Tem um passarinho morando aqui. Silêncio.']}),
  '2granadeiro': ('cadu', 1.08, 0.98, FUNGO, {
    'p': ['A Trufa está cheia!'], 't': ['Incha, incha...'],
    's': ['Vou espirrar.', 'Tem pó até o topo.'], 'o': ['Rolando.', 'Com jeitinho.'],
    'a': ['Atchim!', 'Respirem isso!'], 'x': ['Eu custo caro no restaurante, sabia?']}),
  '3guardiao': ('faber', 0.88, 1.12, LUZ, {
    'p': ['A Égide se abre.'], 't': ['O disco é polido.'],
    's': ['Nada passa.', 'Eu sou a porta e o não.'], 'o': ['O escudo segue.', 'Protejo o caminho.'],
    'a': ['Sua força volta para você.', 'Avanço sem pressa.'], 'x': ['Você deixou uma digital em mim.']}),
  '3granadeiro': ('cadu', 1.0, 1.02, LUZ, {
    'p': ['A Nova nasceu.'], 't': ['Três sóis se acendem.'],
    's': ['Qual deles eu solto?', 'Ardo em silêncio.'], 'o': ['Mudo de céu.', 'A órbita segue.'],
    'a': ['Caiam, pequenos sóis!', 'Que amanheça ali!'], 'x': ['Um, dois, três sóis. Nenhum é seu.']}),
  '1atirador': ('faber', 0.8, 1.12, PEDRA, {
    'p': ['O Agulhão se ergue.'], 't': ['A ponta se afia.'],
    's': ['Eu vejo longe.', 'Paciência de pedra.', 'Uma ponta. Um fim.'], 'o': ['Mudo de cume.', 'Devagar e certo.'],
    'a': ['Atravesso qualquer couraça.', 'Que ele caia.'],
    'x': ['Esperei mil anos. Espero mais um clique.']}),
  '1incendiario': ('cadu', 0.78, 1.0, BRASA, {
    'p': ['A Fornalha abriu a boca!'], 't': ['A lava sobe.'],
    's': ['Eu fervo!', 'Fome de lenha.', 'Me dê algo para queimar.'], 'o': ['A lava escorre.', 'Eu derreto o caminho.'],
    'a': ['Derretam!', 'Tudo vira cinza!'],
    'x': ['Encoste mais. Está frio aí fora.']}),
  '2coletor': ('cadu', 1.12, 1.05, FUNGO, {
    'p': ['Brotei. Tem comida?'], 't': ['Uma semente inchou.'],
    's': ['Terra boa...', 'Eu mastigo.'], 'o': ['Rastejando.', 'Vou roer.'],
    'a': ['Morder serve?', 'Cuspo neles.'],
    'c': ['Cresce, cresce...', 'A raiz conserta.'],
    'x': ['Se cutucar, solta esporo.']}),
  '2soldado': ('faber', 1.12, 0.95, FUNGO, {
    'p': ['O Esporo se abriu.'], 't': ['Uma vagem estala.'],
    's': ['Somos muitos.', 'O chão nos ouve.'], 'o': ['Nós vamos.', 'A raiz caminha.'],
    'a': ['Respirem isto!', 'Cresçam dentro deles!'],
    'x': ['Você já nos respirou, sabia?']}),
  '2medico': ('cadu', 1.2, 1.1, FUNGO, {
    'p': ['A Seiva corre.'], 't': ['O mel escuro engrossa.'],
    's': ['Quem murchou?', 'Eu escorro.'], 'o': ['Vou pingando.', 'Já brota.'],
    'a': ['Eu rego. Vocês mordem.'],
    'c': ['Bebe, bebe...', 'A ferida brota.'],
    'x': ['Lambeu? Agora é tarde.']}),
  '2cria': ('faber', 1.38, 0.9, FUNGO, {
    'p': ['Nasceu! Nasceu! Nasceu!'], 't': ['Ovos tremendo.'],
    's': ['Comer?', 'Aqui! Aqui!'], 'o': ['Corre!', 'Juntinhos!'],
    'a': ['Rói! Rói!', 'Tudo é comida!'],
    'x': ['Faz cócegas!']}),
  '2moto': ('cadu', 1.25, 0.8, FUNGO, {
    'p': ['Pulei do casulo!'], 't': ['Patas novas.'],
    's': ['Salto?', 'Para onde?'], 'o': ['Zum!', 'Pulando!'],
    'a': ['Em cima deles!', 'Atropela e come!'],
    'x': ['Tenho pata demais. Tropeço.']}),
  '2tanque': ('cadu', 0.74, 1.2, FUNGO, {
    'p': ['A Carapaça se levanta.'], 't': ['O casco endurece.'],
    's': ['Eu sou o bosque.', 'Musgo e peso.'], 'o': ['O bosque anda.', 'Lento. Sempre.'],
    'a': ['Afundem no lodo.', 'Eu cubro vocês.'],
    'x': ['Tem um ninho nas minhas costas. Cuidado.']}),
  '2caca': ('faber', 1.22, 0.95, FUNGO, {
    'p': ['A Revoada subiu.'], 't': ['Asas úmidas.'],
    's': ['O ar é nosso.', 'Pairamos.'], 'o': ['Com a brisa.', 'Flutuando.'],
    'a': ['Chuva de esporos!', 'Cai sobre eles!'],
    'x': ['Atchim. Desculpe, foi pólen.']}),
  '2atirador': ('faber', 1.04, 1.1, FUNGO, {
    'p': ['O Ferrão está úmido.'], 't': ['O veneno pinga.'],
    's': ['Quieto no mofo.', 'Um furo só.'], 'o': ['Troco de sombra.', 'Rastejo baixo.'],
    'a': ['Dorme.', 'Bem no pescoço.'],
    'x': ['Não coça. Piora.']}),
  '2incendiario': ('cadu', 0.88, 1.0, FUNGO, {
    'p': ['O Ácido transborda.'], 't': ['A bolsa enche.'],
    's': ['Borbulha...', 'Quer provar?'], 'o': ['Vou pingando.', 'Escorrendo.'],
    'a': ['Dissolve!', 'Vira sopa!'],
    'x': ['Ops. Pingou no seu cursor.']}),
  '3coletor': ('cadu', 1.04, 1.1, LUZ, {
    'p': ['O Servo oferece as mãos.'], 't': ['Uma luz pequena desce.'],
    's': ['Em que sirvo?', 'Minhas mãos estão limpas.'], 'o': ['Com alegria.', 'Assim faço.'],
    'a': ['Não fui feito para isso.', 'Se é preciso...'],
    'c': ['Ergo em silêncio.', 'Que volte à forma.'],
    'x': ['A paciência também é um serviço.']}),
  '3soldado': ('faber', 1.0, 1.1, LUZ, {
    'p': ['A Vigília começa.'], 't': ['Uma chama toma forma.'],
    's': ['Eu velo.', 'A luz escuta.'], 'o': ['Sem pressa, sem medo.', 'A luz avança.'],
    'a': ['Que se cale.', 'Sinta o clarão.'],
    'x': ['Eu não durmo. E você?']}),
  '3medico': ('cadu', 1.14, 1.15, LUZ, {
    'p': ['A Graça desceu.'], 't': ['O sino toca uma vez.'],
    's': ['Quem se apagou?', 'Trago calma.'], 'o': ['Eu vou a ele.', 'Já amanhece.'],
    'a': ['Não firo. Sigo.'],
    'c': ['Acenda de novo.', 'Nada se quebrou.'],
    'x': ['Respire. Clique com amor.']}),
  '3cria': ('faber', 1.32, 1.0, LUZ, {
    'p': ['Centelhas!'], 't': ['Faíscas se juntam.'],
    's': ['Brilha?', 'Leves!'], 'o': ['Num piscar!', 'Já estamos lá!'],
    'a': ['Cortar!', 'Clarão!'],
    'x': ['Isso dá choque, viu?']}),
  '3moto': ('cadu', 1.12, 0.85, LUZ, {
    'p': ['O Cometa entra em órbita.'], 't': ['Um anel acelera.'],
    's': ['Traço o arco?', 'Em órbita.'], 'o': ['Rasgando o céu.', 'Num risco só.'],
    'a': ['Colisão certa.', 'Passo por dentro deles.'],
    'x': ['Dei três voltas esperando você.']}),
  '3tanque': ('faber', 0.78, 1.2, LUZ, {
    'p': ['O Pilar está de pé.'], 't': ['O mármore canta.'],
    's': ['Eu sustento.', 'Sou o centro.'], 'o': ['O templo se move.', 'Firme.'],
    'a': ['Que o céu os esmague.', 'Um raio. Um silêncio.'],
    'x': ['Não se bate à porta de um pilar.']}),
  '3caca': ('faber', 1.16, 1.05, LUZ, {
    'p': ['O Véu se abre.'], 't': ['Um sopro ganha asas.'],
    's': ['Além das nuvens.', 'Eu cubro o sol.'], 'o': ['Deslizo.', 'O vento me leva.'],
    'a': ['A aurora corta.', 'De cima, tudo é simples.'],
    'x': ['Lá embaixo vocês são tão barulhentos.']}),
  '3atirador': ('faber', 0.88, 1.2, LUZ, {
    'p': ['O Olhar se abriu.'], 't': ['A lente é polida.'],
    's': ['Eu já vi o fim disso.', 'Nada se esconde.'], 'o': ['Mudo o ângulo.', 'Vejo melhor de lá.'],
    'a': ['Visto. Apagado.', 'Um só raio.'],
    'x': ['Estou olhando para você também.']}),
  '3incendiario': ('cadu', 0.9, 1.05, LUZ, {
    'p': ['O Fulgor arde sem fumaça.'], 't': ['A luz se concentra.'],
    's': ['Eu ofusco.', 'Sou meio-dia.'], 'o': ['O dia chega.', 'Clareio o caminho.'],
    'a': ['Olhem para mim!', 'Que tudo seja claro!'],
    'x': ['Óculos escuros. Recomendo.']}),
}

# Falas de quem está do outro lado: v: viu você, k: abateu alguém seu, d: caiu. No ataque usam as falas 'a' de cima.
INIMIGO = {
  '0coletor': (['Ei! Aqui é área de obra!'], ['Foi sem querer!'], ['Meu turno... acabou.']),
  '0soldado': (['Contato! Inimigo à vista!', 'Achei você.'], ['Um a menos.', 'Próximo!'], ['Fui atingido!', 'Digam que eu... tentei.']),
  '0tanque': (['Alvo grande na minha frente.', 'Você escolheu a rua errada.'], ['Virou sucata.'], ['Abandonar o tanque!']),
  '0moto': (['Quero ver me alcançar!'], ['Comeu poeira!'], ['Perdi o controle!']),
  '0caca': (['Já vi você daqui de cima.'], ['Alvo abatido.'], ['Caindo! Caindo!']),
  '0cria': (['Presa localizada.'], ['Presa eliminada.'], ['Sinal... perdido.']),
  '0medico': (['Tem inimigo aqui atrás!'], ['Esse eu não curo.'], ['Médico... ferido.']),
  '0atirador': (['Não se mexe.', 'Você está na minha mira.'], ['Nem ouviu o tiro.'], ['Me acharam...']),
  '0incendiario': (['Chegou a lenha!'], ['Passou do ponto!'], ['Meus tanques! Não!']),
  '0guardiao': (['Ninguém passa!'], ['Entrada negada.'], ['Escudo... rachou.']),
  '0granadeiro': (['Olha o passarinho!'], ['Buraco feito.'], ['Era o último pino...']),
  '0bruto': (['Saia da minha frente!'], ['Esmagado.'], ['Sistemas... caindo.']),
  '0chefe': (['Comandante inimigo, aqui é a Colônia. Renda-se enquanto dá tempo.'], [], []),
  '1coletor': (['Esta pedra tem dono.'], ['Virou cascalho.'], ['Volto ao chão.']),
  '1soldado': (['Sinto cheiro de carne.', 'Você vai arder.'], ['Só sobrou cinza.', 'Mais um para o fogo.'], ['Eu... me apago.', 'A brasa morre.']),
  '1tanque': (['Pequeno. Macio. Quebrável.', 'A montanha viu você.'], ['Pó.'], ['Eu... desabo.']),
  '1moto': (['Corra! Eu gosto quando correm!'], ['Atropelado!'], ['A roda parou.']),
  '1caca': (['Olhe para cima.'], ['O céu levou mais um.'], ['O vento me espalha.']),
  '1cria': (['Carne! Carne!'], ['Gostoso!'], ['Quebrou!']),
  '1medico': (['Sua luz é fraca.'], ['Esse não acende mais.'], ['O âmbar... racha.']),
  '1atirador': (['Você já está no meu alcance.'], ['Atravessado.'], ['A ponta... quebrou.']),
  '1incendiario': (['Venha se aquecer!'], ['Derretido!'], ['A Fornalha esfria.']),
  '1guardiao': (['Você chegou ao fim do caminho.'], ['Bateu na pedra errada.'], ['A parede... cede.']),
  '1granadeiro': (['Vai chover em você!'], ['Cozido!'], ['Perdi... a pressão.']),
  '1bruto': (['Eu vou te partir ao meio!', 'Fuja, bichinho.'], ['Quebrou fácil.'], ['A montanha... caiu.']),
  '1chefe': (['Nós já estávamos aqui antes do seu sol. A pedra vai enterrar você.'], [], []),
  '2coletor': (['Não pisa na minha horta!'], ['Virou adubo.'], ['Murchei.']),
  '2soldado': (['Um corpo novo para crescer.', 'Respire fundo.'], ['Bom adubo.', 'Ele agora é nosso.'], ['Nós... brotamos de novo.', 'Outro nasce no meu lugar.']),
  '2tanque': (['O bosque está com fome.'], ['Afundou no lodo.'], ['O casco... se abre.']),
  '2moto': (['Achei! Achei!'], ['Pisei em cima!'], ['Minhas patas!']),
  '2caca': (['O vento trouxe você até nós.'], ['Já está coberto.'], ['Caímos como folhas.']),
  '2cria': (['Comida! Comida!'], ['Delícia!'], ['Ai! Ai!']),
  '2medico': (['Você cheira a ferida.'], ['Esse eu deixo apodrecer.'], ['A seiva secou.']),
  '2atirador': (['Fica quietinho.'], ['Dormiu.'], ['O veneno acabou.']),
  '2incendiario': (['Você parece solúvel.'], ['Virou caldo!'], ['Vou estourar!']),
  '2guardiao': (['Daqui para trás é floresta.'], ['Virou tapete de folha.'], ['Fui... serrado.']),
  '2granadeiro': (['Prende a respiração!'], ['Alérgico, coitado.'], ['Murchei!']),
  '2bruto': (['Pequeno. Mole. Meu.'], ['Amassado.'], ['O Colosso... apodrece.']),
  '2chefe': (['Você já respirou os nossos esporos. Agora é só esperar.'], [], []),
  '3coletor': (['Por favor, não suje o templo.'], ['Que tristeza. Que alívio.'], ['Terminei... de servir.']),
  '3soldado': (['Nós esperávamos você.', 'Ajoelhe-se diante da luz.'], ['Descanse.', 'Uma sombra a menos.'], ['A luz... me chama.', 'Eu me apago em paz.']),
  '3tanque': (['Curve-se.'], ['Silêncio, enfim.'], ['O pilar... rachou.']),
  '3moto': (['Você está na minha órbita.'], ['Passei por ele.'], ['Saí da órbita!']),
  '3caca': (['Você faz barulho demais.'], ['O céu está limpo.'], ['O véu se rasga.']),
  '3cria': (['Uma sombra! Uma sombra!'], ['Apagou!'], ['Tão escuro...']),
  '3medico': (['Você está doente de medo.'], ['Agora não dói mais.'], ['Perdoo você.']),
  '3atirador': (['Vi você antes de você chegar.'], ['Como eu previ.'], ['Isso... eu não vi.']),
  '3incendiario': (['Feche os olhos.'], ['Claro demais para ele.'], ['A noite... vence.']),
  '3guardiao': (['A luz fechou a porta.'], ['Negado.'], ['O disco... partiu.']),
  '3granadeiro': (['Vou acender um sol para você.'], ['Bonito, não foi?'], ['Meus sóis... se põem.']),
  '3bruto': (['O julgamento chegou.'], ['Culpado.'], ['Quem... julga o juiz?']),
  '3chefe': (['Nada pessoal. O mundo só fica mais bonito sem você.'], [], []),
}
# O comandante adversário fala no começo (v), ao lançar a bomba (n), com a sede em perigo (b), quando vence (w) e quando perde (l)
CHEFES = {
  '0': ('cadu', .84, 1.06, RADIO, 'Bomba a caminho. Eu avisei.', 'Estão batendo na nossa porta! Todos para a Central!', 'Acabou. Recolham os seus feridos.', 'Boa luta, comandante. Hoje foi sua.'),
  '1': ('cadu', .7, 1.12, PEDRA, 'Olhe para o céu. É a montanha que cai.', 'Você ousa rachar a Cratera?', 'Tudo volta a ser pedra.', 'A pedra... também cansa.'),
  '2': ('cadu', .82, 1.1, FUNGO, 'O grande esporo caiu do galho. Abra a boca.', 'Você machucou a raiz! Todos! Todos! Todos!', 'Que jardim lindo você vai dar.', 'Você cortou o caule. A raiz continua aí embaixo.'),
  '3': ('faber', .92, 1.15, LUZ, 'Vai nascer uma estrela. Bem em cima de você.', 'O Trono treme. Que atrevimento.', 'Enfim, silêncio.', 'Então a noite também sabe vencer.'),
}
for _k, (_v, _a, _d) in INIMIGO.items():
    if _k.endswith('chefe'):
        _b, _t, _r, _e, *_f = CHEFES[_k[0]]
        FALAS['i' + _k] = (_b, _t, _r, _e, {'v': _v, 'n': _f[:1], 'b': _f[1:2], 'w': _f[2:3], 'l': _f[3:]})
        continue
    _s = FALAS.get(_k) or {'0': ('faber', .74, 1.1, ROBO), '1': ('cadu', .66, 1.12, PEDRA), '2': ('cadu', .68, 1.15, FUNGO), '3': ('faber', .72, 1.2, LUZ)}[_k[0]]
    FALAS['i' + _k] = (*_s[:4], {'v': _v, 'k': _a, 'd': _d})


def ff(*a, **k):
    return subprocess.run(['ffmpeg', '-v', 'error', '-nostdin', '-y', *a], check=True, **k)


def junta(pcm, idx, cat, texto, t, x):
    """Mesmo volume para todas: corta o silêncio das pontas, normaliza pela média e limita os picos."""
    import numpy as np
    x = x / (np.max(np.abs(x)) + 1e-9) * .8
    som = np.flatnonzero(np.abs(x) > .012)
    x = x[max(0, som[0] - 400):som[-1] + 1800].copy()
    x[-1500:] *= np.linspace(1, 0, 1500)
    fala = x[np.abs(x) > .01]
    x = np.tanh(x * .16 / max(1e-4, np.sqrt(np.mean(fala ** 2)))) * .95
    d = len(x) / TAXA
    idx.setdefault(cat, []).append([round(t, 3), round(d, 3), texto])
    pcm += (x * 32767).astype('<i2').tobytes() + bytes(int(PAUSA * TAXA) * 2)
    return pcm, len(pcm) / 2 / TAXA


def no_radio(x, r):
    """Aperta o botão, fala, solta: chiado baixo atrás da voz e o estalo do canal fechando."""
    import numpy as np
    n, ini, fim = len(x), int(.05 * TAXA), int(.09 * TAXA)
    y = np.concatenate([np.zeros(ini), x / (np.max(np.abs(x)) + 1e-9), np.zeros(fim)])
    f = np.fft.rfftfreq(len(y), 1 / TAXA)
    chiado = np.fft.irfft(np.fft.rfft(r.normal(0, 1, len(y))) * ((f > 500) & (f < 4200)), len(y))
    chiado /= np.std(chiado)
    nivel = np.full(len(y), .007)
    nivel[:ini] = .03 * np.linspace(1, .3, ini)
    nivel[ini + n:] = .055 * np.exp(-np.arange(fim) / TAXA / .035)
    return y + chiado * nivel


def altura(x, f):
    """A mesma fala numa garganta maior (f < 1) ou menor (f > 1), sem mudar a duração."""
    import numpy as np
    f, tempo = min(1.7, max(.42, f)), []
    k = 1 / f
    while k > 2:
        tempo, k = tempo + ['atempo=2'], k / 2
    cru = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(TAXA), '-ac', '1', '-i', '-', '-af', ','.join([f'asetrate={int(TAXA * f)}', f'aresample={TAXA}', *tempo, f'atempo={k:.4f}']), '-f', 'f32le', '-'],
                         input=x.astype('<f4').tobytes(), stdout=subprocess.PIPE, check=True).stdout
    y = np.frombuffer(cru, '<f4').astype(float)
    return np.pad(y, (0, max(0, len(x) - len(y))))[:len(x)]


# Nome próprio de cada personagem, igual ao que aparece no jogo; vira o nome do arquivo.
TIPOS = 'coletor soldado tanque moto caca cria medico atirador incendiario bruto chefe guardiao granadeiro'.split()
NOMES = {'0': 'colonia coletor soldado tanque moto caca galgo medico atirador incendiario bruto comandante guardiao granadeiro',
         '1': 'basalto cavador lasca ariete rastro cinza estilha ambar agulhao fornalha bruto comandante muralha geiser',
         '2': 'micelio colhedor esporo carapaca saltador revoada larvim seiva ferrao acido colosso comandante tronco trufa',
         '3': 'aureola servo vigilia pilar cometa veu centelha graca olhar fulgor juizo comandante egide nova'}


# Elenco das missões: as falas são lidas de public/sim.js (ELENCO e MISSOES), para o texto existir num lugar só.
ELENCO = {'duarte': ('cadu', .86, 1.04, '0', RADIO), 'bento': ('cadu', .81, 1.02, '0', CASCO), 'jonas': ('faber', .87, 1.02, '0', RADIO), 'rafa': ('cadu', .96, .92, '0', CABINE),
          'lia': ('cadu', 1.26, 1.04, '0', RADIO_F), 'dora': ('faber', 1.3, .92, '0', RADIO_F), 'taina': ('cadu', 1.32, .9, '0', CABINE_F),
          'brasa': ('cadu', .66, 1.12, '1', None), 'raiz': ('faber', .8, 1.12, '2', None), 'aurora': ('faber', 1.0, 1.12, '3', None),
          'cisco': ('cadu', .98, .95, '1', None), 'fagulha': ('cadu', .9, .8, '1', None), 'broto': ('cadu', 1.12, .98, '2', None), 'tora': ('cadu', .82, 1.2, '2', None),
          'lume': ('cadu', 1.2, 1.0, '3', None), 'vesper': ('faber', .84, 1.08, '3', None)}


# O cadu aguenta descer até 80 Hz e continuar claro; o faber embola abaixo de 110, e o jonas fica só com o tom.
# Altura da voz dos homens da Colônia, em Hz. O tom lá de cima muda o tamanho da garganta; este só desce a nota, sem arrastar a fala.
NATURAL = {'faber': 136, 'cadu': 122}
GRAVE = {'0coletor': 104, '0soldado': 94, '0tanque': 86, '0moto': 107, '0caca': 99, '0cria': 81, '0medico': 102, '0atirador': 89, '0incendiario': 92, '0guardiao': 85, '0granadeiro': 97, '0bruto': 78, '0chefe': 86,
         'hduarte': 88, 'hbento': 81, 'hrafa': 105}


def falas_do_elenco():
    js = "const F=require('./public/sim.js'),o={};F.MISSOES.forEach((m,i)=>m.passos.forEach((p,n)=>{if(p.fala)(o[p.fala[0]]=o[p.fala[0]]||{})[i+'.'+n]=[p.fala[1]]}));console.log(JSON.stringify(o))"
    por = json.loads(subprocess.run(['node', '-e', js], cwd=os.path.join(RAIZ, '..'), stdout=subprocess.PIPE, check=True).stdout.decode('utf-8'))
    for quem, falas in por.items():
        base, tom, dur, _, efeito = ELENCO[quem]
        FALAS['h' + quem] = (base, tom, dur, efeito, falas)


falas_do_elenco()


def arquivo(chave):
    if chave[0] == 'h':
        return 'elenco_' + chave[1:]
    faccao, *nomes = NOMES[chave.lstrip('i')[0]].split()
    return f"{faccao}_{nomes[TIPOS.index(chave.lstrip('i')[1:])]}" + ('_inimigo' if chave[0] == 'i' and not chave.endswith('chefe') else '')


def personagem(args):
    chave, modelos = args
    import numpy as np
    import criaturas as cr
    from piper import PiperVoice, SynthesisConfig
    raca = ELENCO[chave[1:]][3] if chave[0] == 'h' else chave.lstrip('i')[0]  # só a Colônia (0) tem voz de gente
    base, tom, dur, efeito, falas = FALAS[chave]
    voz = PiperVoice.load(os.path.join(modelos, base + '.onnx'))
    # A mudança de tom por reamostragem altera a velocidade; a duração pedida ao modelo compensa.
    cfg = SynthesisConfig(length_scale=dur * tom, noise_scale=.62, noise_w_scale=.75)
    pcm, idx, t = bytearray(), {}, 0.
    with tempfile.TemporaryDirectory() as tmp:
        for cat, textos in falas.items():
            for texto in textos:
                if raca != '0':
                    r = cr.semente(chave + cat + texto)
                    x = np.concatenate([np.frombuffer(c.audio_int16_bytes, '<i2') for c in voz.synthesize(texto, SynthesisConfig(length_scale=dur * 1.12, noise_scale=.7, noise_w_scale=.85))]) / 32768
                    x = np.interp(np.arange(int(len(x) * TAXA / voz.config.sample_rate)) * voz.config.sample_rate / TAXA, np.arange(len(x)), x)
                    x = {'1': cr.basalto, '2': cr.micelio, '3': cr.aureola}[raca](np.pad(x, 1500), tom, r, altura, **({} if raca != '3' or chave[0] == 'h' or chave.endswith('cria') else {'garganta': .85}))
                    pcm, t = junta(pcm, idx, cat, texto, t, x)
                    continue
                wav = os.path.join(tmp, 'f.wav')
                with wave.open(wav, 'wb') as w:
                    voz.synthesize_wav(texto, w, syn_config=cfg)
                with wave.open(wav) as w:
                    sr = w.getframerate()
                corta = 'silenceremove=start_periods=1:start_threshold=-45dB'
                nota = GRAVE.get(chave.lstrip('i'))
                desce = f'rubberband=pitch={nota / NATURAL[base] / tom:.4f}:formant=preserved:pitchq=quality,' if nota else ''
                filtro = (f'{corta},areverse,{corta},areverse,asetrate={int(sr * tom)},aresample={TAXA},'
                          f'{desce}apad=pad_dur=0.12,{efeito},aresample={TAXA}')
                bruto = ff('-i', wav, '-af', filtro, '-ac', '1', '-f', 's16le', '-', stdout=subprocess.PIPE).stdout
                x = np.frombuffer(bruto, '<i2').astype(float) / 32768
                som = np.flatnonzero(np.abs(x) > .012 * np.max(np.abs(x)))
                x = x[max(0, som[0] - 300):som[-1] + 900]
                pcm, t = junta(pcm, idx, cat, texto, t, no_radio(x, cr.semente(chave + cat + texto)) if efeito in (RADIO, CABINE) else x)
    ff_in = ['-f', 's16le', '-ar', str(TAXA), '-ac', '1', '-i', '-']
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *ff_in, '-b:a', '56k', os.path.join(RAIZ, 'a', 'voz', arquivo(chave) + '.mp3')],
                   input=bytes(pcm), check=True)
    return chave, {'arq': arquivo(chave), **idx}


if __name__ == '__main__':
    modelos, quais = sys.argv[1], [c for q in sys.argv[2:] for c in ([k for k in FALAS if k[0] == 'h'] if q == 'elenco' else [q])] or list(FALAS)
    os.makedirs(os.path.join(RAIZ, 'a', 'voz'), exist_ok=True)
    saida, cab = os.path.join(RAIZ, 'vozes.js'), 'globalThis.FVV = '
    indice = {}
    if os.path.exists(saida):
        with open(saida, encoding='utf-8') as f:
            indice = json.loads(f.read().split(cab, 1)[1].rstrip().rstrip(';'))
    with ProcessPoolExecutor(4) as ex:
        for chave, idx in ex.map(personagem, [(c, modelos) for c in quais]):
            indice[chave] = idx
            print(idx['arq'], sum(len(v) for c, v in idx.items() if c != 'arq'), 'falas')
    with open(saida, 'w', encoding='utf-8', newline='\n') as f:
        f.write('/* Gerado por ferramentas/vozes.py: [início, duração, texto], em segundos, de cada fala em a/voz/. */\n')
        f.write(cab + json.dumps(indice, ensure_ascii=False, separators=(',', ':')) + ';\n')
