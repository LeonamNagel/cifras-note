// Confere o pianinho no navegador. Precisa do servidor local.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {openPage}=require('./inventadas.cjs')
const url=process.env.CIFRAS_URL || 'http://127.0.0.1:4184/'

;(async()=>{
  const b=await chromium.launch({channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']})
  try{
    const p=await openPage(b,url,{viewport:{width:1440,height:800}})
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    await p.addInitScript(()=>{
      // Anote as frequências realmente tocadas.
      window.played=[]
      const start=OscillatorNode.prototype.start
      OscillatorNode.prototype.start=function(at){window.played.push(this.frequency.value);return start.call(this,at)}
      // As amostras de piano levam a nota de origem e a mudança de velocidade.
      const sample=AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start=function(...a){
        if(this.buffer?.root)window.sampled=(window.sampled||0)+1,window.played.push(440*2**((this.buffer.root-69)/12)*this.playbackRate.value)
        return sample.apply(this,a)
      }
    })
    await p.goto(url)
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
      for(let i=0;i<200;i++){
        const at=await p.evaluate(()=>document.querySelector('main .line.tuned')?.dataset.anchor)
        if(at===last)break
        last=at
        await p.click('#pianoBack')
      }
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
    await p.click('#pianoOpen')
    await p.click('main .line >> nth=0')
    await p.waitForTimeout(300)
    assert.equal(await p.textContent('#pianoPlay'),'Parar')
    const before=await first(),names=await notes()
    await p.evaluate(()=>window.played=[])
    await p.click('#pianoKeys .first')
    await p.waitForTimeout(100)
    const hz=await p.evaluate(()=>window.played[0])
    assert(Math.abs(12*Math.log2(hz/440)+69-before)<.05)
    assert(await p.evaluate(()=>window.sampled>0),'o piano tocou sem as amostras')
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
    await p.click('#pianoMore')
    await p.click('#pianoDown')
    assert.equal(await first(),before-10)
    await p.click('#pianoUp')
    assert.equal((await notes()).length,names.length)
    await p.click('#pianoMore')
    // Melodia, ambos e harmonia: conte as notas mandadas ao som.
    const sent=async mode=>{
      await p.click('#pianoMode [value='+mode+']')
      if(await p.textContent('#pianoPlay')==='Parar')await p.click('#pianoPlay')
      await p.evaluate(()=>window.played=[])
      await p.click('#pianoPlay')
      await p.waitForTimeout(250)
      return p.evaluate(()=>window.played.length)
    }
    const tall=()=>p.evaluate(()=>document.querySelector('#piano').offsetHeight)
    const height=await tall()
    const only=await sent('melody'),both=await sent('both')
    assert.equal(await p.locator('#pianoKeys .chord').count()>0,true)
    assert.equal(await p.locator('main .tuned [data-chord].lit').count()<=1,true)
    if(process.env.FOTO)await p.screenshot({path:process.env.FOTO})
    const harmony=await sent('harmony')
    assert.equal(await tall(),height)
    assert(await p.$$eval('main .column',cols=>cols.every(c=>c.scrollHeight<=c.clientHeight+1)),'cifra cortada')
    assert(only>0 && harmony>0 && both===only+harmony,[only,both,harmony].join())
    // Só harmonia não entrega as notas da melodia.
    assert((await notes()).every(n=>!n))
    assert.equal(await p.locator('#pianoKeys .used').count(),0)
    if(process.env.FOTO)await p.screenshot({path:process.env.FOTO.replace('.png','-3.png')})
    await p.click('#pianoMode [value=melody]')
    // O tom também muda ali embaixo, e o verso recomeça no tom novo.
    const base=await first()
    assert.equal(await p.textContent('#pianoTone'),'Tom F#m (+2)')
    if(await p.textContent('#pianoPlay')==='Tocar')await p.click('#pianoPlay')
    await p.evaluate(()=>window.played=[])
    await p.click('#pianoSharp')
    await p.waitForTimeout(200)
    assert.equal(await first(),base+1)
    assert.equal(await p.textContent('#pianoPlay'),'Parar')
    assert((await p.evaluate(()=>window.played.length))>0)
    assert.match(await p.textContent('#key'),/^Tom Gm/)
    if(process.env.FOTO)await p.screenshot({path:process.env.FOTO})
    for(let i=0;i<3;i++)await p.click('#pianoFlat')
    await p.waitForTimeout(100)
    assert.equal(await p.textContent('#pianoTone'),'Tom Em')
    assert.equal(await first(),base-2)
    // Fechar devolve a cifra como era. Sem melodia, o botão some.
    await p.click('#pianoClose')
    assert(await p.isHidden('#piano'))
    assert.equal(await p.locator('.line.tuned').count(),0)
    await p.keyboard.press('p')
    assert(await p.isVisible('#piano'))
    // Abre com um verso pronto, sem tocar sozinho.
    assert((await notes()).length)
    assert.equal(await p.textContent('#pianoPlay'),'Tocar')
    await open('3x4')
    assert(await p.isHidden('#pianoOpen') && await p.isHidden('#piano'))
    await p.keyboard.press('p')
    assert.match(await p.textContent('#toast'),/ainda não tem melodia/)
    assert(await p.isHidden('#piano'))
    // Sem pausar, segue até o último verso e para, virando as páginas.
    await open('Tempo Perdido')
    await p.click('#pianoOpen')
    const walk=await p.evaluate(async()=>{
      const real=window.setTimeout,q=s=>document.querySelector(s)
      // Encurte as esperas para não ouvir a música inteira no teste.
      window.setTimeout=(f,ms,...a)=>real(f,ms/40,...a)
      const seen=[]
      const now=()=>q('main .line.tuned')?.dataset.anchor
      q('#pianoPlay').click()
      for(let i=0;i<4000;i++){
        await new Promise(r=>real(r,5))
        if(now()!==seen.at(-1))seen.push(now())
        if(q('#pianoPlay').textContent==='Tocar')break
      }
      window.setTimeout=real
      return {seen,end:q('#pianoPlay').textContent,lines:new Set(seen).size}
    })
    assert.equal(walk.end,'Tocar')
    assert.equal(walk.lines,34)
    assert.equal(walk.seen.length,34)
    assert(!walk.seen.includes(undefined))
    // Com Repetir, fica no mesmo verso. Pausar segura onde está.
    await p.click('main .line >> nth=0')
    await p.waitForTimeout(200)
    await p.click('#pianoPlay')
    const held=await p.evaluate(()=>document.querySelector('main .line.tuned').dataset.anchor)
    await p.waitForTimeout(6000)
    assert.equal(await p.evaluate(()=>document.querySelector('main .line.tuned').dataset.anchor),held)
    // Trocar de música fecha o piano. Ele só abre quando pedido.
    await open('Malandragem')
    await p.click('#pianoOpen')
    await open('Pais e Filhos')
    assert(await p.isHidden('#piano') && await p.isVisible('#pianoOpen'))
    await p.setViewportSize({width:390,height:844})
    await p.click('#pianoOpen')
    await p.click('main .line >> nth=0')
    await p.waitForTimeout(300)
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth && document.querySelector('#piano').getBoundingClientRect().bottom<=innerHeight+1))
    await p.click('#pianoMore')
    for(const id of ['pianoMode','pianoFlat','pianoSharp','pianoMore','pianoUp','pianoClose','pianoRepeat']){
      const box=await p.locator('#'+id).boundingBox()
      assert(box.x>=0 && box.x+box.width<=390,id+' fora da tela')
    }
    await p.click('#pianoMore')
    await p.click('#pianoMode [value=both]')
    await p.waitForTimeout(200)
    if(process.env.FOTO)await p.screenshot({path:process.env.FOTO.replace('.png','-2.png')})
    assert.deepEqual(errors,[])
    console.log('Piano OK')
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
