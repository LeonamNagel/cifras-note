import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createCounter,summarize,validPlays,wasPlayed,LIMITS} from '../app/tocadas.js'
import {restore} from '../app/storage.js'

let n=0
function setup(list=[]){
  let saved=list
  const counter=createCounter({load:()=>saved,save:x=>{saved=x},makeId:()=>'p'+n++})
  return {counter,saved:()=>saved}
}
const song=id=>({song:id,name:id.toUpperCase(),artist:'Artista '+id,tone:'G',version:'main'})
function run(counter,from,seconds,active=true){
  for(let t=5;t<=seconds;t+=5)counter.tick(from+t*1000,active)
  return from+seconds*1000
}

test('conta tempo, versos diferentes, viradas e até onde foi',()=>{
  const {counter,saved}=setup()
  counter.open(song('a'),0)
  counter.view(0,4,0)
  counter.verse('0-1',1);counter.verse('0-2',2);counter.verse('0-1',3)
  let now=run(counter,0,100)
  counter.view(1,4,now)
  counter.view(1,6,now)
  counter.open(song('b'),now)
  const [p]=saved()
  assert.deepEqual([p.seconds,p.verses,p.turns,p.reach],[100,2,1,50])
  assert.ok(wasPlayed(p))
  assert.ok(validPlays(saved()))
})

test('tela parada, escondida ou suspensa não conta tempo',()=>{
  const {counter,saved}=setup()
  counter.open(song('a'),0)
  let now=run(counter,0,600)
  now=run(counter,now,60,false)
  counter.touch(now)
  counter.tick(now+3600000,true)
  counter.flush()
  assert.equal(saved()[0].seconds,LIMITS.idle/1000)
})

test('engano rápido e música reaberta sozinha ficam de fora',()=>{
  const {counter,saved}=setup()
  counter.open(song('a'),0,true)
  let now=run(counter,0,60)
  counter.open(song('b'),now)
  now=run(counter,now,5)
  counter.open(song('c'),now)
  now=run(counter,now,30)
  counter.flush()
  assert.deepEqual(saved().map(p=>p.song),['c'])
})

test('recarregar continua a mesma vez, e trocar a versão também',()=>{
  const first=setup()
  first.counter.open(song('a'),0)
  first.counter.verse('0-1',0)
  run(first.counter,0,60)
  first.counter.open({...song('a'),version:'simplificada'},60000)
  first.counter.flush()
  const second=setup(first.saved())
  second.counter.open(song('a'),70000,true)
  run(second.counter,70000,40)
  second.counter.flush()
  assert.equal(second.saved().length,1)
  assert.equal(second.saved()[0].seconds,100)
  const later=setup(first.saved())
  later.counter.open(song('a'),LIMITS.resume+70000,true)
  later.counter.verse('0-1',LIMITS.resume+70000)
  run(later.counter,LIMITS.resume+70000,40)
  later.counter.flush()
  assert.equal(later.saved().length,2)
})

test('apagar durante a música recomeça a contagem',()=>{
  const {counter,saved}=setup()
  counter.open(song('a'),0)
  run(counter,0,100)
  counter.drop(100000)
  run(counter,100000,20)
  counter.flush()
  assert.equal(saved()[0].seconds,20)
})

const play=(id,seconds,extra={})=>({id:id+seconds+Math.random(),...song(id),at:1,until:2,seconds,verses:3,turns:0,reach:50,...extra})
test('resumo ordena por vezes e separa largadas, sugestões e não tocadas',()=>{
  const list=[play('a',100),play('a',110),play('b',600),play('c',20),play('c',30),play('d',300,{verses:0})]
  const catalog=['a','b','c','d'].map(song)
  const s=summarize(list,catalog)
  assert.deepEqual(s.songs.map(x=>[x.song,x.times,x.seconds]),[['a',2,210],['b',1,600]])
  assert.deepEqual([s.times,s.seconds],[3,810])
  assert.deepEqual(s.wanted.map(x=>[x.name,x.available]),[['Artista a',1]])
  assert.deepEqual(s.dropped.map(x=>x.song),['c'])
  assert.deepEqual(s.unplayed.map(x=>x.song),['c','d'])
})

test('backup leva o histórico, junta sem repetir e recusa dados estranhos',()=>{
  const mine=play('a',100),other=play('b',200)
  const store=new Map([['cifras:history',JSON.stringify([mine])]])
  const storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}
  restore({format:'cifras-note-1',entries:{'cifras:history':[mine,other],'cifras:historyOn':true}},storage)
  assert.equal(JSON.parse(store.get('cifras:history')).length,2)
  assert.throws(()=>restore({format:'cifras-note-1',entries:{'cifras:history':[{id:'x',seconds:'muito'}]}},storage))
})
