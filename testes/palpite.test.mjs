import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createGuess,tally} from '../app/palpite.js'

const lines=['Rasga a noite sem estrelas','Canta a lua pela rua','Deixo a casa em silêncio','Deixo a casa em silêncio','Fui buscar tua canoa']
function setup(options){
  let time=0,jobs=[],last=0
  const entries=[]
  const guess=createGuess(lines,{...options,log:(tipo,dados)=>entries.push({t:time,tipo,...dados}),now:()=>time,
    later:(fn,ms)=>{jobs.push({id:++last,fn,at:time+ms});return last},cancel:id=>{jobs=jobs.filter(j=>j.id!==id)}})
  return {guess,entries,wait(ms){
    const end=time+ms
    for(;;){
      const job=jobs.filter(j=>j.at<=end).sort((a,b)=>a.at-b.at)[0]
      if(!job)break
      jobs=jobs.filter(j=>j!==job)
      time=job.at
      job.fn()
    }
    time=end
  },marks:()=>entries.filter(e=>e.tipo==='palpite'),result:()=>entries.findLast(e=>e.tipo==='palpite fim')?.resultado}
}

// Versos 0, 1 e 2 entram a cada 3 segundos.
function steady(options,gaps=[3000,3000]){
  const all=setup(options)
  all.guess.at(0)
  gaps.forEach((gap,i)=>{all.wait(gap);all.guess.at(i+1)})
  return all
}
test('o fim do verso não acende o próximo sem um ritmo regular',()=>{
  const {guess,wait,marks}=setup()
  guess.at(0)
  guess.hear('rasga a noite')
  assert.equal(guess.index(),-1)
  guess.hear(lines[0])
  assert.equal(guess.index(),1,'só espera, por dentro')
  wait(20000)
  assert.deepEqual(marks(),[])
  const uneven=steady({},[3000,5000])
  uneven.guess.hear(lines[2])
  uneven.wait(20000)
  assert.deepEqual(uneven.marks(),[])
})
test('com versos em intervalos iguais, marca na hora de entrar e não antes',()=>{
  const {guess,wait,entries,marks}=steady()
  wait(800)
  guess.hear(lines[2])
  wait(1400)
  assert.deepEqual(marks(),[],'o verso acabou, mas o próximo ainda não entra')
  wait(200)
  assert.deepEqual(marks().map(e=>[e.verso,e.t]),[[3,8300]])
  wait(600)
  guess.at(3)
  assert.deepEqual(tally(entries),{certos:1,errados:0,semResposta:0,ganhoMediano:700})
})
test('quem segura o verso adia a marca',()=>{
  const {guess,wait,marks}=steady()
  wait(1000)
  guess.hear('deixo a casa em')
  wait(1200)
  guess.hear(lines[2])
  wait(550)
  assert.deepEqual(marks(),[])
  wait(100)
  assert.equal(marks().length,1)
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
  const marked=()=>{
    const all=steady()
    all.guess.hear(lines[2])
    all.wait(2400)
    assert.equal(all.marks().length,1)
    return all
  }
  for(const [act,expected] of [[g=>g.at(4),'adiante'],[g=>g.at(0),'atrás'],[g=>g.at(2,true),'manual'],[g=>g.reset(),'interrompido']]){
    const all=marked()
    act(all.guess)
    assert.equal(all.result(),expected)
    all.wait(60000)
    assert.equal(all.marks().length,1,'nada sobra agendado')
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
test('sem texto, nada corre na tela, e pede uma escuta nova',()=>{
  let stalls=0
  const {guess,wait,marks}=steady({stall:()=>stalls++})
  wait(60000)
  assert.ok(marks().length<=1,'no máximo a marca do próximo')
  assert.ok(stalls>0)
  assert.ok(guess.index()<=4)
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
