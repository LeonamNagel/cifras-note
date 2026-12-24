import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createGuess} from '../app/palpite.js'

const lines=['Rasga a noite sem estrelas','Canta a lua pela rua','Deixo a casa em silêncio','Deixo a casa em silêncio','Fui buscar tua canoa']
function setup(options){
  let time=0,jobs=[],last=0
  const guess=createGuess(lines,{...options,now:()=>time,
    later:(fn,ms)=>{jobs.push({id:++last,fn,at:time+ms});return last},cancel:id=>{jobs=jobs.filter(j=>j.id!==id)}})
  return {guess,wait(ms){
    const end=time+ms
    for(;;){
      const job=jobs.filter(j=>j.at<=end).sort((a,b)=>a.at-b.at)[0]
      if(!job)break
      jobs=jobs.filter(j=>j!==job)
      time=job.at
      job.fn()
    }
    time=end
  }}
}

test('só espera o próximo depois do fim do verso',()=>{
  const {guess}=setup()
  guess.at(0)
  guess.hear('rasga a noite')
  assert.equal(guess.index(),-1)
  guess.hear(lines[0])
  assert.equal(guess.index(),1)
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
test('verso repetido desfaz a espera, que volta no novo fim',()=>{
  const {guess,wait}=setup()
  guess.at(0)
  guess.hear(lines[0])
  wait(200)
  guess.hear('rasga a noite')
  assert.equal(guess.index(),1,'fala reescrita não desfaz')
  wait(2000)
  guess.hear(lines[0]+' rasga a noite')
  assert.equal(guess.index(),-1)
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
  for(const [act,left] of [[g=>g.at(4),-1],[g=>g.at(0,true),-1],[g=>g.reset(),-1]]){
    const {guess,wait}=rhythm()
    guess.hear(lines[1])
    assert.equal(guess.index(),2)
    act(guess)
    assert.equal(guess.index(),left)
    wait(60000)
    assert.equal(guess.index(),left,'nada sobra agendado')
  }
  const {guess}=setup()
  guess.at(4);guess.hear(lines[4])
  assert.equal(guess.index(),-1)
})
// Batuque e conversa cobrem a voz: o reconhecedor fica sem texto com a roda cantando.
function rhythm(options){
  const all=setup(options)
  all.guess.at(0)
  all.wait(3000)
  all.guess.at(1)
  return all
}
test('sem texto, espera até um limite e pede uma escuta nova',()=>{
  let stalls=0
  const {guess,wait}=rhythm({stall:()=>stalls++})
  wait(60000)
  assert.ok(stalls>0)
  assert.equal(guess.index(),4)
  const pause=rhythm({breaks:[false,false,false,true,false]})
  pause.wait(60000)
  assert.equal(pause.guess.index(),2)
})
test('palavra marcante confirma só um verso já esperado',()=>{
  const {guess,wait}=rhythm()
  assert.equal(guess.arrival('canoa'),-1,'sem palpite aberto')
  guess.hear(lines[1])
  assert.equal(guess.index(),2)
  assert.equal(guess.arrival('passa a cerveja aí'),-1)
  assert.equal(guess.arrival('deixo a casa'),-1,'dois versos têm as palavras')
  assert.equal(guess.arrival('rua'),-1)
  wait(60000)
  assert.equal(guess.arrival('olha a canoa'),4)
})
