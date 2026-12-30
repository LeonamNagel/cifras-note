import {test} from 'node:test'
import assert from 'node:assert/strict'
import {summary,fileName,once} from '../app/gravador.js'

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
test('a ficha da música entra uma vez por arranjo, e voltar a ela no resumo ainda acha a ficha',()=>{
  const seen=new Map(),ficha={artista:'Banda do Cais',musica:'Canção',tom:'G'},versos=[['0-0','a',[[0,0]]]]
  const first=once(seen,{chave:'x',pagina:0,versos},ficha,1)
  assert.deepEqual(first.ficha,ficha)
  const again=once(seen,{chave:'x',pagina:1,versos},ficha,2)
  assert.deepEqual(again,{chave:'x',pagina:1,repetida:true,igual:1})
  // O piano rearruma as páginas: entra de novo. Fechar volta ao primeiro arranjo.
  const moved=[['0-0','a',[[1,0]]]]
  assert.ok(once(seen,{chave:'x',pagina:1,versos:moved},ficha,3).versos)
  assert.equal(once(seen,{chave:'x',pagina:0,versos},ficha,4).igual,1)
  // Tom novo muda a ficha: ela entra de novo.
  assert.equal(once(seen,{chave:'x',pagina:1,versos},{...ficha,tom:'A'},5).ficha.tom,'A')
  const list=[{t:0,tipo:'inicio',data:'2026-12-20T14:26:07.320Z'},{t:1,tipo:'musica',...first},
    {t:6,tipo:'musica',...once(seen,{chave:'y',versos},{musica:'Outra'},6)},{t:9,tipo:'musica',...once(seen,{chave:'x',pagina:0,versos},ficha,9)},{t:12,tipo:'fim'}]
  const s=summary(list)
  assert.deepEqual(s.musicas.map(m=>[m.musica,m.versos]),[['Canção',1],['Outra',1],['Canção',1]])
})
