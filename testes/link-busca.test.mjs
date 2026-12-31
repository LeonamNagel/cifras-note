import test from 'node:test'
import assert from 'node:assert/strict'
import {clean,lyricLine} from '../app/luau.js'

globalThis.localStorage??={getItem:()=>null,setItem(){}}
const {asked}=await import('../app/catalog.js')
const link=id=>asked('?musica='+encodeURIComponent(id),[])

test('O link de uma música aceita maiúsculas, espaços, barra no fim e só o nome',()=>{
  for(const typed of ['armandinho/semente','ARMANDINHO/SEMENTE','armandinho/semente/',' Armandinho/Semente ','semente'])
    assert.equal(link(typed),'armandinho/semente',typed)
  assert.equal(link('naoexiste/xyz'),null)
  assert.equal(asked('',[]),null)
  // Importada pela pessoa vale como está.
  assert.equal(asked('?musica=local-1',[{id:'local-1'}]),'local-1')
})

test('A busca pela letra mostra o verso com a frase, sem os acordes',()=>{
  const song={name:'Teste',artist:'Banda',sections:[{lines:['Primeiro [G]verso qualquer','Eu [C]tava com o [D]cara ontem','Outro verso']}]}
  assert.equal(lyricLine(song,clean('tava com o cara')),'Eu tava com o cara ontem')
  // Sem a frase inteira, o verso com mais palavras buscadas.
  assert.equal(lyricLine(song,clean('cara ontem longe')),'Eu tava com o cara ontem')
  assert.equal(lyricLine(song,clean('nada disso aqui')),'')
})
