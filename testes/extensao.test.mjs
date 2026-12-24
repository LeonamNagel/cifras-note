import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {shared,from,to} from '../ferramentas/montar-extensao.mjs'
import {readRows} from '../extensao/leitura.js'
import {detectLanguage} from '../app/idioma.js'
import {createTracker,expand} from '../extensao/seguir.js'

const lines=['Rasga a noite sem estrelas','Canta a lua pela rua','Deixo a casa em silêncio','Vento forte na janela',
  'Fui buscar tua canoa','Pinto o barco de amarelo','Solto a corda devagar','Ouço o rio na madrugada','Planto flores no quintal']
function setup(options={}){
  let time=0
  const moves=[]
  const tracker=createTracker(options.lines || lines,{now:()=>time,later:()=>1,cancel(){},move:i=>moves.push(i),...options})
  const finals=[]
  return {tracker,moves,say(text,wait=3000){
    time+=wait
    finals.push({text,final:true,confidence:.9})
    tracker.hear([...finals])
  },partial(text,wait=300){
    time+=wait
    tracker.hear([...finals,{text,final:false,confidence:0}])
  },restart(){finals.length=0;tracker.begin()}}
}

test('as cópias da extensão são iguais aos módulos do app',async()=>{
  for(const name of shared)
    assert.equal(await readFile(to(name),'utf8'),await readFile(from(name),'utf8'),'rode node ferramentas/montar-extensao.mjs')
})
test('lê os versos sem acordes, títulos, tablatura e repetições',()=>{
  const parts=[['\u200b[Intro] '],['G',1],['  '],['D/F#',1],['\n\n[Tab - Solo]\n\nE|--3--5--|\nB|--0-----|\n\n[Primeira Parte]\n\n   '],['Em',1],
    ['\n\u200b  Rasga a noite\nCanta a lua (2x)\n\n[Refrão] Deixo a casa\n(Repete Refrão)\nFinal: '],['C',1],['\n']]
  const segments=parts.map(([text,chord])=>({text,chord:!!chord}))
  const rows=readRows(segments),text=segments.map(s=>s.text).join('')
  assert.deepEqual(rows.map(r=>[r.text,r.kind]),[['Rasga a noite','verse'],['Canta a lua','verse'],['Deixo a casa','chorus']])
  for(const row of rows)assert.equal(text.slice(row.start,row.end),row.text)
})
test('deduz o idioma pela letra',()=>{
  assert.equal(detectLanguage(lines),'pt-BR')
  assert.equal(detectLanguage(['I painted the boat and you','walked with me to the river']),'en-US')
  assert.equal(detectLanguage(['You and I will go','Na na na na na','Na na na na na, hey']),'en-US')
  assert.equal(detectLanguage([]),'pt-BR')
})
test('segue os versos e ignora conversa',()=>{
  const {say,moves,tracker}=setup()
  say('rasga a noite sem estrelas')
  say('canta a lua pela rua')
  say('alguém trouxe mais gelo')
  say('deixo a casa em silêncio')
  assert.deepEqual(moves,[0,1,2])
  assert.equal(tracker.position(),2)
})
test('continua de onde estava quando o reconhecedor reinicia',()=>{
  const {say,restart,moves}=setup()
  say('rasga a noite sem estrelas')
  restart()
  say('canta a lua pela rua')
  assert.deepEqual(moves,[0,1])
})
test('começa pelo trecho visível e volta com um clique',()=>{
  const {say,tracker}=setup({view:()=>4})
  say('fui buscar tua canoa')
  assert.equal(tracker.position(),4)
  tracker.seek(0)
  say('canta a lua pela rua')
  assert.equal(tracker.position(),1)
})
test('uma parcial já avança',()=>{
  const {say,partial,tracker}=setup()
  say('rasga a noite sem estrelas')
  partial('canta a lua pela',2000)
  partial('canta a lua pela rua')
  assert.equal(tracker.position(),1)
})
test('em inglês, iguala as formas abreviadas',()=>{
  assert.equal(expand("I'm gonna keep walkin' 'cause"),"I'm going to keep walking because")
  const {say,tracker}=setup({lang:'en-US',lines:["I'm gonna paint the river",'Wanna carry every lantern',"Keep walkin' past the harbor"]})
  say("I'm going to paint the river")
  say('want to carry every lantern')
  say('keep walking past the harbor')
  assert.equal(tracker.position(),2)
})
