import test from 'node:test'
import assert from 'node:assert/strict'
import {parse} from '../app/parser.js'
import {imported,asked} from '../app/catalog.js'
import {restore} from '../app/storage.js'

test('retirar um riff preserva o baixo na sílaba e a saída fora das repetições',()=>{
  const sections=parse('\ufeff[Verso]\r\nA7M   [Riff 2]   G/B\r\nNuvem de algodão azul\n[Tab]\nE|--0--|\n[Final] (Am D) (2x) G')
  assert.deepEqual(sections,[
    {title:'Verso',lines:['[A7M]Nuvem de algodão [G/B]azul']},
    {title:'Final',chords:'Am D',lines:[],times:2},
    {title:'Saída',chords:'G',lines:[]}
  ])
})

test('importação refaz a cifra a partir do texto e ignora endereços externos',()=>{
  const raw='[A7M(9)]Sol de [D/F#]abril'
  const song=imported({raw,sections:[],url:'https://example.org/',file:'extra.txt'})
  assert.deepEqual(song.sections[0].lines,[raw])
  assert.equal(song.url,undefined)
  assert.equal(song.file,undefined)
  assert.throws(()=>imported({raw:'[Tab]\nE|---3---|'}))
})

test('backup inválido não altera os favoritos e a união preserva a ordem local',()=>{
  const store=new Map([['cifras:favorites','["a"]']])
  const storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}
  const data={format:'cifras-note-1',entries:{'cifras:favorites':['b','a'],'cifras:queue':false}}
  assert.throws(()=>restore(data,storage))
  assert.equal(store.get('cifras:favorites'),'["a"]')
  data.entries['cifras:queue']=['b']
  restore(data,storage)
  assert.deepEqual(JSON.parse(store.get('cifras:favorites')),['a','b'])
})

test('backup feito no meio de um verso dividido restaura a sessão',()=>{
  const store=new Map()
  const storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}
  const backup=position=>({format:'cifras-note-1',entries:{'cifras:session':{id:'artista/musica',position},'cifras:favorites':['a']}})
  for(const position of ['3-2','3-2-1']){
    store.clear()
    restore(backup(position),storage)
    assert.equal(JSON.parse(store.get('cifras:session')).position,position)
    assert.deepEqual(JSON.parse(store.get('cifras:favorites')),['a'])
  }
  for(const position of ['3','3-2-','3-2-1-0'])assert.throws(()=>restore(backup(position),storage))
})

test('o endereço abre só uma música que existe',()=>{
  assert.equal(asked('?musica=armandinho/semente',[]),'armandinho/semente')
  assert.equal(asked('?musica=armandinho%2Fsemente',[]),'armandinho/semente')
  assert.equal(asked('?musica=minha',[{id:'minha'}]),'minha')
  assert.equal(asked('?musica=ninguem/nada',[]),null)
  assert.equal(asked('?musica=armandinho/semente',null),'armandinho/semente')
  assert.equal(asked('',[]),null)
})
