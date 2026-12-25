// Confere a contagem e a tela do histórico com o relógio adiantado.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const url=process.env.CIFRAS_URL || 'http://127.0.0.1:4184/'

;(async()=>{
  const b=await chromium.launch({channel:'chrome'})
  try{
    const p=await b.newPage({viewport:{width:360,height:480}})
    await p.addInitScript(()=>sessionStorage.setItem('cifras:tela','musica'))
    p.setDefaultTimeout(20000)
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    p.on('dialog',d=>d.accept())
    await p.clock.install()
    await p.goto(url)
    await p.waitForSelector('body[data-loaded=true]')
    const list=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('cifras:history') || '[]'))
    const open=async()=>{await p.click('#tools');await p.click('#openHistory')}
    const choose=async name=>{
      await p.click('#songs')
      await p.fill('#query',name)
      await p.click('#results .trackName')
    }

    await p.clock.runFor(60000)
    await choose('Pescador')
    assert.deepEqual(await list(),[],'música reaberta sozinha, sem uso, não entra')
    const name=await p.evaluate(()=>document.querySelector('#title').firstChild.textContent)
    await p.clock.runFor(50000)
    await p.click('#next')
    await p.clock.runFor(60000)
    await open()
    let [play]=await list()
    assert.equal(play.name,name)
    assert.ok(play.seconds>=105 && play.seconds<=111,'tempo '+play.seconds)
    assert.equal(play.turns,1)
    assert.match(await p.textContent('#historyBody ol li'),new RegExp(name+'.*1 vez · 2 min'))
    if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/historico.png'})
    assert.ok(await p.$eval('#history',d=>d.scrollWidth<=d.clientWidth),'cabe na largura')

    await p.clock.runFor(60000)
    await p.click('#history .close')
    await p.clock.runFor(30000)
    ;[play]=await list()
    assert.ok(play.seconds<=145,'janela aberta não conta: '+play.seconds)

    await p.reload()
    await p.waitForSelector('body[data-loaded=true]')
    await p.clock.runFor(40000)
    assert.equal((await list()).length,1,'recarregar continua a mesma vez')

    await open()
    await p.uncheck('#historyOn')
    await p.click('#history .close')
    const before=await list()
    await p.clock.runFor(120000)
    assert.deepEqual(await list(),before,'desligado não guarda')
    await open()
    await p.click('#historyClear')
    assert.deepEqual(await list(),[])
    assert.match(await p.textContent('#historyBody'),/Nada tocado ainda/)
    assert.deepEqual(errors,[])
    console.log('Histórico conferido.')
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
