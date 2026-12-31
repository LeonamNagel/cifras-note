// Confere que Configurar voz e Importar cifra devolvem a escuta ao fechar.
// Precisa do servidor local.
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
    })
    await p.goto(url+'?musica=armandinho/semente')
    await p.waitForSelector('body[data-loaded=true]')
    const on=v=>p.waitForFunction(v=>document.querySelector('#stageVoice').ariaPressed===v,v)
    const options=async()=>{await p.click('#tools');await p.waitForSelector('#options[open]')}
    await p.click('#voice')
    await on('true')

    // Configurar voz e desistir: a escuta volta.
    await options()
    await p.click('#voiceSettings')
    await p.waitForSelector('#voiceDialog[open]')
    await on('false')
    await p.click('#cancelVoice')
    await on('true')
    // Com Esc também.
    await options()
    await p.click('#voiceSettings')
    await p.waitForSelector('#voiceDialog[open]')
    await p.keyboard.press('Escape')
    await on('true')
    // Começar pelo diálogo continua ligado, uma vez só.
    await options()
    await p.click('#voiceSettings')
    await p.click('#startVoice')
    await on('true')

    // Importar cifra e cancelar: a escuta volta.
    await options()
    await p.click('#add')
    await p.waitForSelector('#importer[open]')
    await on('false')
    await p.click('#cancel')
    await on('true')

    // Desligada antes, continua desligada.
    await p.click('#voice')
    await on('false')
    await options()
    await p.click('#add')
    await p.click('#cancel')
    await p.waitForTimeout(300)
    assert.equal(await p.getAttribute('#stageVoice','aria-pressed'),'false')
    assert.deepEqual(errors,[])
    console.log('Pausas da escuta conferidas.')
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)})
