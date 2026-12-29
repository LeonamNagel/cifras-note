import test from 'node:test'
import assert from 'node:assert/strict'
import {karaokes} from '../app/karaokes.js'
import {karaokeFor,awayFor,searchUrl} from '../app/videos.js'
import {catalog} from '../app/catalog.js'
import {fits,score,critical,disliked,choose} from '../ferramentas/karaokes.mjs'

const song={name:'Wonderwall',artist:'Oasis'}
const video=(titulo,canal='Canal',vistas=50000,segundos=250)=>({id:titulo,titulo,canal,vistas,segundos})

test('cada karaokê é de uma música do catálogo',()=>{
  const slugs=new Set(catalog.map(s=>s.slug))
  for(const [slug,k] of Object.entries(karaokes)){
    assert(slugs.has(slug),slug)
    assert(k.id || k.fora,slug)
    for(const id of [k.id,k.fora])if(id)assert.match(id,/^[\w-]{11}$/)
    assert.equal(!!k.fora,!!k.canal,slug)
  }
})
test('só serve o karaokê da mesma música, no tom e no ritmo dela',()=>{
  assert(fits(song,video('Oasis - Wonderwall (Karaoke Version)')))
  for(const titulo of ["Oasis - Don't Look Back In Anger (Karaoke Version)",'Oasis - Wonderwall (Official Video)','Wonderwall (Karaoke)','Wonderwall - Oasis [Karaoke | Female Key]','Oasis - Wonderwall (Lower Key) Karaoke','Oasis - Wonderwall LIVE karaoke'])
    assert(!fits(song,video(titulo)),titulo)
  assert(!fits(song,video('Oasis - Wonderwall karaoke','Canal',50000,40)),'trecho curto')
  assert(fits({name:'Pro Dia Nascer Feliz (Ao Vivo)',artist:'Barão Vermelho'},video('BARÃO VERMELHO - PRO DIA NASCER FELIZ ( KARAOKÊ )')))
  assert(fits({name:'Natiruts Reggae Power',artist:'Natiruts'},video('Reggae Power - Natiruts (Karaokê)')))
})
test('canal bom vale mais que um pouco mais de visualizações',()=>{
  assert(score(video('a','Zoom Karaoke Official',50000))>score(video('a','Qualquer',200000)))
  assert(score(video('a','Zoom Karaoke Official',50000))<score(video('a','Qualquer',2000000)))
})
test('separa a crítica ao karaokê do resto dos comentários',()=>{
  const bad=['O tom está errado','letra errada no refrão','Muito fora do ritmo','The lyrics are wrong','out of sync','that is the wrong key']
  assert.deepEqual(critical(bad),bad)
  assert.deepEqual(critical(['Amei!','What a difficult song to sing','saudade do meu pai','melhor karaokê','Great music']),[])
  assert(disliked({criticas:['a','b'],comentarios:20}) && !disliked({criticas:['a'],comentarios:3}) && !disliked({criticas:['a','b'],comentarios:40}))
})
test('pula o criticado e o que não toca aqui, e guarda o KaraFun como atalho',async()=>{
  const found=[video('Oasis Wonderwall karaoke 1','A',9000000),video('Oasis Wonderwall karaoke 2','B',800000),video('Oasis Wonderwall karaoke 3','C',70000),
    video('Wonderwall - Oasis | Karaoke Version | KaraFun','KaraFun Karaoke',400000),video('Oasis - Wonderwall (Karaoke Version)','Sing King',16000000)]
  const r=await choose(song,found,async v=>({...v,toca:v.canal!=='A',comentarios:20,criticas:v.canal==='B'?['x','y','z']:[]}))
  assert.equal(r.escolha.canal,'C')
  assert.equal(r.fora.canal,'KaraFun')
  assert.deepEqual(r.recusados.map(v=>v.canal),['A','B'])
  assert.equal((await choose(song,[video('Oasis Wonderwall karaoke','A',500)])).escolha,null)
})
test('a escolha da pessoa vale mais, e sem karaokê não inventa',()=>{
  assert.deepEqual(karaokeFor('nao/existe','main',{id:'FVdjZYfDuLE',desvio:1}),{id:'FVdjZYfDuLE',desvio:1})
  assert.equal(karaokeFor('nao/existe','main'),null)
  assert.equal(awayFor('nao/existe'),null)
  assert.match(searchUrl(song,true),/karaoke%20Oasis%20Wonderwall$/)
  assert.match(searchUrl(song),/=Oasis%20Wonderwall$/)
})
