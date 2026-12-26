import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createMatcher,createSearch,createRecovery,createForeign,createCrowd,createTwins,createChant,createRefrain,isChant,match,words} from '../app/match.js'

// Frases próprias para testar o alinhamento sem microfone, rede nem acervo.
const lines=[
  'Rasga a noite sem estrelas',
  'Canta a lua pela rua',
  'Deixo a casa em silêncio',
  'Fui buscar tua canoa',
  'Deram flores para o rio',
  'Meu caminho passa longe'
]
const map={sections:[1,1,2,2,3,3],kinds:['chorus','chorus','verse','verse','verse','verse']}
const align=createMatcher(lines)

test('começa no meio, aceita vogal sustentada, contração e pronúncia',()=>{
  assert.equal(match(lines,-1,'deram flooores pra o rio'),4)
  assert.equal(match(lines,1,'deixo a cassa em silencio'),2)
  assert.equal(match(['Você estava cantando na varanda'],-1,'cê tava cantando na varanda'),0)
})
test('retoma a sequência depois de ruído, palavra errada ou omitida',()=>{
  assert.equal(match(lines,1,'o violão deixa a casa em silêncio'),2)
  assert.equal(match(lines,0,'rasga a noite com estrelas'),0)
  assert.equal(match(lines,0,'rasga noite sem estrelas'),0)
  assert.equal(match(lines,1,'meu caminho passa longe'),5)
})
test('não avança por ruído, conversa, palavra solta ou coincidência genérica',()=>{
  for(const phrase of ['','á á á á','rio','eu te','vamos afinar agora','rasga a noite sem estrelas eu queria uma rua']){
    assert.equal(align(0,phrase,map),null)
  }
})
test('não confunde repetição escrita com a próxima ocorrência',()=>{
  const song=[...lines,...lines]
  assert.equal(match(song,0,lines[0]),0)
  assert.equal(match(song,5,lines[0]),6)
  assert.equal(match(song,5,lines[5]+' '+lines[0]+' '+lines[1]),7)
})
test('só retoma um refrão anterior quando o cursor é reposicionado',()=>{
  assert.equal(align(5,lines[5]+' '+lines[0],map),null)
  assert.equal(align(0,lines[0],map).index,0)
  assert.equal(align(5,lines[2],map),null)
  assert.equal(align(5,'rasga a noite',map),null)
})
test('evita virada em reconhecimento fraco, rápido demais ou ambíguo',()=>{
  assert.ok(!align(0,lines[4],{...map,confidence:.2})?.certain)
  assert.ok(!align(0,lines[4],{...map,rapid:true})?.certain)
  assert.equal(match([...lines,lines[5]],0,lines[5]),-1)
})
test('reancora na página manual sem saltar para a primeira repetição',()=>{
  const repeated=createMatcher([...lines,...lines])
  assert.equal(repeated(-1,lines[0],{first:6}).index,6)
  assert.equal(repeated(-1,lines[4],{first:0,last:2}),null)
})
test('termina com palavras longas iguais no contexto de uma repetição',()=>{
  const song=['Cedinho cedinho na praia','Primeiro mergulho bem cedo']
  assert.equal(match(song,0,'cedinho cedinho na praia'),0)
  assert.equal(match(song,0,'cedinho na praia primeiro mergulho'),1)
})

test('busca global distingue retornos iguais pela frase anterior e pela posição',()=>{
  const repeated='Passarinhos cantam de manhã'
  const song=Array.from({length:8},(_,i)=>['Chega o barco número '+i,repeated]).flat()
  const search=createSearch(song,song.map((_,i)=>Math.floor(i/2)))
  assert.equal(search.map[1].repeats.length,8)
  assert.equal(search(repeated,12)[0].index,13)
  assert.equal(search(song[14]+' '+repeated,0)[0].index,15)
  assert.equal(search(repeated,12).length,5)
})

test('dá mais peso a palavras distintivas e distingue variações do refrão',()=>{
  const search=createSearch(['Meu amor','Meu amor virou saudade','Meu amor virou tempestade'])
  const [full]=search('meu amor virou tempestade',1)
  assert.equal(full.index,2)
  assert.equal(full.unique,1)
  assert.equal(full.progress,4)
  assert.ok(search('virou tempestade')[0].score>search('meu amor')[0].score)
  assert.ok(search('meu amor')[0].score>=.60)
})

