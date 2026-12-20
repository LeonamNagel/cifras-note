// Confere o pianinho no navegador. Precisa do servidor e das melodias locais.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')

;(async()=>{
  const b=await chromium.launch({channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']})
  try{
    const p=await b.newPage({viewport:{width:1440,height:800}})
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    await p.addInitScript(()=>{
      // Anote as frequências realmente tocadas.
      window.played=[]
      const start=OscillatorNode.prototype.start
      OscillatorNode.prototype.start=function(at){window.played.push(this.frequency.value);return start.call(this,at)}
    })
    await p.goto('http://127.0.0.1:4184/')
    await p.waitForSelector('body[data-loaded=true]')
    const open=async name=>{
      await p.click('#songs')
      await p.fill('#query',name)
      await p.waitForTimeout(250)
      await p.press('#query','Enter')
      await p.waitForFunction(n=>document.querySelector('#title').textContent.startsWith(n),name)
      await p.waitForTimeout(300)
    }
    const notes=()=>p.$$eval('#pianoWords button small',els=>els.map(e=>e.textContent))
    const first=()=>p.$eval('#pianoKeys .first',e=>+e.dataset.midi)
    const list=await p.evaluate(()=>fetch('melodias/indice.json').then(r=>r.json()))
    for(const [name,slug] of [['Tempo Perdido','legiao-urbana--tempo-perdido'],['Eduardo e Mônica','legiao-urbana--eduardo-monica'],
      ['Malandragem','cassia-eller--malandragem'],['Pais e Filhos','legiao-urbana--pais-filhos'],['Vamos Fugir','skank--vamos-fugir']]){
      assert(list.includes(slug))
      await open(name)
      if(await p.isHidden('#piano'))await p.click('#pianoOpen')
      // Ande por todos os versos com melodia e veja se o verso aparece na tela.
      let count=0,last=null
      for(;count<200;count++){
        await p.click('#pianoNext')
        const now=await p.evaluate(()=>document.querySelector('main .line.tuned')?.dataset.anchor)
        assert(now,name+' perdeu o verso '+count)
        if(now===last)break
        last=now
        assert((await notes()).length)
      }
      console.log(name,count,'versos com melodia')
      assert(count>=20)
    }
    await open('Tempo Perdido')
    await p.click('main .line >> nth=0')
    await p.waitForTimeout(300)
    assert.equal(await p.textContent('#pianoPlay'),'Parar')
    const before=await first(),names=await notes()
    if(process.env.FOTO)await p.screenshot({path:process.env.FOTO})
    await p.evaluate(()=>window.played=[])
    await p.click('#pianoFirst')
    await p.waitForTimeout(100)
    const hz=await p.evaluate(()=>window.played[0])
    assert(Math.abs(12*Math.log2(hz/440)+69-before)<.05)
    // Dois semitons acima: as notas sobem dois semitons.
    await p.click('#key')
    await p.click('.tune-step button:last-child')
    await p.click('.tune-step button:last-child')
    await p.click('.tune-foot button:last-child')
    assert.equal(await first(),before+2)
    // O capo muda a mão, não a melodia.
    await p.click('#key')
    await p.selectOption('#capo','3')
    await p.click('.tune-foot button:last-child')
    assert.equal(await first(),before+2)
    await p.click('#pianoDown')
    assert.equal(await first(),before-10)
    await p.click('#pianoUp')
    assert.equal((await notes()).length,names.length)
    // Fechar devolve a cifra como era. Sem melodia, o botão some.
    await p.click('#pianoClose')
    assert(await p.isHidden('#piano'))
    assert.equal(await p.locator('.line.tuned').count(),0)
    await p.keyboard.press('p')
    assert(await p.isVisible('#piano'))
    await open('3x4')
    assert(await p.isHidden('#pianoOpen') && await p.isHidden('#piano'))
    await open('Pais e Filhos')
    await p.setViewportSize({width:390,height:844})
    await p.click('#pianoOpen')
    await p.click('#pianoNext')
    await p.waitForTimeout(300)
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth && document.querySelector('#piano').getBoundingClientRect().bottom<=innerHeight+1))
    for(const id of ['pianoUp','pianoClose','pianoRepeat']){
      const box=await p.locator('#'+id).boundingBox()
      assert(box.x>=0 && box.x+box.width<=390,id+' fora da tela')
    }
    if(process.env.FOTO)await p.screenshot({path:process.env.FOTO.replace('.png','-2.png')})
    assert.deepEqual(errors,[])
    console.log('Piano OK')
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
