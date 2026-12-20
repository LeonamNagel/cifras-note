import test from 'node:test'
import {alike} from '../ferramentas/colecao-midi.mjs'
import assert from 'node:assert/strict'
import {syllables,spread,fit,isEnglish} from '../ferramentas/encaixe.mjs'
import {voicesOf} from '../ferramentas/midi.mjs'
import {candidates} from '../ferramentas/colecao-midi.mjs'

test('conta sílabas em português e em inglês',()=>{
  assert.equal(syllables('[C]Vem, meu bem'),3)
  assert.equal(syllables('Quero você'),4)
  assert.equal(syllables('casa amarela'),5)
  assert.equal(syllables('I love the time',true),4)
  assert.equal(syllables('We walked home',true),3)
  assert.ok(isEnglish(['You know it is the time of my life']))
  assert.ok(!isEnglish(['Todos os dias quando acordo']))
})

test('reparte o verso nas notas sem perder letra',()=>{
  for(const count of [1,4,7,12]){
    const parts=spread('Tenho t[G]odo o tempo do mundo',count)
    assert.equal(parts.length,count)
    assert.equal(parts.join('').replaceAll(' ',''),'Tenhotodootempodomundo')
  }
})

// Quatro versos de tamanhos diferentes, um acorde por verso, com uma
// introdução no mesmo canal antes da voz.
const rows=['[C]Um dois três quatro','[F]Cinco e seis sete oito nove dez','[G]Vem ver o mar','[C]Um dois três quatro','[Am]Nada nos separa deste lugar']
function scene(shift=0){
  const roots={C:[48,[0,4,7]],F:[41,[0,4,7]],G:[43,[0,4,7]],Am:[45,[0,3,7]]}
  const line=[],others=[]
  let at=0
  for(let i=0;i<9;i++)line.push({midi:72+shift,at:at+=.2,end:at+.15})
  at+=4
  const real=[]
  for(const row of rows){
    const chord=row.match(/\[(.+?)\]/)[1],[root,shape]=roots[chord],count=syllables(row)
    real.push(line.length)
    const from=at
    for(let i=0;i<count;i++)line.push({midi:root+12+shape[i%3]+shift,at:at+=.3,end:at+.28})
    for(const n of [0,...shape.map(s=>s+12)])others.push({midi:root+n+shift,at:from,end:at+.5})
    at+=1.5
  }
  return {voice:{line,others},real}
}
test('acha cada verso e o tom sem letra no arquivo',()=>{
  for(const shift of [0,3]){
    const {voice,real}=scene(shift)
    const found=fit(voice,rows)
    assert.deepEqual(found.spots.map(s=>s?.first),real)
    assert.equal(((found.tom+shift)%12+12)%12,0)
    assert.ok(found.firmes>.9)
  }
})
test('canal com acordes não passa por voz',()=>{
  const notes=[]
  for(let i=0;i<80;i++){
    notes.push({midi:60+i%5,channel:3,voice:'1:3',tick:i*100,at:i,end:i+.9})
    for(const n of [50,54,57])notes.push({midi:n,channel:2,voice:'2:2',tick:i*100,at:i,end:i+.9})
  }
  const found=voicesOf({notes,division:96,names:{1:'MELODIA',2:'Violão'}})
  assert.deepEqual(found.map(v=>v.voice),['1:3'])
  assert.equal(found[0].labelled,1)
})
test('a busca na coleção confere título e artista',()=>{
  const index=[{file:'a',dir:'',name:'legiao urbana sera l'},{file:'b',dir:'',name:'que sera sera'},{file:'c',dir:'radiohead',name:'creep'}]
  assert.deepEqual(candidates(index,{name:'Será',artist:'Legião Urbana'}),[{file:'a',rank:3}])
  assert.deepEqual(candidates(index,{name:'Creep',artist:'Radiohead'}).map(c=>c.file),['c'])
})
test('nome de arquivo um pouco diferente ainda encontra a música',()=>{
  assert(alike('metamorfose ambulante','raul seixas metamorfoze ambulante'))
  assert(alike('tente outra vez','tente outa vez'))
  assert(alike('o tempo nao para','o tempo no para'))
  assert(alike('era um garoto que como eu amava os beatles e os rolling stones','era um garoto que amava os beatles e os roling stones'))
  assert(!alike('tempo perdido','tempo de amar'))
  assert(!alike('medo da chuva','medo de amar'))
  assert(!alike('semente','semana'))
})
