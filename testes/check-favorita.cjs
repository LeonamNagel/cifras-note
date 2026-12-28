// Confere a estrela da música aberta e o microfone, que só pode aparecer uma vez.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const url=process.env.CIFRAS_URL || 'http://127.0.0.1:4184/'
async function run(b,name,options){
  const context=await b.newContext({serviceWorkers:'block',...options}),p=await context.newPage(),errors=[]
  p.setDefaultTimeout(10000)
  p.on('pageerror',e=>errors.push(e.message))
  await p.addInitScript(()=>{
    sessionStorage.setItem('cifras:tela','musica')
    window.SpeechRecognition=window.webkitSpeechRecognition=class{
      start(){setTimeout(()=>this.onstart?.())}
      abort(){setTimeout(()=>this.onend?.())}
      stop(){}
    }
  })
  await p.goto(url)
  await p.waitForSelector('body[data-loaded=true]')
  const phone=!!options.hasTouch,star=p.locator('#favorite')
  const saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('cifras:favorites') || '[]').length)
  const on=()=>star.getAttribute('aria-pressed')
  const box=await star.boundingBox()
  assert.ok(box && box.x>=0 && box.x+box.width<=options.viewport.width,'a estrela cabe')
  if(phone)assert.ok(box.width>=40 && box.height>=30,'boa para o dedo')
  assert.equal(await on(),'false')
  await star.click()
  assert.equal(await on(),'true');assert.equal(await saved(),1)
  assert.match(await p.textContent('#toast'),/entrou nas favoritas/)
  if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/favorita-'+name+'.png'})
  await p.keyboard.press('v')
  assert.equal(await on(),'false','a tecla V tira');assert.equal(await saved(),0)
  await p.keyboard.press('v')
  // Quem abre a biblioteca vê a mesma estrela, e o que muda lá aparece aqui.
  if(!phone){
    await p.keyboard.press('/')
    await p.waitForSelector('#library[open]')
    await p.click('#filters [value=stars]')
    const marked=p.locator('#results .star[aria-pressed=true]')
    await marked.first().waitFor()
    assert.equal(await marked.count(),1)
    await marked.first().click()
    await p.click('#closeLib')
    assert.equal(await on(),'false','a biblioteca atualiza a estrela')
    const live=()=>p.evaluate(()=>['#voice','#stageVoice'].filter(s=>document.querySelector(s).getClientRects().length))
    await p.click('#voice')
    await p.waitForSelector('#voice[aria-pressed=true]')
    assert.deepEqual(await live(),['#voice'],'um microfone só')
    if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/ouvindo-'+name+'.png'})
    await p.keyboard.press('f')
    await p.waitForSelector('body.compact')
    assert.deepEqual(await live(),['#stageVoice'],'no palco, o da barra')
    assert.ok(await star.isVisible())
    if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/palco-'+name+'.png'})
  }
  assert.ok(await p.evaluate(()=>{const r=document.querySelector('#rail');return r.scrollWidth<=r.clientWidth+1}),'a barra não estoura')
  assert.deepEqual(errors,[])
  console.log('OK '+name)
}
(async()=>{
  const b=await chromium.launch({channel:'chrome',args:['--disable-audio-output']})
  try{
    await run(b,'computador',{viewport:{width:1280,height:800}})
    await run(b,'janela-pequena',{viewport:{width:800,height:700}})
    await run(b,'celular',{viewport:{width:390,height:780},isMobile:true,hasTouch:true})
    await run(b,'celular-pequeno',{viewport:{width:320,height:568},isMobile:true,hasTouch:true})
    console.log('Favorita conferida.')
  }finally{await Promise.race([b.close(),new Promise(r=>setTimeout(r,3000))])}
  process.exit(0)
})().catch(e=>{console.error(e);process.exit(1)})
