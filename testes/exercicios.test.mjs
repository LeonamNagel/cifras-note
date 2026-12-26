import test from 'node:test'
import assert from 'node:assert/strict'
import {plans,lows,bases,notesOf,roundTime,minutes,validWarmup} from '../app/exercicios.js'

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
  assert.ok(minutes('quick')<=5)
  assert.ok(minutes('full')>minutes('quick')*2)
  assert.ok(validWarmup({plan:'quick',low:45}))
  for(const bad of [null,[],{plan:'toString',low:48},{plan:'quick',low:46},{plan:'x',low:48}])assert.ok(!validWarmup(bad))
})
