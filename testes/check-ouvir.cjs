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
  // Sem os vídeos do Cifra Club, para haver uma música sem nenhum.
  await p.route('**/batidas/indice.json',r=>r.fulfill({json:{}}))
  // Lista pequena e fixa: a de verdade muda a cada busca.
  await p.route('**/app/karaokes.js',r=>r.fulfill({contentType:'text/javascript',body:"export const karaokes={'oasis/wonderwall':{id:'KARAOKE0001',fora:'KARAFUN0001',canal:'KaraFun'}}"}))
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
  // O player fica preto no meio: o vídeo volta do mesmo ponto. Pausa não conta.
  const tell=async(...list)=>{
    const f=await (await p.waitForSelector('#listenVideo iframe')).contentFrame()
    await f.waitForFunction(()=>window.asked?.length)
    await f.evaluate(list=>list.forEach(info=>parent.postMessage(JSON.stringify({event:'infoDelivery',info}),'*')),list)
  }
  await tell({playerState:1,currentTime:.1},{currentTime:20.4},{playerState:2},{playerState:-1})
  await p.waitForTimeout(150)
  assert.equal(await p.locator('#listenVideo iframe[src*="start="]').count(),0,'pausar recarregou o vídeo')
  await tell({playerState:1},{currentTime:42.7},{playerState:-1})
  await p.waitForSelector('#listenVideo iframe[src*="start=42&autoplay=1"]')
  await tell({playerState:3,currentTime:0},{playerState:-1,currentTime:42},{playerState:3,currentTime:42},{playerState:1,currentTime:43},{playerState:3},{playerState:-1})
  await p.waitForSelector('#listenVideo iframe[src*="start=43"]')
  // Cair de novo bem mais adiante também conta: senão ele pisca para sempre.
  await tell({playerState:1,currentTime:44},{currentTime:70},{playerState:-1})
  await p.waitForFunction(()=>/fica derrubando este vídeo/.test(document.querySelector('#listenStatus').textContent))
  assert(await p.isVisible('#listenYouTube') && await p.isVisible('#listenLink'),'sem saída quando o vídeo cai')
  // Nem quando o player volta sozinho e cai outra vez.
  await tell({playerState:1,currentTime:71},{currentTime:85},{playerState:-1})
  await p.waitForTimeout(150)
  assert.equal(await p.locator('#listenVideo iframe[src*="start=70"],#listenVideo iframe[src*="start=85"]').count(),0,'o vídeo ficou recarregando')
  await p.click('#listenClose')
  await p.click('#listenOpen')
  await asked(0)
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
  await p.waitForFunction(()=>/Se não bater/.test(document.querySelector('#listenStatus').textContent))
  assert(await p.isHidden('#listenReset'),'não há vídeo de antes para voltar')
  // Trocar um vídeo que já existe, e desfazer.
  await go('titas/marvin')
  await p.click('#listenOpen')
  await p.waitForSelector('#listenVideo iframe[src*="/embed/G4Ph3mZgNmQ"]')
  await p.click('#listenMore')
  await p.fill('#listenLink','https://youtu.be/j9tAJ3ZyLMY')
  await p.press('#listenLink','Enter')
  await p.waitForSelector('#listenVideo iframe[src*="/embed/j9tAJ3ZyLMY"]')
  await go('titas/marvin')
  await p.click('#listenOpen')
  await p.waitForSelector('#listenVideo iframe[src*="/embed/j9tAJ3ZyLMY"]')
  await p.click('#listenMore')
  await shot('trocar')
  assert(!await covered(),'o painel cobre a cifra')
  await p.click('#listenReset')
  await p.waitForSelector('#listenVideo iframe[src*="/embed/G4Ph3mZgNmQ"]')
  // O karaokê tem o próprio vídeo, o próprio acerto e o atalho do canal que não toca aqui.
  await go('oasis/wonderwall')
  await p.click('#listenOpen')
  await p.waitForSelector('#listenVideo iframe[src*="/embed/6hzrDeceEKc"]')
  assert(await p.isHidden('#listenAway'))
  await p.click('#listenSing')
  await p.waitForSelector('#listenVideo iframe[src*="/embed/KARAOKE0001"][title^="Karaokê"]')
  assert.equal(await p.locator('iframe').count(),1,'os dois vídeos tocam juntos')
  assert.equal(await p.getAttribute('#listenSing','aria-pressed'),'true')
  assert.match(await p.textContent('#listenAway'),/KaraFun/)
  assert.match(await p.getAttribute('#listenAway','href'),/v=KARAFUN0001$/)
  assert.match(await p.getAttribute('#listenSearch','href'),/karaoke/)
  await asked(0)
  assert(!await covered(),'o karaokê cobre a cifra')
  await shot('karaoke')
  await p.click('#listenMore')
  await p.click('#listenUp')
  await asked(1)
  await p.click('#listenNormal')
  await p.waitForSelector('#listenVideo iframe[src*="/embed/6hzrDeceEKc"]')
  await asked(0)
  await p.click('#listenSing')
  await asked(1)
  // Fechar volta ao original. Sem karaokê, o painel explica e aceita um link.
  await p.click('#listenClose')
  await p.click('#listenOpen')
  await p.waitForSelector('#listenVideo iframe[src*="/embed/6hzrDeceEKc"]')
  await go('titas/marvin')
  await p.click('#listenOpen')
  await p.click('#listenSing')
  await p.waitForFunction(()=>/bom karaokê/.test(document.querySelector('#listenEmpty').textContent))
  assert.equal(await p.locator('iframe').count(),0)
  await shot('sem-karaoke')
  await p.fill('#listenLink','https://youtu.be/R_EXyGWI9rU')
  await p.press('#listenLink','Enter')
  await p.waitForSelector('#listenVideo iframe[src*="/embed/R_EXyGWI9rU"]')
  await p.click('#listenNormal')
  await p.waitForSelector('#listenVideo iframe[src*="/embed/j9tAJ3ZyLMY"],#listenVideo iframe[src*="/embed/G4Ph3mZgNmQ"]')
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
// Os botões do vídeo ficam numa linha só, dentro do painel, com qualquer tom.
async function narrow(b){
  const {c,p,go,covered,shot,errors}=await visit(b,{viewport:{width:746,height:652}},true)
  await go('king-ben-e/stand-by-me')
  await p.click('#listenOpen')
  await p.waitForSelector('#listenVideo iframe')
  for(const width of [700,746,900,1024,1101,1279,1280]){
    await p.setViewportSize({width,height:652})
    for(let i=0;i<3;i++){
      const bad=await p.evaluate(()=>{
        const v=document.querySelector('#listen').getBoundingClientRect(),row=document.querySelector('.listenRow:has(#listenClose)')
        const all=[...row.children].map(e=>e.getBoundingClientRect()).filter(r=>r.width),mid=r=>r.top+r.height/2
        return all.some(r=>Math.abs(mid(r)-mid(all[0]))>2 || r.right>v.right+1) || all.some((r,i)=>i && r.left<all[i-1].right-1) || document.querySelector('#listenTone').scrollWidth>document.querySelector('#listenTone').clientWidth+1
      })
      assert(!bad,'botões do vídeo fora da linha em '+width+' no '+await p.textContent('#listenTone'))
      await p.click('#listenSharp')
    }
    assert(!await covered(),width+': o vídeo cobre a cifra')
    if(width===746)await shot('estreita')
  }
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
    await Promise.all([desktop(b),narrow(b),phone(b,{width:390,height:844},'celular'),phone(b,{width:844,height:390},'deitado')])
    console.log('ouvir ok')
  }catch(e){console.error(e);process.exitCode=1}
  await b.close()
  process.exit()
})()