test('acomoda emendas, divisões, inversões, fonética e terminações incompletas',()=>{
  assert.deepEqual(words('Vamos para você, estou amando'),words('Vamo pra cê, tô amaaando'))
  const search=createSearch(['Chuva fina molhando caminhos','Passo cedo na esquina'])
  for(const text of ['chuvafina molhando caminhos','chuva fina molhando cami nhos',
    'fina chuva molhando caminhos','xuva fina molhano caminhos','chuva fina molhando cami']){
    const [top]=search(text)
    assert.equal(top.index,0)
    assert.equal(top.hits,4)
    assert.ok(top.score>.7)
  }
})

test('não reutiliza o início de uma frase após conversa ou entre chamadas',()=>{
  const search=createSearch(['Soprando vento forte no mar','Mar mar mar'])
  for(const phrase of ['soprando vento forte no vai buscar a outra cadeira mar',
    'mar mar mar','soprando vento forte no mar que horas são','soprando','']){
    assert.ok(search(phrase).every(hit=>hit.score<.48))
  }
  assert.deepEqual(search('vento forte'),createSearch(['Soprando vento forte no mar','Mar mar mar'])('vento forte'))
})

test('resposta curta fundida com o verso não salta para o refrão final',()=>{
  const verse='Guardei no bolso meu cristal'
  const echo='Meu cristal'
  const chorus=['Uma pedra azul','Um recado desenhado']
  const song=[verse,echo,...chorus,...lines,verse,...chorus]
  const follow=createMatcher(song)
  const kinds=song.map(l=>chorus.includes(l)?'chorus':'verse')
  for(const skip of [[],[1],[1,2]]){
    let cursor=0, heard=verse
    for(let i=1;i<5;i++){
      if(skip.includes(i))continue
      heard+=' '+song[i]
      cursor=follow(cursor,heard,{kinds})?.index
      assert.equal(cursor,i)
    }
  }
})

test('ao recuperar o canto prefere o próximo refrão idêntico mesmo longe',()=>{
  const chorus='Volta a roda da varanda'
  const song=[...lines,...lines,chorus,...lines,chorus]
  const kinds=song.map(l=>l===chorus?'chorus':'verse')
  assert.equal(createMatcher(song)(0,chorus,{kinds}).index,12)
})

test('recupera o verso depois de falhas, sem reaproveitar o que já foi cantado',()=>{
  const recover=createRecovery(['Noite de seda','Na beira do rio','Vento azul','A praia dourada','Vou viajar de madrugada'])
  assert.equal(recover(0,'vento azul barulho','vento azul barulho').index,2)
  assert.equal(recover(0,'praia dorada','praia dorada').index,3)
  assert.equal(recover(0,'vou viajar de madrugada som fora','viajar de madrugada som fora').index,4)
  assert.equal(recover(0,'vento azul ruído','ruído'),null)
  assert.equal(recover(0,'vento azul','vento azul',1),null)
  assert.equal(recover(3,'vento azul','vento azul'),null)
  assert.equal(recover(0,'vento','vento'),null)
})

test('entre versos gêmeos adiante, recupera o mais próximo',()=>{
  const twins=['Minha estrada só meu avô sabe contar','Minha estrada só meu avô minha estrada']
  const recover=createRecovery(['Subi a serra','Yeah','Yeah','Yeah',...twins,'Yeah',...twins])
  const heard='uéu minha estrada só meu avô'
  assert.deepEqual(recover(0,heard,heard,5),{index:4,certain:true})
})

test('pedaço que cabe em vários versos vale para o próximo, na ordem da letra',()=>{
  const song=['Olho para o céu','Faço o caminho de volta quando aprendo a voar','Faço o caminho de volta quando aprendo','Outra coisa']
  const recover=createRecovery(song)
  assert.deepEqual(recover(0,'caminho volta quando','caminho volta quando'),{index:1,certain:true})
  // Duas palavras, ou palavras que também estão no verso atual, ainda esperam confirmação.
  assert.notEqual(recover(0,'o caminho','o caminho')?.certain,true)
  assert.notEqual(recover(1,'caminho volta quando','caminho volta quando')?.certain,true)
  // Conversa no meio não vira certeza.
  assert.notEqual(recover(0,'caminho cerveja volta','caminho cerveja volta')?.certain,true)
})

