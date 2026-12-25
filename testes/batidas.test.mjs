import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
const {endereco,validar,video}=createRequire(import.meta.url)('../ferramentas/baixar-batidas.cjs')
const site='https://www.cifraclub.com.br/'

test('endereço vem do registro ou do nome do arquivo',()=>{
  assert.equal(endereco('a--b',{url:site+'a/b/x.html'}),site+'a/b/x.html')
  assert.equal(endereco('armandinho--casinha'),site+'armandinho/casinha/')
  assert.equal(endereco('armandinho--analua--simplificada'),site+'armandinho/analua/simplificada.html')
  assert.equal(endereco('a--b--simplificada-2'),site+'a/b/simplificada-2.html')
  assert.equal(endereco('a--b--simplificada--facil'),site+'a/b/facil.html')
})

test('batida pela metade ou formato novo não passa por "sem batida"',()=>{
  assert.deepEqual(validar([],0),[])
  assert.throws(()=>validar([],1),/formato mudou/)
  assert.throws(()=>validar([{passos:[{tempo:'1',tipo:NaN},{tempo:'x',tipo:7}]}],1),/incompleta/)
})

test('pega o clipe da música, nunca a videoaula',()=>{
  const clipe='\\"metadata\\":{\\"listAppearances\\":10,\\"verified\\":true,\\"youtubeID\\":\\"6hzrDeceEKc\\"}'
  const aula='{\\"thumbnailURL\\":\\"x\\",\\"title\\":\\"aula\\",\\"youtubeID\\":\\"2WA7nH5jwUQ\\"}'
  assert.equal(video(clipe+aula),'6hzrDeceEKc')
  assert.equal(video('{\\"listAppearances\\":10,\\"verified\\":true},'+aula),null)
})
