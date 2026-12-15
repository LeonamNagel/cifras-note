import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createFollower} from './follower.js'

const text=[
  'Luzes amarelas clareiam o cais',
  'Chegou a barca de madrugada',
  'A janela guardou nossa conversa',
  'No quintal dormia uma estrela de papel entre livros de poemas',
  'Bate o sino lá no alto',
  'Nasce outro domingo na estrada',
  'Roda a saia no terreiro',
  'Pinta o céu de algodão',
  'Chega o trem pela serra',
  'Ouço as rodas nos trilhos'
]
function run(auto=true){
  const rows=text.map((text,i)=>({text,id:'linha'+i,section:i>>2,kind:i>=6?'chorus':'verse',visible:new Map([[i>>2,0]])}))
  const f=createFollower(rows,{columns:1,auto})
  let at=0
  function sing(i,extra={}){
    at+=1500
    return f.feed({at,id:at,text:typeof i==='number'?text[i]:i,final:true,...extra})
  }
  return {f,sing,rows}
}
test('amigo bêbado: uma frase exclusiva distante não vira, a sequência recupera',()=>{
  const {f,sing}=run()
  sing(0)
  assert.equal(sing(8).page,0)
  assert.equal(f.inspect().confirmed,0)
  assert.equal(sing(9).page,2)
  assert.equal(f.inspect().confirmed,9)
})
test('saída longa exige palavras finais e a continuação valida o movimento',()=>{
  const {f,sing}=run()
  sing(0);sing(1);sing(2)
  const start=sing('No quintal dormia uma estrela',{final:false,id:'a'})
  assert.equal(start.page,0)
  assert.equal(sing(3,{id:'a'}).move,true)
  assert.equal(f.inspect().lastTurn.verified,false)
  assert.equal(sing(3,{id:'a'}).move,false)
  assert.equal(sing(4).page,1)
  assert.equal(f.inspect().lastTurn.verified,true)
})
test('silêncio, conversa e palavra isolada não viram a página',()=>{
  const {f,sing}=run()
  sing(0);sing(1);sing(2)
  f.pause()
  for(const phrase of ['toca raul','mais uma','essa é boa','volta o refrão','cadê a cerveja','poemas','olha aqui no quintal'])
    assert.equal(sing(phrase).page,0)
  assert.equal(f.feed({text:text[3],at:31000,id:67,final:true}).page,1)
})
test('intervenção manual descarta o segmento pendente mesmo que seja reescrito',()=>{
  const {f,sing}=run()
  sing(0);sing(1);sing(2)
  for(let i=0;i<8;i++)sing('No quintal dormia uma '+(i%2?'estrela':'estrelinha'),{id:'a',final:false})
  f.seek(1,0,17000)
  assert.equal(sing('agora '+text[3],{id:'a'}).confirmed,1)
  assert.equal(sing(2).confirmed,2)
})
test('refaz a distribuição sem perder a identidade e respeita viradas desligadas',()=>{
  const {f,sing,rows}=run(false)
  for(let i=0;i<=4;i++)assert.equal(sing(i).page,0)
  assert.equal(f.inspect().confirmed,3)
  const resized=rows.map((r,i)=>({...r,visible:new Map([[i>>1,0]])}))
  assert.equal(f.reflow(resized,{page:1,columns:1}).confirmed,3)
})
test('duas frases coerentes de um refrão permitem retorno espontâneo',()=>{
  const {f,sing}=run()
  f.seek(8,2,0)
  sing(9)
  assert.equal(sing(6).move,false)
  assert.equal(sing(7).confirmed,7)
})