test('reconhece inglês cantado com sotaque brasileiro só nos próximos versos',()=>{
  const foreign=createForeign(['Subi a serra','Together','Canta a lua pela rua','Highway','Everything is all right','Together'])
  for(const heard of ['together','tu gueda','tugueder','frio chorei tu gueda'])assert.equal(foreign(0,heard)?.index,1,heard)
  for(const heard of ['raiuei','rai way','high way'])assert.equal(foreign(2,heard)?.index,3,heard)
  assert.equal(foreign(3,'evritim is ou rait')?.index,4)
  for(const heard of ['','canta a lua','cadê a cerveja','vamos afinar agora'])assert.equal(foreign(0,heard),null,heard)
  assert.equal(foreign(1,'tu gueda'),null)
  assert.equal(foreign(-1,'together'),null)
})

test('vozes entrelaçadas avançam só com palavras novas dos próximos versos',()=>{
  const crowd=createCrowd(lines)
  assert.equal(crowd(0,'canta rasga pela noite lua rua')?.index,1)
  assert.equal(crowd(1,'deixo lua silêncio casa pela')?.index,2)
  for(const heard of ['','rasga a noite sem estrelas','canta','cadê a cerveja','meu caminho passa longe'])
    assert.equal(crowd(0,heard),null,heard)
  assert.equal(crowd(-1,lines[1]),null)
})

test('trecho repetido com uma palavra trocada não pula para a repetição',()=>{
  const sooner=createTwins(['Vem dançar comigo','Não quero ficar só','Tente e faça desta vida','Outro verso qualquer',
    'Não quero ficar só','Tente a faça desta vida','Não quero ficar só','Tente e faça desta vida agora'])
  assert.equal(sooner(1,5,'tente a'),2,'o próximo verso vem antes da repetição')
  assert.equal(sooner(2,5,'tente a faça'),2,'já está nele')
  assert.equal(sooner(2,7,'desta vida agora'),7,'uma palavra que só a repetição tem libera')
  assert.equal(sooner(1,3,'outro verso'),3)
  assert.equal(sooner(-1,5,'tente'),5)
})

test('verso só de lá lá lá não prende a posição quando o próximo começa',()=>{
  const song=['Fui buscar tua canoa','Alallom, Alalalom','Alalalalomm','Vou remar pro mar aberto','Ô ô ô','Meu caminho passa longe']
  const chant=createChant(song)
  assert.deepEqual(song.map(isChant),[false,true,true,false,true,false])
  for(const line of ['Ela','Lua','Olha a onda','Ele é','Eu e ela'])assert.equal(isChant(line),false,line)
  assert.equal(chant(1,'olá olá'),null)
  assert.equal(chant(1,'vou'),null)
  assert.equal(chant(1,'vou remar').index,3)
  assert.equal(chant(0,'canoa olá olá').index,1)
  assert.equal(chant(0,'vou remar').index,3)
  assert.equal(chant(3,'meu caminho').index,5)
  assert.equal(chant(5,'vou remar'),null)
  // Sem canto no meio, a regra normal decide.
  assert.equal(createChant(lines)(0,'canta a lua'),null)
  // Outras grafias do mesmo canto, e palavras de verdade que não são ele.
  for(const line of ['Allalauee','Lê la la lauê','Larará, lararára','Lalaia, laia, laia','Laiê laia laia'])assert.equal(isChant(line),true,line)
  for(const line of ['Lara','Falará','Arara','Lá fora','Rola','Para lá'])assert.equal(isChant(line),false,line)
  assert.equal(chant(0,'canoa alalaô').index,1)
})

test('no refrão repetido, algo de som parecido leva à próxima repetição',()=>{
  const song=['Todo dia nessa rua','E ela pedia: Ainda é cedo','Cedo, cedo, cedo','E ela pedia: Ainda é cedo','Cedo, cedo, cedo','Ah ela pedia: Ainda é cedo','Hoje a rua terminou','Outra coisa eu comecei']
  const refrain=createRefrain(song)
  assert.equal(refrain(0,'ela fazia linda essa é do céu').index,1)
  const next=refrain(1,'ela fazia linda essa é do céu')
  assert.equal(next.index,3)
  assert(next.same,'quem chama espera o verso atual acabar')
  assert.equal(refrain(3,'ela pediu a linda esse dedo').index,5)
  // Conversa, a última repetição e os versos de fora não andam por som.
  assert.equal(refrain(1,'travou tudo aqui'),null)
  assert.equal(refrain(5,'ela fazia linda essa é do céu'),null)
  assert.equal(refrain(6,'outra coisa'),null)
  assert.equal(refrain(-1,'ela pedia ainda é cedo'),null)
})
