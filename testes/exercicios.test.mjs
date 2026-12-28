import test from 'node:test'
import assert from 'node:assert/strict'
import {plans,lows,bases,notesOf,roundTime,minutes,validWarmup,syllable} from '../app/exercicios.js'

const all=Object.values(plans).flatMap(p=>p.list)

test('cada exercício começa e termina na nota mais grave escolhida',()=>{
  for(const {midi} of lows)for(const item of all.filter(e=>e.steps)){
    const list=bases(item,midi)
    assert.equal(list[0],midi)
    assert.equal(list.at(-1),midi)
    assert.equal(Math.max(...list),midi+item.rise)
    assert.ok(list.every((n,i)=>!i || Math.abs(n-list[i-1])===1),'de meio em meio tom')
    assert.ok(Math.min(...notesOf(item,midi).map(n=>n.midi))===midi,'nada abaixo do limite')
    assert.ok(midi+item.rise+Math.max(...item.steps)<=64,'nada acima do Mi 4')
  }
})

test('as notas cabem na rodada e deixam tempo de respirar',()=>{
  for(const item of all.filter(e=>e.steps)){
    const notes=notesOf(item,48)
    assert.ok(notes[0].at>=1)
    for(let i=1;i<notes.length;i++)assert.ok(notes[i].at>=notes[i-1].at+notes[i-1].long-1e-9)
    assert.ok(roundTime(item)>=notes.at(-1).at)
  }
})

test('o rápido é rápido, e o ajuste guardado é conferido',()=>{
  assert.ok(minutes('quick')<=6)
  assert.ok(minutes('full')>minutes('quick')*2)
  assert.ok(validWarmup({plan:'quick',low:45}))
  for(const bad of [null,[],{plan:'toString',low:48},{plan:'quick',low:46},{plan:'x',low:48}])assert.ok(!validWarmup(bad))
})

test('ninguém corre: o deslize é lento e sobra tempo para respirar',()=>{
  for(const item of all.filter(e=>e.steps)){
    assert.ok(notesOf(item,48)[0].at>=2,item.id)
    assert.ok(item.beat>=(item.slide?2.5:.75),item.id)
  }
})

test('a oitava chega por notas já cantadas, sem salto',()=>{
  const list=plans.full.list,at=list.findIndex(e=>e.id==='oitava'),octave=list[at]
  const top=e=>e.rise+Math.max(...e.steps)
  const before=Math.max(...list.slice(0,at).filter(e=>e.steps).map(top))
  assert.ok(Math.max(...octave.steps)<=before,'a primeira rodada não passa do que já foi cantado')
  assert.ok(top(octave)-before<=2)
  for(const e of list.filter(e=>e.steps && !e.slide))
    assert.ok(e.steps.every((n,i)=>!i || Math.abs(n-e.steps[i-1])<=4),e.id)
})

test('o treino longo tem acorde maior e menor, e a vogal muda a cada rodada',()=>{
  const find=id=>plans.full.list.find(e=>e.id===id)
  assert.deepEqual(find('menor').steps,[0,3,7,3,0])
  assert.deepEqual(find('menor').chord,[0,3,7])
  assert.deepEqual([0,1,2,5,6].map(i=>syllable(find('maior'),i)),['nô','nô','ná','nu','nô'])
  assert.equal(syllable(find('sirene'),4),'uuu')
})

test('os treinos abrem relaxando, sem nota',()=>{
  assert.deepEqual(plans.full.list.slice(0,3).map(e=>e.id),['pescoco','bocejo','vu'])
  for(const {list} of Object.values(plans))assert.ok(!list[0].steps)
})
