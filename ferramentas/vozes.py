"""Gera as falas das unidades: public/a/voz/<equipe><unidade>.mp3 e o índice public/vozes.js.

Só é preciso rodar de novo ao mudar textos ou timbres. Requer ffmpeg no PATH e `pip install piper-tts`.
Baixe os modelos faber e cadu (pt_BR, medium, dados CC0) de https://huggingface.co/rhasspy/piper-voices
e salve como faber.onnx, faber.onnx.json etc. numa pasta. Uso:

    python ferramentas/vozes.py PASTA_DOS_MODELOS [chave ...]      (ex.: 0soldado 1tanque)
"""
import json, os, subprocess, sys, tempfile, wave
from concurrent.futures import ProcessPoolExecutor

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public')
TAXA, PAUSA = 44100, .35

# Efeitos por facção: a Colônia fala pelo rádio; o Basalto ressoa dentro da pedra.
RADIO = 'highpass=f=320,lowpass=f=3600,acompressor=threshold=0.08:ratio=6:makeup=2,acrusher=bits=9:mix=0.25:mode=log'
CABINE = 'highpass=f=480,lowpass=f=2900,acompressor=threshold=0.06:ratio=9:makeup=2,acrusher=bits=8:mix=0.4:mode=log'
CASCO = 'highpass=f=110,lowpass=f=5500,acompressor=threshold=0.08:ratio=4:makeup=2,aecho=0.9:0.5:19:0.18'
PEDRA = 'bass=g=5:f=140,chorus=0.8:0.8:31:0.3:0.3:1.6,aecho=0.9:0.5:60|110:0.2|0.1,lowpass=f=5200'
BRASA = 'tremolo=f=27:d=0.25,aecho=0.9:0.5:35|80:0.2|0.1,lowpass=f=6000'
# Micélio borbulha e sussurra; Auréola soa como coro numa sala de vidro
FUNGO = 'vibrato=f=6:d=0.35,aphaser=in_gain=0.6:out_gain=0.8:delay=3:decay=0.5:speed=0.7,aecho=0.9:0.5:24|47:0.25|0.15,lowpass=f=4800'
LUZ = 'chorus=0.7:0.8:22|37:0.35|0.3:0.4|0.7:1.5|2,aecho=0.85:0.6:90|180|290:0.28|0.18|0.1,highpass=f=170'
ROBO = 'flanger=delay=3:depth=1:regen=30:speed=0.2:width=45,tremolo=f=50:d=0.3,acrusher=bits=8:mix=0.25:mode=log,highpass=f=200'

