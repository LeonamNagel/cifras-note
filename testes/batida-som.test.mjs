import test from 'node:test'
import assert from 'node:assert/strict'
import {strokes,rhythms,clip,timing,count,strings,sweep,fileName} from '../app/batida.js'
import {compact} from '../ferramentas/batidas.mjs'
import {videoFor} from '../app/videos.js'

const steps=(tempos,textos)=>tempos.map((tempo,i)=>({tempo,tipo:1,texto:textos[i]}))
const down='Batida normal para baixo',up='Batida normal para cima'

test('junta a batida numa linha e recusa o que não conhece',()=>{
  const passos=steps(['1','x','2','x','3','x','4','x'],[down,'',down,up,'',up,down,up])
  assert.deepEqual(compact({nome:'Ritmo Padrão',bpm:93,passos}),{nome:'Ritmo Padrão',bpm:93,tempos:4,passos:'d.du.udu'})
  // A pausa omitida no fim volta. No meio do caminho, recusa.
  const four=['1','x','x','x','2','x','x','x'],hits=[down,'','',up,down,'',up,'']
  assert.equal(compact({nome:'a',bpm:93,passos:steps(four.slice(0,7),hits)}).passos,'d..ud.u.')
  assert.equal(compact({nome:'a',bpm:93,passos:steps(four.slice(0,5),hits)}).passos,'d..ud...')
  assert.throws(()=>compact({nome:'a',bpm:93,passos:steps(four.slice(0,6),hits)}),/fora do lugar/)
  assert.throws(()=>compact({nome:'a',bpm:93,passos:steps(['1','x'],['Rasgueado',''])}),/desconhecido/)
  assert.throws(()=>compact({nome:'a',bpm:93,passos:steps(['x','1','x','2'],[down,up,up,up])}),/fora do lugar/)
  assert.throws(()=>compact({nome:'a',bpm:null,passos}),/Andamento/)
})
test('a volta dura os tempos certos no andamento da música',()=>{
  const eighths={bpm:120,tempos:4,passos:'d.du.udu'}
  assert.deepEqual(timing(eighths),{step:.25,long:2})
  assert.equal(timing(eighths,60).long,4)
  assert.equal(timing({bpm:60,tempos:4,passos:'d...d.dud...d.du'}).step,.25)
  assert.deepEqual([0,1,2,3].map(i=>count(eighths,i)),['1','e','2','e'])
  assert.deepEqual([0,1,2,3].map(i=>count({tempos:4,passos:'d...d.dud...d.du'},i)),['1','','e',''])
  assert.deepEqual([0,1,2].map(i=>count({tempos:4,passos:'d.ud.ud.ud.u'},i)),['1','',''])
})
test('toca as cordas do desenho, com o capo somado',()=>{
  assert.deepEqual(strings('Em',{}),[40,47,52,55,59,64])
  assert.deepEqual(strings('Em',{capo:2}),[42,49,54,57,61,66])
  const am=strings('Am',{})
  assert.equal(am[0],null)
  assert.deepEqual(sweep(am,strokes.d).map(n=>n.string),[1,2,3,4,5])
  assert.deepEqual(sweep(am,strokes.u).map(n=>n.string),[5,4,3,2])
  assert.deepEqual(sweep(am,strokes.b).map(n=>n.string),[1,2,3])
  assert.deepEqual(sweep(am,strokes.A).map(n=>n.string),[5,4,3])
})
test('sem batida própria, vale a da outra versão da mesma música',()=>{
  const index={'a--b':{v:'v1'},'a--b--simplificada':{b:[1]},'a--bc':{b:[2]},'a--bc--simplificada':{b:[3],v:'v2'}}
  assert.deepEqual(rhythms(index,{slug:'a/b',variant:'main'}),[1])
  assert.deepEqual(rhythms(index,{slug:'a/bc',variant:'simplificada'}),[3])
  assert.deepEqual(rhythms(index,{slug:'a/x',variant:'main'}),[])
  assert.deepEqual(rhythms(index,{id:'minha',slug:'a/b'}),[])
  assert.equal(clip(index,{slug:'a/b',variant:'simplificada'}),'v1')
  assert.equal(fileName({slug:'a/b',variant:'simplificada--k'}),'a--b--simplificada--k')
})
test('o clipe sem tom medido só entra sem vídeo escolhido nem conferido',()=>{
  assert.deepEqual(videoFor('x/y','main',null,'6hzrDeceEKc'),{id:'6hzrDeceEKc',desvio:0,conferir:true})
  assert.equal(videoFor('oasis/wonderwall','main',null,'outrooutro1').conferir,undefined)
  assert.equal(videoFor('x/y','main',{id:'j9tAJ3ZyLMY'},'6hzrDeceEKc').id,'j9tAJ3ZyLMY')
  assert.equal(videoFor('x/y','main',null,null),null)
})
