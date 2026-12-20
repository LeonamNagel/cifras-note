import {test} from 'node:test'
import assert from 'node:assert/strict'
import {summary,fileName} from '../app/gravador.js'

const song=(t,chave,musica)=>({t,tipo:'musica',chave,ficha:{artista:'Banda do Cais',musica,versao:'main',tom:'G',capo:2},versos:[['0-0','a'],['0-1','b']]})
const entries=[{t:0,tipo:'inicio',data:'2026-12-20T14:26:07.320Z'},song(1,'x','Canção do Pôr & Sol'),{t:2,tipo:'escuta'},
  {t:2000,tipo:'fala'},{t:2000,tipo:'posicao',verso:3},{t:12000,tipo:'fala'},song(13000,'x','Canção do Pôr & Sol'),
  {t:14000,tipo:'escuta',motivo:'surda'},{t:15000,tipo:'toque',verso:1},{t:16000,tipo:'fim'}]

test('resumo diz a música, a versão e onde o texto faltou',()=>{
  const s=summary(entries)
  assert.equal(s.duracao,16)
  assert.deepEqual(s.musicas,[{chave:'x',artista:'Banda do Cais',musica:'Canção do Pôr & Sol',versao:'main',tom:'G',capo:2,versos:2,de:0,ate:16}])
  assert.deepEqual(s.semTexto,[{de:2,ate:12,verso:3}])
  assert.equal(s.escutasNovas,1)
  assert.equal(s.toques,1)
})
test('nome do arquivo traz data local, artista e música aceitos pelo servidor',()=>{
  const name=fileName(summary(entries))
  assert.match(name,/^roda-2026-12-\d\dT\d\d-\d\d-07--banda-do-cais--cancao-do-por-sol\.json$/)
  const two=[...entries.slice(0,-1),song(15500,'y','Outra'),entries.at(-1)]
  assert.match(fileName(summary(two)),/--cancao-do-por-sol--mais-1\.json$/)
  const long=structuredClone(entries)
  long.filter(e=>e.ficha).forEach(e=>{e.ficha.musica='muito longa '.repeat(30)})
  for(const list of [entries,two,long])assert.match('/gravacoes/'+fileName(summary(list)),/^\/gravacoes\/roda-[\dT-]{10,25}(?:[a-z0-9-]{1,110})?\.json$/)
})
test('sem dados da música, o nome guarda só a data',()=>{
  assert.match(fileName(summary([entries[0],{t:5,tipo:'fim'}])),/^roda-[\dT-]{19}\.json$/)
})
