import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createMatcher,match} from './match.js'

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
test('reconhece volta espontânea ao refrão e protege versos antigos',()=>{
  const repeat=align(5,lines[5]+' '+lines[0],map)
  assert.equal(repeat.index,0)
  assert.equal(repeat.repeat,true)
  assert.equal(repeat.certain,true)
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
