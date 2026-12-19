import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createGuess,tally} from '../app/palpite.js'

const lines=['Rasga a noite sem estrelas','Canta a lua pela rua','Deixo a casa em silêncio','Deixo a casa em silêncio','Fui buscar tua canoa']
function setup(){
  let time=0,job=null
  const entries=[]
  const guess=createGuess(lines,{log:(tipo,dados)=>entries.push({tipo,...dados}),now:()=>time,
    later:(fn,ms)=>{job={fn,at:time+ms};return 1},cancel:()=>{job=null}})
  return {guess,entries,wait(ms){
    const end=time+ms
    if(job && job.at<=end){time=job.at;const {fn}=job;job=null;fn()}
    time=end
  },result:()=>entries.findLast(e=>e.tipo==='palpite fim')?.resultado}
}

test('palpita no fim do verso e mede o tempo até a voz confirmar',()=>{
  const {guess,wait,entries}=setup()
  guess.at(0)
  guess.hear('rasga a noite')
  assert.equal(guess.index(),-1)
  guess.hear('rasga a noite sem estrelas')
  assert.equal(guess.index(),1)
  wait(1800)
  guess.at(1)
  assert.equal(guess.index(),-1)
  assert.deepEqual(tally(entries),{certos:1,errados:0,semResposta:0,ganhoMediano:1800})
})
test('com ritmo conhecido, acende antes do fim e sem nova fala',()=>{
  const {guess,wait,entries}=setup()
  guess.at(0)
  wait(3000)
  guess.at(1)
  guess.hear('canta a lua')
  assert.equal(guess.index(),-1)
  wait(500)
  assert.equal(guess.index(),-1)
  wait(200)
  assert.equal(guess.index(),2)
  assert.equal(entries.at(-1).motivo,'ritmo')
})
test('não puxa outro palpite e espera no silêncio',()=>{
  const {guess,wait}=setup()
  guess.at(0)
  guess.hear(lines[0])
  wait(60000)
  guess.hear(lines[0])
  assert.equal(guess.index(),1)
})
test('ruído, conversa e o começo do próximo verso não mudam o palpite',()=>{
  const {guess,wait}=setup()
  guess.at(0)
  guess.hear('passa a cerveja aí')
  assert.equal(guess.index(),-1)
  guess.hear(lines[0])
  wait(2000)
  for(const text of ['passa a cerveja aí',lines[0]+' canta a',''])guess.hear(text)
  assert.equal(guess.index(),1)
})
test('verso repetido desfaz o palpite, que volta no novo fim',()=>{
  const {guess,wait,result}=setup()
  guess.at(0)
  guess.hear(lines[0])
  wait(200)
  guess.hear('rasga a noite')
  assert.equal(guess.index(),1,'fala reescrita não desfaz')
  wait(2000)
  guess.hear(lines[0]+' rasga a noite')
  assert.equal(guess.index(),-1)
  assert.equal(result(),'repetiu')
  guess.hear(lines[0]+' '+lines[0])
  assert.equal(guess.index(),1)
})
test('verso igual ao anterior só conta as palavras novas',()=>{
  const {guess}=setup()
  guess.at(2)
  guess.at(3)
  guess.hear(lines[2]+' '+lines[3],'')
  assert.equal(guess.index(),-1)
  guess.hear(lines[2]+' '+lines[3],lines[3])
  assert.equal(guess.index(),4)
})
test('salto, toque, parada e último verso encerram sem sobra',()=>{
  const {guess,result,entries}=setup()
  const again=()=>{guess.at(1);guess.hear(lines[1])}
  again();guess.at(4);assert.equal(result(),'adiante')
  again();guess.at(0);assert.equal(result(),'atrás')
  again();guess.at(2,true);assert.equal(result(),'manual')
  again();guess.reset();assert.equal(result(),'interrompido')
  guess.hear(lines[1])
  assert.equal(guess.index(),-1)
  guess.at(4);guess.hear(lines[4])
  assert.equal(guess.index(),-1)
  assert.equal(tally(entries).errados,2)
})