# voz base, tom (1 = original; muda também o timbre), duração (maior = mais lento), efeito, falas
# p: ficou pronto, t: entrou na fila, s: selecionado, o: ordem, a: ataque, c: construir ou socorrer, x: clicado demais
FALAS = {
  '0coletor': ('cadu', 1.1, .95, RADIO, {
    'p': ['Coletor na área. Cadê o serviço?'], 't': ['Já vou, já vou!'],
    's': ['Pois não, chefe?', 'Broca ligada.', 'O que vai ser agora?'],
    'o': ['Tô indo!', 'Pode deixar.', 'É pra já.'], 'a': ['Com a broca? Tá bom...', 'Sobrou pra mim!'],
    'c': ['Mãos à obra.', 'Vou levantar isso aí.'],
    'x': ['Eu recebo por hora, viu?', 'Se me cutucar de novo, eu entro de greve.']}),
  '0soldado': ('faber', .97, .85, RADIO, {
    'p': ['Soldado pronto pro combate!'], 't': ['Equipando a tropa.'],
    's': ['Na escuta.', 'Às ordens, comandante.', 'Fuzil carregado.'],
    'o': ['Entendido.', 'Em movimento.', 'Deixa comigo.'], 'a': ['Abrindo fogo!', 'Avançar, avançar!'],
    'x': ['Comandante, o inimigo fica pro outro lado.', 'Eu me alistei pra ver o mundo. Só vi poeira.']}),
  '0tanque': ('faber', .8, 1.1, CASCO, {
    'p': ['Tanque em operação. Saiam da frente.'], 't': ['Aquecendo os motores.'],
    's': ['Canhão a postos.', 'Blindagem firme.', 'Diga o alvo.'],
    'o': ['Esteiras rodando.', 'A caminho, sem pressa.', 'Avançando.'], 'a': ['Carregar! Fogo!', 'Vou abrir um buraco neles.'],
    'x': ['Aqui dentro faz cinquenta graus. Seja breve.', 'Não tem buzina. Eu já procurei.']}),
  '0moto': ('cadu', 1.02, .74, CABINE, {
    'p': ['Moto na pista! Bora!'], 't': ['Enchendo o tanque!'],
    's': ['Acelera?', 'Motor quente!', 'Fala rápido!'],
    'o': ['Fui!', 'Já tô lá!', 'Segura essa poeira!'], 'a': ['Vou passar por cima!', 'Pega eles na curva!'],
    'x': ['Parado eu enferrujo, chefe!', 'Capacete eu tenho. Juízo, não.']}),
  '0caca': ('faber', 1.09, .88, CABINE, {
    'p': ['Caça no ar. Céu limpo.'], 't': ['Preparando a decolagem.'],
    's': ['Aqui é o Caça, prossiga.', 'Altitude estável.', 'Asas prontas.'],
    'o': ['Rota confirmada.', 'Copiado, mudando o curso.', 'Voando pra lá.'], 'a': ['Alvo travado!', 'Mergulhando pro ataque!'],
    'x': ['Torre, tem alguém brincando com o rádio.', 'Daqui de cima, você parece bem pequeno.']}),
  '0cria': ('cadu', .95, 1.05, ROBO, {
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
  '0medico': ('cadu', 1.06, .98, RADIO, {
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
  '0atirador': ('faber', 0.92, 1.08, RADIO, {
    'p': ['Atirador em posição.'], 't': ['Regulando a luneta.'],
    's': ['Vento fraco.', 'Um tiro basta.', 'No aguardo.'], 'o': ['Mudando de posição.', 'Sem barulho.', 'Já fui.'],
    'a': ['Respira... e atira.', 'Alvo na mira.'],
    'x': ['Você está na frente da minha luneta.', 'Shhh. Estou contando o vento.']}),
  '0incendiario': ('cadu', 0.93, 0.85, CABINE, {
    'p': ['Quem pediu churrasco?'], 't': ['Enchendo os tanques.'],
    's': ['Tá quente aqui?', 'Chama piloto acesa!', 'Fala, que eu queimo!'], 'o': ['Abram caminho!', 'Tô chegando!', 'Bora esquentar!'],
    'a': ['Queima! Queima!', 'Ao ponto ou bem passado?'],
    'x': ['Não fume perto de mim.', 'Perdi as sobrancelhas de novo.']}),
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


def ff(*a, **k):
    return subprocess.run(['ffmpeg', '-v', 'error', '-nostdin', '-y', *a], check=True, **k)


def personagem(args):
    chave, modelos = args
    from piper import PiperVoice, SynthesisConfig
    base, tom, dur, efeito, falas = FALAS[chave]
    voz = PiperVoice.load(os.path.join(modelos, base + '.onnx'))
    # A mudança de tom por reamostragem altera a velocidade; a duração pedida ao modelo compensa.
    cfg = SynthesisConfig(length_scale=dur * tom, noise_scale=.75, noise_w_scale=.9)
    pcm, idx, t = bytearray(), {}, 0.
    with tempfile.TemporaryDirectory() as tmp:
        for cat, textos in falas.items():
            for texto in textos:
                wav = os.path.join(tmp, 'f.wav')
                with wave.open(wav, 'wb') as w:
                    voz.synthesize_wav(texto, w, syn_config=cfg)
                with wave.open(wav) as w:
                    sr = w.getframerate()
                corta = 'silenceremove=start_periods=1:start_threshold=-45dB'
                filtro = (f'{corta},areverse,{corta},areverse,asetrate={int(sr * tom)},aresample={TAXA},'
                          f'apad=pad_dur=0.12,{efeito},aresample={TAXA}')
                bruto = ff('-i', wav, '-af', filtro, '-ac', '1', '-f', 's16le', '-', stdout=subprocess.PIPE).stdout
                # Mesmo volume para todas: normaliza pela média e limita os picos
                import numpy as np
                x = np.frombuffer(bruto, '<i2').astype(float) / 32768
                fala = x[np.abs(x) > .01]
                x = np.tanh(x * .16 / max(1e-4, np.sqrt(np.mean(fala ** 2)))) * .95
                bruto = (x * 32767).astype('<i2').tobytes()
                d = len(bruto) / 2 / TAXA
                idx.setdefault(cat, []).append([round(t, 3), round(d, 3)])
                pcm += bruto + bytes(int(PAUSA * TAXA) * 2)
                t = len(pcm) / 2 / TAXA
    ff_in = ['-f', 's16le', '-ar', str(TAXA), '-ac', '1', '-i', '-']
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *ff_in, '-b:a', '56k', os.path.join(RAIZ, 'a', 'voz', chave + '.mp3')],
                   input=bytes(pcm), check=True)
    return chave, idx


if __name__ == '__main__':
    modelos, quais = sys.argv[1], sys.argv[2:] or list(FALAS)
    os.makedirs(os.path.join(RAIZ, 'a', 'voz'), exist_ok=True)
    saida, cab = os.path.join(RAIZ, 'vozes.js'), 'globalThis.FVV = '
    indice = {}
    if os.path.exists(saida):
        with open(saida, encoding='utf-8') as f:
            indice = json.loads(f.read().split(cab, 1)[1].rstrip().rstrip(';'))
    with ProcessPoolExecutor(4) as ex:
        for chave, idx in ex.map(personagem, [(c, modelos) for c in quais]):
            indice[chave] = idx
            print(chave, sum(map(len, idx.values())), 'falas')
    with open(saida, 'w', encoding='utf-8', newline='\n') as f:
        f.write('/* Gerado por ferramentas/vozes.py: [início, duração] em segundos de cada fala em a/voz/. */\n')
        f.write(cab + json.dumps(indice, separators=(',', ':')) + ';\n')
