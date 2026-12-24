import {excerpt} from '../app/library.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {clean,rank,profile,affinity,overlap,sequence,interleave} from '../app/luau.js'
import {known,styles,stylesOf} from '../app/estilos.js'
import {songs as guides} from '../app/songs.js'
import {repertorio} from '../app/repertorio.js'

const sample=(id,chords,artist=id)=>profile({id,artist,sections:[{lines:[],chords}]})
test('Busca une letra e autoria, aceita inversão de letras, siglas e apelidos locais',()=>{
  const song={name:'Céu azul',artist:'Charlie Brown Jr.',sections:[{lines:['A [Dm]jangada [G]acordou']}]}
  for(const phrase of ['céu azul','charile','cbjr','CB JR azul','brown jangada','jangada acordou']){
    assert.ok(rank(song,clean(phrase)),phrase)
  }
  assert.ok(rank(song,'marujo',{alias:'Marujo'}))
  assert.equal(rank(song,'morango'),0)
  assert.ok(rank(song,'ceu azul')>rank(song,'jangada'))
})

test('Dificuldade usa posições recomendadas e não presume facilidade sem diagrama',()=>{
  const easy=sample('a','C Am G C')
  assert.equal(easy.count,3)
  assert.equal(easy.difficulty,'easy')
  assert.equal(easy.barre,'no')
  const bar=sample('b','F Bb')
  assert.equal(bar.barre,'yes')
  const unknown=sample('c','F999')
  assert.equal(unknown.barre,'')
  assert.equal(unknown.difficulty,'')
  assert.deepEqual(sequence(null,[bar,easy,unknown],'easy'),[easy])
})

test('Medley respeita ordem, baixo, extensões e afinação na passagem',()=>{
  const start=sample('a','D A C/E G7')
  const match=sample('b','A C/E G7 F')
  assert.deepEqual(overlap(start,match),['A','C/E','G7'])
  assert.ok(affinity(start,match)>0)
  for(const other of [sample('c','A C G7'),sample('d','A C/E G'),sample('e','C/E G7 A'),
    {...match,capo:2},{...match,tuning:-1}]){
    assert.deepEqual(overlap(start,other),[])
  }
  assert.deepEqual(overlap(sample('f','G G G'),sample('g','G G G')),[])
})

test('A fila varia artistas, evita a atual e usa marcações pessoais sem adivinhar clima',()=>{
  const start=sample('a','G D C','Banda')
  const same=sample('b','G D C','Banda')
  const other=sample('c','G D C','Outra')
  same.mood='Românticas'
  other.favorite=true
  const tracks=[start,same,other]
  assert.deepEqual(sequence(start,tracks,'mix'),[other,same])
  assert.deepEqual(sequence(start,tracks,'favorites'),[other])
  assert.deepEqual(sequence(start,tracks,'Românticas'),[same])
  assert.deepEqual(sequence(start,tracks,'Rock nacional'),[])
})

test('Afinação especial impede medley em afinação padrão e estimativas de pestana',()=>{
  const special=profile({id:'especial',specialTuning:'D A D G A D',sections:[{lines:[],chords:'D G D'}]})
  assert.deepEqual(overlap(special,sample('outra','D G D')),[])
  assert.equal(special.difficulty,'')
  assert.equal(special.barre,'')
})

test('o trecho da letra traz o começo e o refrão, sem acordes nem anotações',()=>{
  const part=(title,...lines)=>({title,lines})
  assert.deepEqual(excerpt({sections:[
    part('Intro','G D','Riff 1','E|-0~~0~|'),part('Pré-refrão','[G]Um','A [D]dois','Três'),
    part('Verso','Quatro','Cinco'),part('Refrão','[C]Canta','Bm Cm (2x) Dm7','E canta'),part('Refrão','Outro')
  ]}),{opening:['Um','A dois','Três','Quatro'],chorus:['Canta','E canta']})
  assert.deepEqual(excerpt({sections:[part('Intro','G D')]}),{opening:[],chorus:[]})
})

test('todo artista do catálogo tem estilo e as sugestões por estilo usam isso',()=>{
  const catalog=[...guides,...repertorio]
  assert.deepEqual([...new Set(catalog.map(s=>s.artist).filter(name=>!known(name)))],[],'falta em estilos.js')
  for(const style of styles)assert.ok(catalog.some(s=>stylesOf(s).includes(style)),style)
  const track={...sample('a','G D C','Banda'),styles:['Rock nacional']}
  assert.deepEqual(sequence(null,[track,sample('b','G D C')],'Rock nacional'),[track])
})

test('pôr um estilo inteiro na fila intercala os artistas sem perder música',()=>{
  const catalog=[...guides,...repertorio]
  for(const style of styles){
    const tracks=catalog.filter(s=>stylesOf(s).includes(style)).map(s=>({id:s.slug,artist:s.artist}))
    const most=Math.max(...Object.values(Object.groupBy(tracks,t=>t.artist)).map(list=>list.length))
    const list=interleave(tracks)
    assert.deepEqual(list.map(t=>t.id).sort(),tracks.map(t=>t.id).sort())
    const repeats=list.filter((t,i)=>i && t.artist===list[i-1].artist).length
    assert.equal(repeats,Math.max(0,most*2-1-tracks.length),style)
  }
})
