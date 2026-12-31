// Confere o que o QA achou no Início e na Biblioteca: aviso da fila por cima
// da janela, verso achado na busca, Esc que limpa antes de fechar, nome do
// repertório já com o cursor e link de música tolerante.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {openPage}=require('./inventadas.cjs')
const url=process.env.CIFRAS_URL || 'http://127.0.0.1:4184/'

;(async()=>{
  const b=await chromium.launch()
  try{
    const p=await openPage(b,url,{viewport:{width:1280,height:800}})
    p.setDefaultTimeout(15000)
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    const toast=()=>p.$eval('#toast',el=>({text:el.textContent,shown:!el.hidden && (!el.popover || el.matches(':popover-open'))}))
    await p.goto(url)
    await p.waitForSelector('body[data-loaded=true]')

    // Fila: o aviso aparece por cima da Biblioteca, ao pôr e ao tirar.
    await p.keyboard.press('/')
    await p.waitForSelector('#library[open]')
    await p.fill('#query','3x4')
    const add=p.locator('#results .addQueue').first()
    await add.click()
    let t=await toast()
    assert.ok(t.shown && /entrou na fila/.test(t.text),'aviso ao pôr na fila: '+t.text)
    // O aviso está na camada de cima, e não atrás da janela aberta.
    const onTop=await p.evaluate(()=>{
      const r=document.querySelector('#toast').getBoundingClientRect()
      return document.elementsFromPoint(r.left+r.width/2,r.top+r.height/2)[0]?.id==='toast' ||
        document.querySelector('#toast').matches(':popover-open')
    })
    assert.ok(onTop,'aviso visível por cima da Biblioteca')
    await add.click()
    t=await toast()
    assert.ok(t.shown && /saiu da fila/.test(t.text),'aviso ao tirar da fila: '+t.text)

    // Esc: primeiro limpa a busca, depois fecha.
    await p.focus('#query')
    await p.keyboard.press('Escape')
    assert.equal(await p.inputValue('#query'),'')
    assert.ok(await p.$eval('#library',d=>d.open),'o primeiro Esc não fecha')
    await p.keyboard.press('Escape')
    assert.ok(!await p.$eval('#library',d=>d.open),'o segundo Esc fecha')

    // Busca pela letra: mostra o verso com a frase.
    if(await fetch(new URL('cifras/armandinho--semente.txt',url)).then(r=>r.ok)){
      await p.evaluate(()=>document.querySelector('#songs').click())
      await p.waitForSelector('#library[open]')
      await p.waitForSelector('#query',{state:'visible'})
      await p.fill('#query','na chuva a gente se entende')
      const hit=p.locator('#results .lyricHit').first()
      await hit.waitFor()
      assert.match((await hit.textContent()).toLowerCase(),/na chuva a gente se entende/)
      await p.keyboard.press('Escape')
      await p.keyboard.press('Escape')
    }

    // Montar um repertório: o cursor já está no nome.
    await p.goto(url)
    await p.waitForSelector('body[data-loaded=true]')
    if(!await p.isVisible('#home'))await p.keyboard.press('h')
    await p.waitForSelector('#home',{state:'visible'})
    const make=p.getByRole('button',{name:/Montar um repertório|Criar outro/}).first()
    await make.click()
    await p.waitForSelector('#library[open]')
    assert.equal(await p.evaluate(()=>document.activeElement?.placeholder),'Nome do repertório')
    await p.keyboard.press('Escape')

    // Link: maiúsculas e barra no fim abrem a música, e um errado avisa.
    if(await fetch(new URL('cifras/armandinho--semente.txt',url)).then(r=>r.ok)){
      await p.goto(url+'?musica=ARMANDINHO/SEMENTE/')
      await p.waitForSelector('body[data-loaded=true]')
      assert.match(await p.textContent('body'),/Semente/)
    }
    await p.goto(url+'?musica=naoexiste/xyz')
    await p.waitForSelector('body[data-loaded=true]')
    t=await toast()
    assert.ok(/Não achei essa música/.test(t.text),'aviso de link errado: '+t.text)

    assert.deepEqual(errors,[])
    console.log('Avisos conferidos.')
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)})
