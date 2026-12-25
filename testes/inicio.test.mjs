import test from 'node:test'
import assert from 'node:assert/strict'
import {pick} from '../app/inicio.js'

const songs=Array.from({length:40},(_,i)=>({slug:'a'+i%10+'/m'+i,artist:'Artista '+i%10}))
const key=s=>s.slug
test('sugere metade do que a pessoa já toca, sem repetir artista',()=>{
  const played=new Set(songs.slice(0,20).map(key))
  for(let n=0;n<50;n++){
    const chosen=pick(songs,{known:k=>played.has(k)})
    assert.equal(chosen.length,4)
    assert.equal(chosen.filter(s=>played.has(key(s))).length,2)
    assert.equal(new Set(chosen.map(s=>s.artist)).size,4)
  }
})
test('não sugere o que está na fila ou acabou de tocar',()=>{
  const avoid=new Set(songs.slice(0,36).map(key))
  assert.deepEqual(new Set(pick(songs,{known:()=>false,avoid}).map(key)),new Set(songs.slice(36).map(key)))
})
test('completa com músicas conhecidas quando não há novas',()=>{
  assert.equal(pick(songs,{known:()=>true}).length,4)
  assert.deepEqual(pick([],{known:()=>true}),[])
})
