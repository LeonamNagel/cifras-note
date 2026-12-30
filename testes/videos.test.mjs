import test from 'node:test'
import assert from 'node:assert/strict'
import {videos,videoId,videoFor,semitones,validVideo} from '../app/videos.js'
import {songs} from '../app/songs.js'
import {repertorio} from '../app/repertorio.js'
import {lote} from '../app/luau-catalogo.js'

test('cada vídeo da lista é de uma música do repertório',()=>{
  const slugs=new Set([...songs,...repertorio,...Object.values(lote).filter(Array.isArray).flat()].map(s=>s.slug))
  for(const [slug,v] of Object.entries(videos)){
    assert(slugs.has(slug),slug)
    assert.match(v.id,/^[\w-]{11}$/)
  }
})
test('reconhece os links do YouTube e recusa os outros',()=>{
  for(const link of ['https://www.youtube.com/watch?v=6hzrDeceEKc&t=30','youtu.be/6hzrDeceEKc?si=x','https://m.youtube.com/shorts/6hzrDeceEKc','https://music.youtube.com/watch?v=6hzrDeceEKc','6hzrDeceEKc'])
    assert.equal(videoId(link),'6hzrDeceEKc',link)
  for(const link of ['','oi','https://exemplo.com/watch?v=6hzrDeceEKc','https://youtube.com.exemplo.com/watch?v=6hzrDeceEKc','https://www.youtube.com/@Oasis'])
    assert.equal(videoId(link),null,link)
})
test('o vídeo anda junto com a cifra pelo caminho mais curto',()=>{
  const expected=[[0,0,0],[-2,0,-2],[2,-2,0],[7,0,-5],[-7,0,5],[6,0,6],[-6,0,-6],[11,0,-1],[-11,0,1],[-11,-6,-5],[11,6,5]]
  for(const [shift,desvio,n] of expected)assert.equal(semitones(shift,desvio),n,shift+' e '+desvio)
})
test('a versão em outro tom e a escolha da pessoa contam',()=>{
  assert.equal(videoFor('oasis/wonderwall','main').desvio,0)
  assert.equal(videoFor('oasis/wonderwall','simplificada').desvio,-2)
  assert.deepEqual(videoFor('oasis/wonderwall','main',{id:'FVdjZYfDuLE',desvio:1}),{id:'FVdjZYfDuLE',desvio:1})
  // A simplificada está dois semitons abaixo do clipe: subindo dois, o vídeo não muda.
  assert.equal(semitones(2,videoFor('oasis/wonderwall','simplificada').desvio),0)
  // Trocado pela gravação de estúdio, sem tom medido: avisa para conferir.
  assert.deepEqual(videoFor('armandinho/rosa-norte','main'),{id:'aARohiId07c',desvio:0,conferir:true})
  assert.equal(videoFor('nao/existe','main'),null)
  assert(!validVideo({id:'curto'}) && !validVideo({id:'FVdjZYfDuLE',desvio:40}) && !validVideo(null))
})
