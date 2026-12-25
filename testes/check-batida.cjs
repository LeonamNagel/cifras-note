// Confere a batida na tela e no som. Precisa do servidor local e das cifras.
// O som é calculado sem alto-falante: afinação das cordas e hora de cada gesto.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const url=process.env.CIFRAS_URL || 'http://127.0.0.1:4184/'
const shots=process.env.SHOTS
const index={'king-ben-e--stand-by-me':{b:[{nome:'Ritmo Padrão',bpm:120,tempos:4,passos:'d.du.udu'},
  {nome:'Refrão',bpm:120,tempos:4,passos:'b.a.D.xub.a.m.MA'}]},'skank--vamos-fugir':{v:'j9tAJ3ZyLMY'}}

async function visit(b,options){
  const c=await b.newContext({serviceWorkers:'block',...options}),p=await c.newPage(),errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.route('https://www.youtube.com/**',r=>r.fulfill({contentType:'text/html',body:'<body style="background:#357">'}))
  await p.route('**/batidas/indice.json',r=>r.fulfill({json:index}))
  const go=async slug=>{await p.goto(url+'?musica='+slug);await p.waitForSelector('body[data-loaded=true]')}
  const fits=()=>p.evaluate(()=>{
    const s=document.querySelector('#strum').getBoundingClientRect(),m=document.querySelector('main').getBoundingClientRect()
    return s.bottom<=innerHeight+1 && m.bottom<=s.top+1 && document.documentElement.scrollWidth<=innerWidth && m.height>90 &&
      [...document.querySelectorAll('.strumBar>*,.strumBar button')].every(e=>e.getBoundingClientRect().right<=innerWidth)
  })
  return {c,p,go,fits,errors,shot:name=>shots && p.screenshot({path:shots+'/batida-'+name+'.png'})}
}
async function desktop(b){
  const {c,p,go,fits,errors,shot}=await visit(b,{viewport:{width:1440,height:800}})
  await go('king-ben-e/stand-by-me')
  await p.keyboard.press('b')
  assert(await p.isVisible('#strum'))
  assert.equal(await p.locator('#strumSteps li').count(),8)
  assert.equal(await p.textContent('#strumSteps'),'1e2e3e4e')
  assert(await fits(),'a batida cobre a cifra')
  await p.click('#strumPlay')
  // Os oito passos acendem, em ordem, no andamento.
  const seen=await p.evaluate(()=>new Promise(done=>{
    const list=[],cells=[...document.querySelector('#strumSteps').children]
    new MutationObserver(()=>{
      const at=cells.findIndex(e=>e.classList.contains('lit'))
      if(at>=0 && list.at(-1)?.at!==at)list.push({at,time:performance.now()})
      if(list.length>=17)done(list)
    }).observe(document.querySelector('#strumSteps'),{subtree:true,attributes:true})
  }))
  for(let i=1;i<seen.length;i++)assert.equal(seen[i].at,(seen[i-1].at+1)%8,'pulou uma seta')
  const pace=(seen.at(-1).time-seen[0].time)/16
  assert(Math.abs(pace-250)<12,'andamento errado: '+pace)
  await shot('computador')
  await p.click('#strumSlow')
  assert.equal(await p.textContent('#strumBpm'),'115 bpm')
  await p.selectOption('#strumName','1')
  assert.equal(await p.locator('#strumSteps li').count(),16)
  assert.match(await p.textContent('#strumLegend'),/graves.*agudas.*abafada/)
  assert.equal(await p.textContent('#strumPlay'),'Parar')
  await shot('gestos')
  // Mudar o tom troca os acordes oferecidos.
  const before=await p.inputValue('#strumChord')
  await p.click('#strumPlay')
  await p.click('#listenOpen')
  assert(await p.isHidden('#strum') && await p.isVisible('#listen'))
  await p.click('#listenFlat')
  await p.click('#strumOpen')
  assert(await p.isHidden('#listen'),'o vídeo ficou tocando')
  assert.notEqual(await p.inputValue('#strumChord'),before)
  if(await p.isVisible('#pianoOpen')){
    await p.click('#pianoOpen')
    assert(await p.isHidden('#strum') && await p.isVisible('#piano'))
    await p.click('#strumOpen')
    assert(await p.isHidden('#piano'))
  }
  // Sem batida, sem botão. O clipe não medido avisa para conferir.
  await go('skank/vamos-fugir')
  assert(await p.isHidden('#strumOpen'))
  await p.click('#listenOpen')
  assert.match(await p.textContent('#listenStatus'),/Se não bater/)
  assert.deepEqual(errors,[])
  await c.close()
}
async function phone(b,size,name){
  const {c,p,go,fits,errors,shot}=await visit(b,{viewport:size,isMobile:true,hasTouch:true,deviceScaleFactor:2})
  await go('king-ben-e/stand-by-me')
  await p.tap('#phoneTune')
  await p.tap('[value="#strumOpen"]')
  await p.selectOption('#strumName','1')
  await p.tap('#strumPlay')
  await p.waitForSelector('#strumSteps .lit')
  assert(await fits(),name+': a batida não cabe')
  assert(await p.evaluate(()=>{const s=document.querySelector('#strumSteps');return s.scrollWidth<=s.clientWidth+1}),name+': passos cortados')
  await shot(name)
  assert.deepEqual(errors,[])
  await c.close()
}
async function sound(b){
  const c=await b.newContext({serviceWorkers:'block'}),p=await c.newPage()
  await p.goto(url)
  const result=await p.evaluate(async()=>{
    const {strum,body}=await import('./app/batidas.js'),{timing}=await import('./app/batida.js')
    const rate=44100,render=async(seconds,play)=>{
      const ctx=new OfflineAudioContext(1,rate*seconds,rate)
      play(ctx)
      return (await ctx.startRendering()).getChannelData(0)
    }
    // Afinação: a força do som em cada altura, em volta da nota esperada.
    const cents=[]
    for(const midi of [40,45,52,59,64,71,76,83]){
      const wave=await render(1,ctx=>strum(ctx,ctx.destination,[midi],'d',0,[])),want=440*2**((midi-69)/12)
      let best=[0,0]
      for(let c=-60;c<=60;c+=2){
        const turn=2*Math.PI*want*2**(c/1200)/rate
        let re=0,im=0
        for(let i=1000;i<30000;i++){
          const v=wave[i]*(1-Math.cos(2*Math.PI*(i-1000)/29000))
          re+=v*Math.cos(turn*i);im+=v*Math.sin(turn*i)
        }
        if(re*re+im*im>best[0])best=[re*re+im*im,c]
      }
      cents.push(best[1])
    }
    // Ritmo: a energia sobe na hora de cada gesto e não nas pausas.
    const rhythm={bpm:100,tempos:4,passos:'d.du.udu'},{step,long}=timing(rhythm)
    const wave=await render(Math.ceil(long+1),ctx=>{
      const ring=[]
      ;[...rhythm.passos].forEach((l,i)=>strum(ctx,ctx.destination,[40,47,52,55,59,64],l,.1+i*step,ring))
    })
    const energy=(from,to)=>{let s=0;for(let i=Math.round(from*rate);i<Math.round(to*rate);i++)s+=(wave[i]-wave[i-1])**2;return s}
    const jumps=[...rhythm.passos].map((l,i)=>energy(.1+i*step,.14+i*step)/Math.max(1e-9,energy(.05+i*step,.09+i*step)))
    const muted=await render(1,ctx=>strum(ctx,ctx.destination,[40,47,52,55,59,64],'x',0,[]))
    // Volume com o corpo do violão, nos gestos mais fortes e nas notas que mais ressoam.
    const loud=[]
    for(const notes of [[40,47,52,55,59,64],[43,47,50,55,59,67],[44,51,56,60,63,68],[45,52,57,61,64,69],[null,48,52,55,60,64]])
      loud.push((await render(4,ctx=>{
        const ring=[],out=body(ctx)
        for(let i=0;i<16;i++)strum(ctx,out,notes,'DU'[i%2],.05+i*.24,ring)
      })).reduce((a,v)=>Math.max(a,Math.abs(v)),0))
    const part=(w,a,b)=>{let s=0;for(let i=a*rate;i<b*rate;i++)s+=w[Math.round(i)]**2;return s}
    return {cents,jumps,loud,left:part(muted,.3,.6)/part(muted,0,.1),peak:wave.reduce((a,v)=>Math.max(a,Math.abs(v)),0)}
  })
  console.log('afinação em centésimos de semitom',result.cents.join(' '),'· pico com o corpo do violão',result.loud.map(v=>v.toFixed(2)).join(' '))
  assert(result.loud.every(v=>v>.3 && v<=1),'volume fora do lugar')
  assert(result.cents.every(n=>Math.abs(n)<=6),'corda desafinada')
  ;[...'d.du.udu'].forEach((l,i)=>assert(l==='.'?result.jumps[i]<1.3:result.jumps[i]>1.3,'gesto '+i+' fora de hora: '+result.jumps[i]))
  assert(result.left<.001,'a abafada continua soando')
  await c.close()
}
;(async()=>{
  const b=await chromium.launch({channel:'chrome',args:['--mute-audio','--autoplay-policy=no-user-gesture-required']})
  const done=await Promise.allSettled([sound(b),desktop(b),phone(b,{width:390,height:844},'celular'),phone(b,{width:844,height:390},'deitado')])
  for(const {reason} of done)if(reason){console.error(reason);process.exitCode=1}
  if(!process.exitCode)console.log('batida ok')
  // O Chrome às vezes demora a fechar. O resultado já saiu.
  await Promise.race([b.close(),new Promise(r=>setTimeout(r,3000))])
  process.exit()
})()
