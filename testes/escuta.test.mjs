import test from 'node:test'
import assert from 'node:assert/strict'
import {settled} from '../app/escuta.js'

const say=(transcript,confidence,isFinal=true)=>Object.assign([{transcript,confidence}],{isFinal})
const read=list=>settled(list).map(r=>[r[0].transcript,r.isFinal])

test('as cópias crescentes do Android viram uma fala só, ainda aberta',()=>{
  assert.deepEqual(read([say('canta',0),say('canta que',0),say('canta que a rua',0)]),[['canta que a rua',false]])
})
test('a versão confirmada substitui os rascunhos',()=>{
  assert.deepEqual(read([say('canta',0),say('canta que',0),say('canta que a rua',.9)]),[['canta que a rua',true]])
})
test('depois de uma fala confirmada, só o texto novo conta',()=>{
  assert.deepEqual(read([say('sol na areia',.9),say('sol na areia vento',0),say('sol na areia vento no mar',0)]),
    [['sol na areia',true],['vento no mar',false]])
  assert.deepEqual(read([say('sol na areia',.9),say('sol na areia',.9)]),[['sol na areia',true]])
})
test('palavra parecida não é continuação, e texto vazio some',()=>{
  assert.deepEqual(read([say('sol',.9),say('solta a voz',0),say(' ',0)]),[['sol',true],['solta a voz',false]])
})
test('parciais comuns passam como estão',()=>{
  assert.deepEqual(read([say('vem vindo',.8,false),say('esse violão',.4,false)]),[['vem vindo',false],['esse violão',false]])
})
