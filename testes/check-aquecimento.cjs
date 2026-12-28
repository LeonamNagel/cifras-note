// Confere o aquecimento de voz no computador e no celular, sem som na saída.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const url=process.env.CIFRAS_URL || 'http://127.0.0.1:4184/'
const shot=(p,name)=>process.env.SHOTS && p.screenshot({path:process.env.SHOTS+'/aquecer-'+name+'.png'})

async function run(b,name,options){
  if(process.env.SO && process.env.SO!==name)return
  const context=await b.newContext({serviceWorkers:'block',...options})
  const p=await context.newPage(),errors=[]
  p.setDefaultTimeout(15000)
  p.on('pageerror',e=>errors.push(e.message))
  await p.addInitScript(()=>{
    sessionStorage.setItem('cifras:tela','musica')
    // Conta o que foi mandado tocar.
    window.tones=[]
    const start=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(at){window.tones.push(at);return start.apply(this,arguments)}
    window.SpeechRecognition=window.webkitSpeechRecognition=class{
      start(){setTimeout(()=>this.onstart?.())}
      abort(){setTimeout(()=>this.onend?.())}
      stop(){}
    }
  })
  await p.goto(url)
  await p.waitForSelector('body[data-loaded=true]')
  const phone=!!options.hasTouch,mic=phone?'#phoneMic':'#voice'
  const open=async()=>{
    if(phone){await p.click('#phoneTune');await p.click('#phoneTools [value="#openWarmup"]')}
    else{await p.click('#tools');await p.click('#openWarmup')}
    await p.waitForSelector('#warmup[open]')
  }
  // Nada sai da folha nem fica pequeno para o dedo.
  const fits=async where=>{
    const bad=await p.evaluate(()=>{
      const d=document.querySelector('#warmup'),r=d.getBoundingClientRect()
      const list=[...d.querySelectorAll('button')].filter(b=>b.offsetWidth).flatMap(b=>{
        const q=b.getBoundingClientRect()
        return q.left<r.left-1 || q.right>r.right+1 || q.height<40 || b.scrollWidth>b.clientWidth+1?[b.textContent+' '+Math.round(q.width)+'x'+Math.round(q.height)]:[]
      })
      if(d.scrollWidth>d.clientWidth+1)list.push('rola para o lado')
      return list
    })
    assert.deepEqual(bad,[],name+' '+where)
  }
  await p.click(mic)
  await p.waitForSelector(mic+'[aria-pressed=true]')
  await open()
  assert.equal(await p.getAttribute('#voice','aria-pressed'),'false','a escuta pausa')
  assert.equal(await p.locator('#warmList button').count(),5)
  await fits('rápido');await shot(p,name+'-lista')
  await p.click('#warmPlan [value=full]')
  assert.equal(await p.locator('#warmList button').count(),12)
  await p.click('#warmLow [value="45"]')
  await fits('completo');await shot(p,name+'-completo')
  assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('cifras:warmup'))),{plan:'full',low:45})
  // O completo abre relaxando, sem nota.
  await p.click('#warmGo')
  await p.waitForFunction(()=>/Cabeça para a direita/.test(document.querySelector('#warmStatus').textContent))
  assert.ok(await p.isHidden('#warmKeys'))
  await fits('pescoço');await shot(p,name+'-pescoco')
  await p.click('#warmAll')
  await p.click('#warmPlan [value=quick]')

  await p.click('#warmGo')
  await p.waitForFunction(()=>/bocejando/.test(document.querySelector('#warmStatus').textContent))
  assert.ok(await p.isHidden('#warmKeys'),'o bocejo não usa piano')
  const wide=()=>p.evaluate(()=>{const a=document.querySelector('#warmAir');return a.firstElementChild.getBoundingClientRect().width/a.offsetWidth})
  const small=await wide()
  await fits('bocejo')
  await p.waitForFunction(()=>document.querySelector('#warmAir b').textContent==='1')
  const big=await wide()
  assert.ok(small<.7 && big>.8 && big<=1.01,'o balão enche: '+small+' '+big)
  await shot(p,name+'-bocejo')
  await p.waitForFunction(()=>/Suspire/.test(document.querySelector('#warmStatus').textContent) && document.querySelector('#warmAir b').textContent==='1')
  assert.ok(await wide()<.6,'o balão esvazia')
  assert.equal(await p.evaluate(()=>{const d=document.querySelector('#warmup');return Math.max(0,d.scrollHeight-d.clientHeight-1)}),0,'os botões cabem sem rolar')
  await p.click('#warmNext')
  await p.waitForFunction(()=>/vuuuuu/.test(document.querySelector('#warmStatus').textContent))
  assert.ok(await p.isHidden('#warmKeys'),'o vuuu é sem nota')
  await fits('vuuu');await shot(p,name+'-vu')
  await p.click('#warmNext')
  await p.waitForSelector('#warmKeys .lit')
  assert.ok(await p.isHidden('#warmAir'),'o balão é só da respiração')
  assert.match(await p.textContent('#warmStatus'),/só ouçaLá/)
  assert.equal(await p.locator('#warmKeys .used').count(),3)
  await fits('ng')
  await p.waitForFunction(()=>/Cante junto.*Lá · 1 de 11/.test(document.querySelector('#warmStatus').textContent))
  await p.waitForSelector('#warmKeys .lit');await shot(p,name+'-ng')
  await p.waitForFunction(()=>/Lá♯ · 2 de 11/.test(document.querySelector('#warmStatus').textContent))
  assert.ok(await p.evaluate(()=>window.tones.length)>=24,'o piano toca')
  await p.click('#warmPlay')
  assert.match(await p.textContent('#warmStatus'),/Parado/)
  assert.equal(await p.locator('#warmKeys .lit').count(),0)
  const before=await p.evaluate(()=>window.tones.length)
  await p.waitForTimeout(1500)
  assert.equal(await p.evaluate(()=>window.tones.length),before,'parado não toca')
  await p.click('#warmNext')
  await p.waitForFunction(()=>/Sirene/.test(document.querySelector('#warmName').textContent) && document.querySelector('#warmKeys .lit'))
  // No menor, a tecla do meio é a terça menor, e a vogal muda a cada rodada.
  await p.click('#warmAll')
  await p.click('#warmPlan [value=full]')
  await p.click('#warmList li:nth-child(10) button')
  await p.waitForFunction(()=>/“mô”/.test(document.querySelector('#warmStatus').textContent))
  assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('#warmKeys .used')].map(k=>+k.dataset.midi).sort()),[45,48,52])
  await p.waitForFunction(()=>/“má”/.test(document.querySelector('#warmStatus').textContent))
  await fits('menor');await shot(p,name+'-menor')
  await p.click('#warmNext')
  await p.waitForSelector('#warmKeys .lit')
  await fits('oitava');await shot(p,name+'-oitava')
  await p.click('#warmAll')
  await p.click('#warmPlan [value=quick]')
  await p.click('#warmList li:last-child button')
  assert.equal(await p.textContent('#warmNext'),'Terminar')
  await p.click('#warmNext')
  await p.waitForSelector('#warmup',{state:'hidden'})
  await p.waitForSelector(mic+'[aria-pressed=true]')
  await open()
  assert.equal(await p.getAttribute('#warmLow [value="45"]','aria-pressed'),'true','lembra a nota')
  if(name==='computador'){
    // O bocejo vai até o fim sozinho e aponta o próximo.
    await p.click('#warmGo')
    await p.waitForFunction(()=>/ProntoA seguir/.test(document.querySelector('#warmStatus').textContent),null,{timeout:35000})
  }
  // Na página inicial também dá para aquecer, e fechar volta para ela.
  await p.keyboard.press('Escape');await p.waitForSelector('#warmup',{state:'hidden'})
  await p.evaluate(()=>document.querySelector('#goHome').click())
  await p.waitForSelector('#home[open]')
  assert.deepEqual(await p.evaluate(()=>{
    const bar=document.querySelector('.homeBar').getBoundingClientRect()
    const brand=document.querySelector('.homeBar strong').getBoundingClientRect()
    return [...document.querySelectorAll('.homeBar button')].filter(b=>{
      const r=b.getBoundingClientRect()
      return r.left<brand.right || r.right>bar.right+1 || r.height<40 || b.scrollWidth>b.clientWidth+1
    }).map(b=>b.textContent)
  }),[],name+' barra do início')
  await shot(p,name+'-inicio')
  await p.click('#homeWarm')
  await p.waitForSelector('#warmup[open]')
  await p.keyboard.press('Escape')
  await p.waitForSelector('#warmup',{state:'hidden'})
  assert.ok(await p.isVisible('#home'),'volta para o início')
  assert.deepEqual(errors,[])
  await context.close()
  console.log('OK '+name)
}
(async()=>{
  const b=await chromium.launch({channel:'chrome',args:['--disable-audio-output']})
  try{
    await run(b,'computador',{viewport:{width:1280,height:800}})
    await run(b,'celular-em-pe',{viewport:{width:390,height:780},isMobile:true,hasTouch:true})
    await run(b,'celular-deitado',{viewport:{width:780,height:360},isMobile:true,hasTouch:true})
    await run(b,'celular-pequeno',{viewport:{width:320,height:568},isMobile:true,hasTouch:true})
    console.log('Aquecimento conferido.')
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)})
