import {test} from 'node:test'
import assert from 'node:assert/strict'
import {instruments,frequency,detectPitch,noteName,centsBetween,createTracker,windowFor} from '../app/afinacao.js'

const rate=48000
const shift=(freq,cents)=>freq*2**(cents/1200)
// Corda sintética. O primeiro peso é a fundamental.
function pluck(freq,{weights=[1,.7,.5,.3,.2],noise=0,gain=.1,sampleRate=rate}={}){
  let seed=7
  const random=()=>(seed=seed*16807%2147483647)/2147483647*2-1
  return Float32Array.from({length:windowFor(sampleRate)},(_,i)=>{
    const t=i/sampleRate
    return gain*(weights.reduce((sum,w,n)=>sum+w*Math.sin(2*Math.PI*freq*(n+1)*t+n),0)*Math.exp(-t*3)+noise*random())
  })
}

test('cordas do violão e do ukulele têm as frequências normais',()=>{
  assert.deepEqual(instruments.violao.strings.map(s=>frequency(s).toFixed(1)),['82.4','110.0','146.8','196.0','246.9','329.6'])
  assert.deepEqual(instruments.ukulele.strings.map(s=>frequency(s).toFixed(1)),['392.0','261.6','329.6','440.0'])
})

test('a leitura acerta cada corda com erro menor que 2 centésimos de semitom',()=>{
  for(const {strings} of Object.values(instruments))for(const string of strings)for(const cents of [-180,-40,-6,0,6,40,180]){
    for(const sampleRate of [44100,48000]){
      const freq=shift(frequency(string),cents)
      const found=detectPitch(pluck(freq,{sampleRate}),sampleRate)
      assert.ok(found && Math.abs(centsBetween(found,freq))<2,string.join('')+' '+cents+' '+found)
    }
  }
})

test('microfone que corta o grave e barulho leve não mudam a corda',()=>{
  const low=frequency(['E',2])
  assert.ok(Math.abs(centsBetween(detectPitch(pluck(low,{weights:[.05,.6,1,.7,.4]}),rate),low))<3)
  assert.ok(Math.abs(centsBetween(detectPitch(pluck(low,{noise:.25}),rate),low))<5)
})

test('silêncio e ruído não viram nota',()=>{
  assert.equal(detectPitch(new Float32Array(windowFor(rate)),rate),null)
  assert.equal(detectPitch(pluck(110,{weights:[],noise:1}),rate),null)
  assert.equal(noteName(shift(440,-100)),'G#')
})

function feed(tracker,freq,from,count){
  let state
  for(let i=0;i<count;i++)state=tracker.push(freq,from+i*60)
  return state
}
test('indica baixa, alta e só confirma a afinação depois de estabilizar',()=>{
  const tracker=createTracker(instruments.violao.strings), a=frequency(['A',2])
  assert.equal(tracker.push(a,0),null)
  assert.ok(feed(tracker,shift(a,-30),60,6).cents<-25)
  assert.ok(feed(tracker,shift(a,30),500,6).cents>25)
  assert.equal(feed(tracker,a,1000,4).tuned,false)
  const done=feed(tracker,a,1240,14)
  assert.deepEqual([done.index,done.tuned],[1,true])
  assert.equal(feed(tracker,shift(a,4),2100,6).tuned,true)
  assert.equal(feed(tracker,shift(a,15),2500,6).tuned,false)
})

test('um engano isolado não troca a corda e o silêncio limpa a indicação',()=>{
  const tracker=createTracker(instruments.violao.strings)
  feed(tracker,110,0,6)
  assert.equal(tracker.push(196,400).index,1)
  assert.equal(tracker.push(110,460).index,1)
  assert.equal(tracker.push(null,1000).index,1)
  assert.equal(tracker.push(null,2100).fading,true)
  assert.equal(tracker.push(null,3600),null)
})

test('corda escolhida continua sendo o alvo mesmo muito frouxa',()=>{
  const tracker=createTracker(instruments.violao.strings), loose=shift(110,-300)
  assert.equal(feed(tracker,loose,0,6).index,0)
  tracker.lock(1)
  const state=feed(tracker,loose,1000,6)
  assert.equal(state.index,1)
  assert.ok(state.cents<-290)
})

test('sete centésimos fora não vira afinada e corda baixinha ainda é lida',()=>{
  const a=frequency(['A',2])
  for(const cents of [-7,7]){
    const tracker=createTracker(instruments.violao.strings)
    for(let i=0;i<40;i++)assert.ok(!tracker.push(shift(a,cents),i*60)?.tuned)
  }
  const found=detectPitch(pluck(a,{gain:.002,noise:.1}),rate)
  assert.ok(found && Math.abs(centsBetween(found,a))<2)
})

test('o ataque agudo da corda não confirma antes de assentar',()=>{
  const a=frequency(['A',2]),tracker=createTracker(instruments.violao.strings)
  // Corda 7 centésimos baixa, que soa aguda no toque e desce.
  for(let i=0;i<40;i++)assert.ok(!tracker.push(shift(a,-7+9*Math.exp(-i*60/140)),i*60)?.tuned)
})

test('microfone de notebook: leitura que treme alguns centésimos ainda vira afinada',()=>{
  const tracker=createTracker(instruments.violao.strings), d=frequency(['D',3])
  const wobble=[4,-3,5,-5,2,-4,3,-2,5,-3,1,-4,4,-1,3,-5,2,-2,4,-3]
  let state
  wobble.forEach((c,i)=>{state=tracker.push(shift(d,c),i*60)})
  assert.equal(state.tuned,true)
  const off=createTracker(instruments.violao.strings)
  wobble.forEach((c,i)=>{state=off.push(shift(d,c+14),i*60)})
  assert.equal(state.tuned,false)
})
