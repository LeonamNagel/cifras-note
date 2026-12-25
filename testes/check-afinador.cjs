// Confere a tela do afinador com cordas simuladas no lugar do microfone.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const url=process.env.CIFRAS_URL || 'http://127.0.0.1:4184/'

;(async()=>{
  // Sem depender da saída de som deste computador.
  const b=await chromium.launch({channel:'chrome',args:['--disable-audio-output']})
  try{
    const p=await b.newPage({viewport:{width:1280,height:800}})
    await p.addInitScript(()=>sessionStorage.setItem('cifras:tela','musica'))
    p.setDefaultTimeout(15000)
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    await p.addInitScript(()=>{
      window.streams=[]
      window.voiceRuns=0
      window.SpeechRecognition=window.webkitSpeechRecognition=class{
        start(){window.voiceRuns++;setTimeout(()=>this.onstart?.())}
        abort(){window.voiceAborted=(window.voiceAborted || 0)+1}
        stop(){}
      }
      navigator.mediaDevices.getUserMedia=async()=>{
        if(window.refuse)throw new DOMException('','NotAllowedError')
        const context=new AudioContext(),out=context.createMediaStreamDestination()
        const gain=context.createGain(),osc=context.createOscillator()
        osc.type='sawtooth'
        osc.frequency.value=110
        gain.gain.value=0
        osc.connect(gain).connect(out)
        osc.start()
        window.pluck=(freq,volume=.1)=>{osc.frequency.value=freq;gain.gain.value=volume}
        window.streams.push(out.stream)
        return out.stream
      }
    })
    await p.goto(url)
    await p.waitForSelector('body[data-loaded=true]')
    const open=async()=>{await p.click('#tools');await p.click('#openTuner')}
    const expect=(state,note,hint)=>p.waitForFunction(([s,n,h])=>document.querySelector('#tuner').dataset.state===s &&
      document.querySelector('#tunerNote').textContent===n && document.querySelector('#tunerHint').textContent.startsWith(h),[state,note,hint],{polling:100})
      .catch(async()=>{throw Error('Esperava '+[state,note,hint]+' e apareceu '+await p.evaluate(()=>[document.querySelector('#tuner').dataset.state,
        document.querySelector('#tunerNote').textContent,document.querySelector('#tunerDetail').textContent,document.querySelector('#tunerHint').textContent].join(' | ')))})
    // O evento de fechar chega logo depois do clique.
    const silent=()=>p.waitForFunction(()=>window.streams.every(s=>s.getTracks().every(t=>t.readyState==='ended')),null,{timeout:1000})

    await p.click('#voice')
    await p.waitForSelector('#voice[aria-pressed=true]')
    await open()
    await p.waitForFunction(()=>window.pluck)
    assert.equal(await p.getAttribute('#voice','aria-pressed'),'false','a voz pausa com o afinador aberto')
    await expect('idle','–','Toque uma corda')
    await p.evaluate(()=>pluck(108))
    await expect('low','A','Baixa')
    if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/baixa.png'})
    await p.evaluate(()=>pluck(113))
    await expect('high','A','Alta')
    await p.evaluate(()=>pluck(110.4))
    await expect('high','A','Falta pouco')
    // A média ainda desce por alguns décimos de segundo antes de parar em +6.
    await p.waitForFunction(()=>/\+[67]$/.test(document.querySelector('#tunerDetail').textContent))
    await p.evaluate(()=>pluck(110))
    await expect('tuned','A','Afinada')
    if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/afinada.png'})
    await p.evaluate(()=>pluck(82.41))
    await expect('tuned','E','Afinada')
    await p.evaluate(()=>pluck(110,0))
    await expect('idle','–','Toque uma corda')

    // Corda frouxa: sem fixar, parece a vizinha.
    await p.evaluate(()=>pluck(92))
    await expect('high','E','Alta')
    await p.click('#tunerStrings button:nth-child(2)')
    await expect('low','A','Baixa')

    await p.click('#tunerKind button[value=ukulele]')
    assert.equal(await p.locator('#tunerStrings b').allTextContents().then(x=>x.join('')),'GCEA')
    await p.evaluate(()=>pluck(261.63))
    await expect('tuned','C','Afinada')

    for(const [width,height] of [[390,844],[320,568],[844,390]]){
      await p.setViewportSize({width,height})
      const fits=await p.$eval('#tuner',d=>d.scrollWidth<=d.clientWidth && d.getBoundingClientRect().right<=innerWidth && d.scrollHeight<=d.clientHeight+1)
      if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/'+width+'.png'})
      assert.ok(fits,'cabe em '+width+'x'+height)
    }
    await p.setViewportSize({width:1280,height:800})

    await p.keyboard.press('Escape')
    await p.waitForSelector('#voice[aria-pressed=true]')
    await silent()
    await p.click('#voice')
    await open()
    await p.waitForFunction(()=>window.streams.length===2)
    await p.click('#tuner .close')
    await silent()
    assert.equal(await p.getAttribute('#voice','aria-pressed'),'false','voz desligada continua desligada')

    await p.evaluate(()=>{window.refuse=true})
    await open()
    await p.waitForSelector('#tunerRetry:visible')
    assert.match(await p.textContent('#tunerHint'),/Microfone bloqueado/)
    await p.evaluate(()=>{window.refuse=false})
    await p.click('#tunerRetry')
    await p.waitForFunction(()=>window.streams.length===3)
    await p.evaluate(()=>pluck(440))
    await expect('tuned','A','Afinada')
    assert.deepEqual(errors,[])
    console.log('Afinador conferido.')
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
