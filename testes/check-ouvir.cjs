// Confere o vídeo ao lado da cifra. Precisa do servidor local. O YouTube e a
// extensão são de mentira: a página do vídeo só anota o tom pedido.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const url=process.env.CIFRAS_URL || 'http://127.0.0.1:4184/'
const shots=process.env.SHOTS
const fake=extension=>`<!doctype html><body style="background:#357"><script>window.asked=[]
addEventListener('message',e=>{if(e.data?.cifrasNote!=='mudar-tom')return
asked.push(e.data.semitons);${extension?"parent.postMessage({cifrasNote:'tom',semitons:e.data.semitons},e.origin)":''}})</script>`

async function visit(b,options,extension){
  const c=await b.newContext({serviceWorkers:'block',...options}),p=await c.newPage(),errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.route('https://www.youtube.com/**',r=>r.fulfill({contentType:'text/html',body:fake(extension)}))
  const go=async slug=>{
    await p.goto(url+'?musica='+slug)
    await p.waitForSelector('body[data-loaded=true]')
  }
  const status=()=>p.textContent('#listenStatus')
  const asked=async n=>{
    await p.waitForSelector('#listenVideo iframe')
    const frame=await (await p.$('#listenVideo iframe')).contentFrame()
    await frame.waitForFunction(n=>window.asked?.at(-1)===n,n)
  }
  const covered=()=>p.evaluate(()=>{
    const a=document.querySelector('main').getBoundingClientRect(),v=document.querySelector('#listen').getBoundingClientRect()
    return a.right>v.left+1 && a.bottom>v.top+1 || v.right>innerWidth+1 || v.bottom>innerHeight+1 || document.documentElement.scrollWidth>innerWidth
  })
  const shot=name=>shots && p.screenshot({path:shots+'/ouvir-'+name+'.png'})
  return {c,p,go,status,asked,covered,shot,errors}
}

async function desktop(b){
  const {c,p,go,status,asked,covered,shot,errors}=await visit(b,{viewport:{width:1440,height:800}},true)
  await go('king-ben-e/stand-by-me')
  assert(await p.isHidden('#listen'))
  await p.keyboard.press('o')
  await p.waitForFunction(()=>/igual à cifra/.test(document.querySelector('#listenStatus').textContent))
  await asked(0)
  assert(!await covered(),'o vídeo cobre a cifra')
  await shot('computador')
  // Descer a cifra desce o vídeo, sem recarregar.
  const src=await p.getAttribute('#listenVideo iframe','src')
  await p.click('#listenFlat')
  await p.click('#listenFlat')
  await p.waitForFunction(()=>/−2 semitons/.test(document.querySelector('#listenStatus').textContent))
  await asked(-2)
  assert.match(await p.textContent('#key'),/Tom G/)
  assert.equal(await p.getAttribute('#listenVideo iframe','src'),src)
  // O acerto mexe só no vídeo e fica guardado.
  await p.click('#listenMore')
  await p.click('#listenUp')
  await p.waitForFunction(()=>/−1 semitom/.test(document.querySelector('#listenStatus').textContent))
  assert.match(await p.textContent('#key'),/Tom G/)
  await shot('acerto')
  await go('king-ben-e/stand-by-me')
  await p.click('#listenOpen')
  await p.waitForFunction(()=>/−1 semitom/.test(document.querySelector('#listenStatus').textContent))
  // Sem vídeo na lista: buscar e colar o link.
  await go('skank/vamos-fugir')
  await p.click('#listenOpen')
  assert(await p.isVisible('#listenEmpty'))
  assert.match(await p.getAttribute('#listenSearch','href'),/search_query=.*Vamos/)
  await shot('sem-video')
  await p.fill('#listenLink','qualquer coisa')
  await p.press('#listenLink','Enter')
  assert.match(await p.textContent('#listenError'),/Cole o link/)
  await p.fill('#listenLink','https://youtu.be/j9tAJ3ZyLMY')
  await p.press('#listenLink','Enter')
  await p.waitForFunction(()=>/igual à cifra/.test(document.querySelector('#listenStatus').textContent))
  // O piano e o vídeo não tocam juntos.
  if(await p.isVisible('#pianoOpen')){
    await p.click('#pianoOpen')
    assert(await p.isHidden('#listen') && await p.isVisible('#piano'))
    await p.click('#listenOpen')
    assert(await p.isVisible('#listen') && await p.isHidden('#piano'))
  }
  await p.click('#listenClose')
  assert(await p.isHidden('#listen'))
  assert.equal(await p.locator('iframe').count(),0,'o vídeo continuou tocando')
  assert.deepEqual(errors,[])
  await c.close()
}
async function phone(b,size,name){
  const {c,p,go,status,covered,shot,errors}=await visit(b,{viewport:size,isMobile:true,hasTouch:true,deviceScaleFactor:2},false)
  await go('cidade-negra/girassol')
  await p.tap('#phoneTune')
  await p.tap('[value="#listenOpen"]')
  await p.waitForSelector('#listenVideo iframe')
  await p.tap('#listenFlat')
  await p.waitForFunction(()=>/No celular/.test(document.querySelector('#listenStatus').textContent),null,{timeout:9000})
  assert.match(await status(),/−1 semitom/)
  assert(!await covered(),name+': o vídeo cobre a cifra')
  assert(await p.evaluate(()=>{
    const v=document.querySelector('#listen').getBoundingClientRect()
    return [...document.querySelectorAll('.listenRow button')].filter(e=>e.clientWidth).every(e=>e.getBoundingClientRect().right<=v.right)
  }),name+': botão cortado')
  assert(await p.evaluate(()=>document.querySelector('main').clientHeight)>120,name+': sobrou pouca cifra')
  await shot(name)
  assert.deepEqual(errors,[])
  await c.close()
}
;(async()=>{
  const b=await chromium.launch({channel:'chrome',args:['--mute-audio']})
  try{
    await Promise.all([desktop(b),phone(b,{width:390,height:844},'celular'),phone(b,{width:844,height:390},'deitado')])
    console.log('ouvir ok')
  }catch(e){console.error(e);process.exitCode=1}
  await b.close()
  process.exit()
})()
