// Confere os painéis com a escuta: o Esc fecha o painel antes de sair do
// Palco, a Distância espera o piano fechar para ligar a voz, e a pausa avisa.
// Precisa do servidor local e de uma música com melodia.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {openPage}=require('./inventadas.cjs')
const url=process.env.CIFRAS_URL || 'http://127.0.0.1:4184/'

;(async()=>{
  const b=await chromium.launch({channel:'chrome'})
  try{
    const p=await openPage(b,url,{viewport:{width:1440,height:900}})
    p.setDefaultTimeout(10000)
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    await p.addInitScript(()=>{
      window.SpeechRecognition=class{
        start(){this.onstart?.()}
        abort(){queueMicrotask(()=>this.onend?.())}
        stop(){queueMicrotask(()=>this.onend?.())}
      }
      // Sem microfone de verdade: a gravação guarda só o acompanhamento.
      if(navigator.mediaDevices)navigator.mediaDevices.getUserMedia=()=>Promise.reject(new Error('sem microfone'))
    })
    await p.goto(url)
    await p.waitForSelector('body[data-loaded=true]')
    const list=await p.evaluate(()=>fetch('melodias/indice.json').then(r=>r.ok?r.json():[]).catch(()=>[]))
    if(!list.includes('legiao-urbana--tempo-perdido')){console.log('Sem a melodia de Tempo Perdido: painéis não conferidos.');return}
    await p.click(await p.isVisible('#home')?'#homeSearch':'#songs')
    await p.fill('#query','Tempo Perdido')
    await p.waitForTimeout(250)
    await p.press('#query','Enter')
    await p.waitForFunction(()=>document.querySelector('#title').textContent.startsWith('Tempo Perdido'))
    await p.waitForSelector('#pianoOpen',{state:'visible'})
    const voice=()=>p.getAttribute('#stageVoice','aria-pressed')
    const toast=()=>p.$eval('#toast',el=>el.textContent)

    // Piano aberto e depois a Distância: a voz espera o piano fechar.
    await p.keyboard.press('p')
    await p.waitForSelector('#piano:not([hidden])')
    await p.keyboard.press('d')
    await p.waitForSelector('body.distance.stage')
    assert.equal(await voice(),'false','com o piano aberto a voz espera')
    // O primeiro Esc fecha o piano, e a voz liga nessa hora.
    await p.keyboard.press('Escape')
    await p.waitForSelector('#piano[hidden]',{state:'attached'})
    assert.ok(await p.evaluate(()=>document.body.matches('.distance.stage')),'o Esc fechou só o piano')
    await p.waitForFunction(()=>document.querySelector('#stageVoice').ariaPressed==='true')

    // Abrir o piano pausa a escuta com aviso, e fechar traz de volta.
    await p.keyboard.press('p')
    await p.waitForSelector('#piano:not([hidden])')
    assert.equal(await voice(),'false')
    assert.match(await toast(),/Escuta pausada enquanto o piano toca/)
    await p.keyboard.press('Escape')
    await p.waitForFunction(()=>document.querySelector('#stageVoice').ariaPressed==='true')

    // A batida também fecha no Esc.
    if(await p.isVisible('#strumOpen')){
      await p.keyboard.press('b')
      await p.waitForSelector('#strum:not([hidden])')
      assert.match(await toast(),/Escuta pausada enquanto a batida toca/)
      await p.keyboard.press('Escape')
      await p.waitForSelector('#strum[hidden]',{state:'attached'})
      await p.waitForFunction(()=>document.querySelector('#stageVoice').ariaPressed==='true')
      // Trocar de um painel para o outro não religa a escuta no meio.
      for(const [a,b,close] of [['p','b','#strum'],['b','p','#piano']]){
        await p.keyboard.press(a)
        await p.keyboard.press(b)
        await p.waitForSelector(close+':not([hidden])')
        await p.waitForTimeout(200)
        assert.equal(await voice(),'false','escuta parada com '+close.slice(1)+' tocando')
        await p.keyboard.press('Escape')
        await p.waitForSelector(close+'[hidden]',{state:'attached'})
        await p.waitForFunction(()=>document.querySelector('#stageVoice').ariaPressed==='true')
      }
    }

    // Sem painel aberto, o Esc sai do Palco e da Distância, e a voz desliga.
    await p.keyboard.press('Escape')
    await p.waitForFunction(()=>!document.body.matches('.distance,.stage'))
    assert.equal(await voice(),'false')

    // Trocar de música fecha o Ouvir: o vídeo da seguinte não toca sozinho.
    await p.route(/youtube|ytimg|googlevideo/,route=>route.fulfill({status:200,contentType:'text/html',body:'<html></html>'}))
    await p.keyboard.press('o')
    await p.waitForSelector('#listen:not([hidden])')
    await p.click('#songs')
    await p.fill('#query','Semente')
    await p.waitForTimeout(250)
    await p.press('#query','Enter')
    await p.waitForFunction(()=>!document.querySelector('#title').textContent.startsWith('Tempo Perdido'))
    await p.waitForSelector('#listen[hidden]',{state:'attached'})
    assert.equal(await p.getAttribute('#listenOpen','aria-pressed'),'false')

    // Semente abre o piano em melodia corrida: os dois avisos aparecem juntos.
    if(list.includes('armandinho--semente')){
      await p.click('#voice')
      await p.waitForFunction(()=>document.querySelector('#stageVoice').ariaPressed==='true')
      await p.keyboard.press('p')
      await p.waitForSelector('#piano:not([hidden])')
      const both=await toast()
      if(/Melodia corrida/.test(both))assert.match(both,/Escuta pausada enquanto o piano toca/)
      await p.keyboard.press('Escape')
      await p.waitForFunction(()=>document.querySelector('#stageVoice').ariaPressed==='true')
      await p.click('#voice')
      await p.waitForFunction(()=>document.querySelector('#stageVoice').ariaPressed==='false')
    }

    // Achada pelo nome, a música não mostra aspas vazias de verso.
    await p.click('#songs')
    await p.fill('#query','Semente')
    await p.waitForTimeout(250)
    assert.equal(await p.$$eval('#library .lyricHit',els=>els.filter(el=>el.textContent==='“”').length),0)
    await p.keyboard.press('Escape')
    await p.keyboard.press('Escape')

    // A Distância liga a voz e a gravação começa. Saindo da Distância, a voz
    // segue para a gravação, e desliga quando ela para.
    await p.click('#distance')
    await p.waitForFunction(()=>document.querySelector('#stageVoice').ariaPressed==='true')
    await p.click('#record')
    await p.waitForSelector('#record[aria-pressed=true]')
    await p.click('#distance')
    await p.waitForFunction(()=>!document.body.matches('.distance,.stage'))
    assert.equal(await voice(),'true','a gravação ainda usa a escuta')
    await p.click('#record')
    await p.waitForSelector('#record[aria-pressed=false]')
    await p.waitForFunction(()=>document.querySelector('#stageVoice').ariaPressed==='false')

    // Link vazio não avisa nada. Música que não existe avisa.
    await p.goto(url+'?musica=')
    await p.waitForSelector('body[data-loaded=true]')
    assert.doesNotMatch(await toast(),/Não achei/)
    await p.goto(url+'?musica=ninguem/nada')
    await p.waitForSelector('body[data-loaded=true]')
    assert.match(await toast(),/Não achei essa música\. O app abriu onde você estava/)
    assert.deepEqual(errors,[])

    // Na primeira visita, não há onde voltar.
    const fresh=await openPage(b,url,{viewport:{width:1440,height:900}})
    await fresh.goto(url+'?musica=ninguem/nada')
    await fresh.waitForSelector('body[data-loaded=true]')
    assert.equal(await fresh.$eval('#toast',el=>el.textContent),'Não achei essa música.')
    console.log('Painéis conferidos.')
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)})
