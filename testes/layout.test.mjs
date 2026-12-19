import test from 'node:test'
import assert from 'node:assert/strict'
import {cycles,progression} from '../app/layout.js'

const open=parts=>parts.flatMap(p=>Array(p.times).fill(p.chords).flat()).join(' ')
const plain=text=>progression(text).replace(/<[^>]+>/g,'').replace(/\s*→\s*/g,' → ').replace(/\s+/g,' ')

test('acordes repetidos viram voltas sem perder nenhum acorde',()=>{
  for(const text of ['G','G D Em C','G G7 C7(9) '.repeat(12).trim(),'A Bm7 D9 A Bm7 D9 A Bm7 D9 A',
    'G D/G C/G G D/G C/G G D C G D C','D D7M D7 G Gm6 D Bm E G A7'])
    assert.equal(open(cycles(text.split(' '))),text)
  assert.deepEqual(cycles('G G7 C7(9) '.repeat(12).trim().split(' ')),[{chords:['G','G7','C7(9)'],times:12}])
})

test('a contagem mostra onde a volta começa e termina',()=>{
  assert.equal(plain('Em G Em G Em G Em G'),'Em → G 4×')
  assert.equal(plain('A Bm7 D9 A Bm7 D9 A Bm7 D9 A'),'(A → Bm7 → D9) 3× → A')
  assert.equal(plain('G D Em C'),'G → D → Em → C')
  assert.equal(plain('G D G D'),'G → D → G → D')
})
