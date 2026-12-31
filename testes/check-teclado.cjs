// Confere o uso só com teclado e os nomes lidos pelo leitor de tela. Precisa
// do servidor local.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const url=process.env.CIFRAS_URL || 'http://127.0.0.1:4184/'

const focused=p=>p.evaluate(()=>document.activeElement===document.body?'body':'#'+document.activeElement.id)
async function tabTo(p,sel,key='Tab'){
  for(let i=0;i<120;i++){
    await p.keyboard.press(key)
    if(await p.evaluate(s=>document.activeElement.matches(s),sel))return
  }
  throw new Error('O Tab não chega em '+sel)
}
const offscreen=p=>p.evaluate(()=>[...document.querySelectorAll('button,[tabindex]')].filter(e=>e.tabIndex>=0 && e.getClientRects().length && !e.closest('[hidden],dialog:not([open])')).filter(e=>{
  const r=e.getBoundingClientRect()
  return r.bottom<=0 || r.top>=innerHeight || r.right<=0 || r.left>=innerWidth
}).length)

;(async()=>{
  const b=await chromium.launch({channel:'chrome'})
  const p=await (await b.newContext({serviceWorkers:'block',viewport:{width:1440,height:900}})).newPage()
  const errors=[];p.on('pageerror',e=>errors.push(e.message))
  await p.goto(url+'?musica=king-ben-e/stand-by-me')
  await p.waitForSelector('body[data-loaded=true]')

  // Gravar: o foco fica no botão e o segundo Enter para.
  await tabTo(p,'#record')
  await p.keyboard.press('Enter')
  await p.waitForSelector('body.recording')
  assert.equal(await focused(p),'#record','depois de Gravar o foco continua no botão')
  await p.keyboard.press('Enter')
  await p.waitForSelector('body:not(.recording)')
  assert.equal(await focused(p),'#record')

  // Piano: Esc fecha e devolve o foco ao botão.
  if(await p.isVisible('#pianoOpen')){
    await tabTo(p,'#pianoOpen','Shift+Tab')
    await p.keyboard.press('Enter')
    await p.waitForSelector('#piano:not([hidden])')
    assert.equal(await focused(p),'#pianoOpen')
    await p.keyboard.press('Escape')
    await p.waitForSelector('#piano[hidden]',{state:'attached'})
    assert.equal(await focused(p),'#pianoOpen','Esc no piano volta ao botão Piano')
    // Com o foco dentro do painel, o Esc também volta ao botão Piano.
    await p.keyboard.press('Enter')
    await p.waitForSelector('#piano:not([hidden])')
    await tabTo(p,'#piano button')
    await p.keyboard.press('Escape')
    await p.waitForSelector('#piano[hidden]',{state:'attached'})
    await p.waitForTimeout(100)
    assert.equal(await focused(p),'#pianoOpen','Esc de dentro do piano volta ao botão Piano')
  }

  // Distância: o foco fica, o Tab alcança mapa, Favorita e Ensaio, e nada
  // focável fica fora da tela.
  await tabTo(p,'#distance','Shift+Tab')
  await p.keyboard.press('Enter')
  await p.waitForSelector('body.distance')
  await p.waitForTimeout(400)
  assert.equal(await focused(p),'#distance')
  assert.equal(await offscreen(p),0,'em D, nada focável fora da tela')
  for(const sel of ['#practice','#favorite','#map'])await tabTo(p,sel,'Shift+Tab')
  await tabTo(p,'#distance')
  await p.keyboard.press('Enter')
  await p.waitForSelector('body:not(.distance)')
  assert.equal(await focused(p),'#distance')
  assert.ok(await p.evaluate(()=>document.querySelector('main [data-chord]').tabIndex===0),'fora de D, os acordes voltam ao Tab')

  // Nomes: batem com o que se vê.
  const name=sel=>p.locator(sel).evaluate(e=>e.ariaLabel || e.textContent.replace(/\s+/g,' ').trim())
  assert.match(await name('#goHome'),/Cifras Note/)
  const map=await name('#map')
  assert.equal(map,(await p.textContent('#map span')).replace(/\s+/g,' ').trim(),'o mapa lê a seção que aparece')
  assert.match(await name('#songs'),/trocar de música/)
  assert.equal(await p.locator('main [data-chord]').first().getAttribute('aria-label'),null,'acorde lido só pelo nome')
  assert.match(await p.textContent('h1'),/Stand By Me/i)
  assert.equal(await p.evaluate(()=>!!document.querySelector('h1').closest('header,main,nav,[role]')),true,'o h1 fica dentro de uma região')
  await p.keyboard.press('/')
  await p.waitForSelector('#library[open]')
  assert.equal(await p.locator('#library h4').count(),0,'sem pular nível de título')
  assert.deepEqual(errors,[])
  await b.close()
  console.log('Teclado e leitor de tela conferidos.')
})().catch(e=>{console.error(e);process.exit(1)})
