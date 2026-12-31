// Confere a tela do celular com toque e fala simulada, em pé e deitado.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {join}=require('node:path')
const android='Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36'
const iphone='Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1'
const url='http://127.0.0.1:4184/'

function setup(){
  window.engines=[]
  window.broken=0
  class Engine{
    start(){
      engines.push(this);this.list=[]
      if(broken>0){broken--;queueMicrotask(()=>{this.onerror?.({error:'aborted'});this.onend?.()});return}
      this.onstart()
    }
    emit(transcript,isFinal,confidence){
      this.list.push(Object.assign([{transcript,confidence}],{isFinal}))
      this.onresult({resultIndex:this.list.length-1,results:[...this.list]})
    }
    // O Android repete a fala inteira a cada palavra, sempre marcada como final.
    phrase(text){
      const words=text.split(' ')
      if(/Android/.test(navigator.userAgent)){
        for(let i=1;i<=words.length;i++)this.emit(words.slice(0,i).join(' '),true,0)
        this.emit(text,true,.9)
        this.onend()
      }else this.emit(text,true,.9)
    }
    abort(){queueMicrotask(()=>this.onend?.())}
  }
  window.SpeechRecognition=Engine
  window.lyric=el=>{
    const copy=el.cloneNode(true)
    copy.querySelectorAll('[data-chord],b').forEach(chord=>chord.remove())
    return copy.textContent.trim()
  }
  const chorus='[C]Canta que a rua res[D]ponde\n[G]Bate na palma da [Em]mão\n[C]Ninguém pergunta de [D]onde\nVem [G]vindo esse violão'
  const raw='[Introdução]\nG D Em C\n\n[Verso 1]\n[G]Deixei a varanda a[D/F#]cesa\nPra [Em]noite saber che[C]gar\n[G]Tem pão e café na [D]mesa\nE [Em]rede pra descan[C]sar quem chegou de longe\n\n[Refrão]\n'+chorus+
    '\n\n[Verso 2]\n[G]O vento trouxe a vi[D]zinha\n[Em]Com um pandeiro e um sor[C]riso\n[G]Quem veio só de pas[D]sinho\n[Em]Ficou até sem a[C]viso\n\n[Ponte]\n[Am]Lua redonda no te[D]lhado\n[Am]Cachorro dorme no por[D]tão\n[Am]Ninguém precisa de re[C]cado\n[D]Pra dividir o mesmo chão'
  if(!localStorage.getItem('cifras:library'))localStorage.setItem('cifras:library',JSON.stringify([
    {id:'varanda',name:'Varanda Acesa',artist:'Exemplo',key:'G',raw},{id:'outra',name:'Outra Canção',key:'D',raw:'[Verso]\n[D]Sol na areia\n[A]Vento no mar'}]))
  if(!localStorage.getItem('cifras:session'))localStorage.setItem('cifras:session',JSON.stringify({id:'varanda',position:'0-0'}))
  if(!localStorage.getItem('cifras:queue'))localStorage.setItem('cifras:queue',JSON.stringify(['outra']))
}

async function open(b,width,height,userAgent){
  const context=await b.newContext({viewport:{width,height},isMobile:true,hasTouch:true,deviceScaleFactor:2,userAgent,serviceWorkers:'block'})
  const p=await context.newPage()
  await p.addInitScript(()=>sessionStorage.setItem('cifras:tela','musica'))
  p.setDefaultTimeout(6000)
  p.errors=[]
  p.on('pageerror',e=>p.errors.push(e.message))
  await p.route(url+'**',route=>{
    const file=new URL(route.request().url()).pathname.slice(1) || 'index.html'
    return /^(?:[\w-]+\/)?[\w.-]+\.(?:html|css|js|svg|png|webmanifest)$/.test(file)?route.fulfill({path:join(__dirname,'..',file)}):route.fulfill({status:404,body:''})
  })
  await p.addInitScript(setup)
  await p.goto(url)
  await p.waitForSelector('body[data-loaded=true]',{timeout:25000})
  p.settled=()=>p.waitForFunction(()=>![...document.querySelectorAll('main .column')].some(c=>c.getAnimations().length))
  p.sing=async text=>{
    const count=await p.evaluate(t=>{const n=engines.length;engines.at(-1).phrase(t);return n},text)
    if(userAgent===android)await p.waitForFunction(n=>engines.length>n,count)
    await p.waitForTimeout(30);await p.settled()
  }
  p.state=()=>p.evaluate(()=>{
    const m=document.querySelector('main').getBoundingClientRect(),el=document.querySelector('main .singing'),r=el?.getBoundingClientRect()
    const parts=['#rail','main','#phoneBar'].map(s=>document.querySelector(s).getBoundingClientRect())
    const lines=[...document.querySelectorAll('main .line')]
    return {text:el && lyric(el),at:r && (r.top-m.top)/m.height,visible:[...document.querySelectorAll('main .singing')].some(l=>{const q=l.getBoundingClientRect();return q.top>=m.top && q.bottom<=m.bottom}),
      seen:lines.filter(l=>{const q=l.getBoundingClientRect();return q.top>=m.top && q.bottom<=m.bottom}).length,
      find:document.querySelector('#phoneFind').textContent,mic:document.querySelector('#phoneMic').textContent,
      wide:document.documentElement.scrollWidth>innerWidth || lines.some(l=>l.getBoundingClientRect().right>m.right+1),
      cut:parts.some(q=>q.left<-1 || q.top<-1 || q.right>innerWidth+1 || q.bottom>innerHeight+1),
      size:parseFloat(getComputedStyle(document.querySelector('main')).fontSize)}
  })
  p.shot=name=>process.env.SHOTS && p.screenshot({path:join(process.env.SHOTS,name+'-'+width+'x'+height+'.png')})
  p.drag=async by=>{
    const c=await context.newCDPSession(p),x=width*.3,y=height*(by<0?.7:.3)
    await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
    for(let i=1;i<=8;i++){await c.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+by*i/8}]});await p.waitForTimeout(12)}
    await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    // O embalo do dedo ainda leva a letra por um instante.
    await p.evaluate(async()=>{
      const y=()=>document.querySelector('main .column').style.transform
      for(let same=0,last=y();same<4;){await new Promise(done=>setTimeout(done,40));same=y()===last?same+1:0;last=y()}
    })
  }
  return p
}

async function roda(b,width,height,userAgent){
  const p=await open(b,width,height,userAgent)
  let s=await p.state()
  assert.ok(!s.wide && !s.cut,'nada fora da tela')
  assert.equal(s.mic,'Ligar voz')
  assert.equal(await p.locator('header').first().isVisible(),false)
  assert.match(await p.textContent('.phoneHead'),/Varanda Acesa.*Exemplo · Tom G/)
  await p.shot('inicio')

  await p.tap('#phoneMic')
  assert.equal((await p.state()).mic,'Ouvindo')
  for(const verse of ['Deixei a varanda acesa','Pra noite saber chegar','Tem pão e café na mesa']){
    await p.sing(verse.toLowerCase())
    s=await p.state()
    assert.equal(s.text,verse)
    assert.ok(s.visible && !s.wide)
    assert.equal(s.find,'Músicas')
  }
  assert.ok(s.seen>=(height<width?3:5),'versos na tela '+s.seen)
  await p.shot('cantando')

  // Barulho não mexe na tela.
  const top=await p.evaluate(()=>document.querySelector('main .column').style.transform)
  await p.sing('cadê a cerveja gelada')
  assert.equal(await p.evaluate(()=>document.querySelector('main .column').style.transform),top)

  // Frases perdidas: reencontra adiante e oferece a volta.
  await p.sing('bate na palma da mão')
  s=await p.state()
  assert.equal(s.text,'Bate na palma da mão')
  assert.equal(s.find,'Voltar')
  await p.shot('voltar')
  await p.tap('#phoneFind');await p.settled()
  s=await p.state()
  assert.equal(s.text,'Tem pão e café na mesa')
  assert.equal(s.find,'Músicas')
  await p.sing('e rede pra descansar quem chegou de longe')
  assert.match((await p.state()).text,/^E rede/)

  // Quem arrasta para ler adiante não é puxado de volta pela voz.
  await p.drag(-height*.35)
  s=await p.state()
  assert.equal(s.find,'Ao verso')
  assert.match(s.text,/^E rede/,'arrastar não toca no verso')
  const read=await p.evaluate(()=>document.querySelector('main .column').style.transform)
  await p.sing('canta que a rua responde')
  assert.equal(await p.evaluate(()=>document.querySelector('main .column').style.transform),read)
  await p.tap('#phoneFind');await p.settled()
  s=await p.state()
  assert.ok(s.visible)
  assert.equal(s.text,'Canta que a rua responde')

  // O toque no acorde, com a escuta ligada, leva ao verso.
  await p.locator('main .line',{hasText:'Ninguém pergunta'}).locator('[data-chord]').first().tap();await p.settled()
  assert.equal((await p.state()).text,'Ninguém pergunta de onde')
  assert.equal(await p.locator('#fretboard').count() && await p.locator('#fretboard').isVisible(),false)

  // A escuta que cai por um instante volta sozinha.
  await p.evaluate(()=>{broken=2;engines.at(-1).onend()})
  await p.waitForTimeout(1300)
  assert.equal((await p.state()).mic,'Ouvindo')
  await p.sing('vem vindo esse violão')
  assert.equal((await p.state()).text,'Vem vindo esse violão')

  // Tela apagada: a escuta para e volta junto.
  const hide=on=>p.evaluate(v=>{Object.defineProperty(document,'hidden',{configurable:true,value:v});document.dispatchEvent(new Event('visibilitychange'))},on)
  await hide(true)
  assert.equal((await p.state()).mic,'Ligar voz')
  await hide(false)
  assert.equal((await p.state()).mic,'Ouvindo')

  // Ajustes: tamanho, luz, tom e idioma.
  const before=(await p.state()).size
  await p.tap('#phoneTune');await p.waitForTimeout(250)
  const box=await p.locator('#phoneSheet').boundingBox()
  assert.ok(box.x>=0 && box.y>=0 && box.x+box.width<=width+1 && box.y+box.height<=height+1,JSON.stringify(box))
  assert.equal(await p.evaluate(()=>{const s=document.querySelector('#phoneSheet');return s.scrollWidth>s.clientWidth}),false)
  await p.shot('ajustes')
  await p.tap('#phoneMore')
  assert.ok((await p.state()).size>before)
  await p.tap('#phoneSharp')
  assert.equal(await p.textContent('#phoneKey'),'Ab')
  await p.tap('#phoneFlat')
  await p.tap('#phoneLight [value=amber]')
  assert.equal(await p.evaluate(()=>getComputedStyle(document.body).getPropertyValue('--gold').trim()),'#d8913a')
  await p.tap('#phoneLang [value=en-US]')
  assert.equal(await p.evaluate(()=>engines.at(-1).lang),'en-US')
  await p.waitForTimeout(100);await p.shot('ambar')
  await p.tap('#phoneTune');await p.tap('#phoneLight [value=light]');await p.tap('#phoneSheet .close');await p.shot('claro')

  // Ferramentas e mapa abrem inteiros.
  for(const [open,dialog] of [['#key','#tuning'],['#about','#info'],['#practice','#rehearsal'],['#tools','#options'],['#openTuner','#tuner']]){
    await p.tap('#phoneTune')
    await p.locator('#phoneTools [value="'+open+'"]').tap()
    const r=await p.locator(dialog).boundingBox()
    assert.ok(r && r.x>=0 && r.x+r.width<=width+1,dialog)
    assert.deepEqual(await p.evaluate(d=>[...document.querySelectorAll(d+' button')].filter(e=>{const q=e.getBoundingClientRect();return q.width && (q.left<0 || q.right>innerWidth)}).map(e=>e.textContent),dialog),[],dialog)
    await p.evaluate(d=>document.querySelector(d).close(),dialog)
  }
  await p.tap('#rail',{position:{x:width*.5,y:12}})
  assert.ok(await p.locator('#sections').isVisible())
  await p.locator('#sectionList button',{hasText:'Ponte'}).tap();await p.settled()
  assert.equal(await p.textContent('#map span'),'05  Ponte')

  // A próxima da fila fica no fim da letra, e a voz continua ligada.
  await p.drag(-height*.6);await p.drag(-height*.6);await p.drag(-height*.6);await p.waitForTimeout(900)
  await p.shot('fim')
  await p.tap('.phoneNext');await p.settled()
  assert.match(await p.textContent('.phoneHead'),/Outra Canção/)
  // Música nova começa do começo: o botão volta a ser Músicas, e um toque abre.
  assert.equal((await p.state()).find,'Músicas')
  await p.tap('#phoneFind')
  await p.waitForSelector('#library[open]')
  await p.waitForFunction(()=>!document.querySelector('#library').getAnimations({subtree:true}).length)
  // O repertório ocupa a tela, e o teclado só abre quando alguém toca na busca.
  const lib=await p.evaluate(()=>{const r=document.querySelector('#library').getBoundingClientRect()
    return {full:r.width===innerWidth && r.height===innerHeight,typing:document.activeElement.id==='query',
      small:[...document.querySelectorAll('#library :is(#closeLib,#filters button,.track>button)')].filter(e=>{const q=e.getBoundingClientRect();return q.width && (q.width<44 || q.height<44)}).length}})
  assert.deepEqual(lib,{full:true,typing:false,small:0})
  await p.fill('#query','varanda');await p.waitForTimeout(150);await p.shot('musicas')
  await p.locator('#results .trackName').first().tap()
  assert.match(await p.textContent('.phoneHead'),/Varanda Acesa/)

  // Girar o aparelho conserva o verso.
  await p.tap('#map');await p.locator('#sectionList button',{hasText:'Ponte'}).tap();await p.settled()
  await p.locator('main .line',{hasText:'Lua redonda'}).tap();await p.settled()
  await p.setViewportSize({width:height,height:width});await p.waitForTimeout(150)
  s=await p.state()
  assert.ok(!s.wide && !s.cut)
  assert.equal(await p.evaluate(()=>{const m=document.querySelector('main').getBoundingClientRect(),r=[...document.querySelectorAll('main .line')].find(l=>lyric(l).startsWith('Lua')).getBoundingClientRect();return r.top>=m.top && r.bottom<=m.bottom}),true)
  assert.deepEqual(p.errors,[])
  await p.context().close()
  console.log(width+'x'+height,userAgent===android?'Android':'iPhone','ok ·',s.size.toFixed(0)+' px girado')
}

// A espera depende do relógio: um caso só.
async function espera(b){
  const p=await open(b,390,844,android)
  await p.tap('#phoneMic')
  await p.sing('deixei a varanda acesa')
  await p.waitForSelector('body.waiting',{timeout:12000})
  assert.equal((await p.state()).mic,'Esperando')
  await p.shot('espera')
  await p.sing('tem pão e café na mesa')
  assert.equal((await p.state()).mic,'Ouvindo')
  assert.equal((await p.state()).text,'Tem pão e café na mesa')
  // Gravar no celular não abre o microfone uma segunda vez.
  await p.evaluate(()=>{window.asked=0;navigator.mediaDevices.getUserMedia=()=>{asked++;return Promise.reject()}})
  await p.tap('#phoneTune');await p.locator('#phoneTools [value="#record"]').tap()
  await p.waitForSelector('body.recording')
  assert.equal(await p.evaluate(()=>asked),0)
  assert.deepEqual(p.errors,[])
  console.log('espera e gravação ok')
}

// Abrir uma música no celular já liga a escuta, a não ser que a pessoa a
// tenha desligado no botão.
async function automatica(b){
  const p=await open(b,390,844,android)
  const pick=async name=>{
    await p.tap('#phoneFind')
    await p.waitForSelector('#library[open]')
    await p.fill('#query',name);await p.waitForTimeout(200)
    await p.locator('#library .track>button').first().tap()
    await p.waitForFunction(n=>document.querySelector('.phoneHead')?.textContent.includes(n),name)
    await p.waitForTimeout(100)
  }
  assert.equal((await p.state()).mic,'Ligar voz','sem microfone liberado, abrir o app não liga')
  await pick('Outra Canção')
  assert.equal((await p.state()).mic,'Ouvindo')
  await p.tap('#phoneMic')
  assert.equal((await p.state()).mic,'Ligar voz')
  await pick('Varanda Acesa')
  assert.equal((await p.state()).mic,'Ligar voz','desligada no botão, continua desligada')
  await p.tap('#phoneMic')
  await pick('Outra Canção')
  assert.equal((await p.state()).mic,'Ouvindo')
  // O botão no canto de cima volta ao Início, e de lá dá para continuar a música.
  const corner=await p.locator('#railHome').boundingBox()
  assert.ok(corner && corner.x<30 && corner.y<60 && corner.width>=44,'Início no canto de cima, à esquerda')
  await p.tap('#railHome')
  await p.waitForSelector('#home[open]')
  await p.locator('#home .resume').tap()
  await p.waitForSelector('#home:not([open])',{state:'attached'})
  assert.ok((await p.textContent('.phoneHead')).includes('Outra Canção'))
  assert.deepEqual(p.errors,[])
  await p.context().close()
  console.log('escuta automática ok')
}

;(async()=>{
  const b=await chromium.launch({channel:'chrome'})
  const jobs=[roda(b,390,844,iphone),roda(b,412,915,android),roda(b,844,390,iphone),roda(b,740,360,android),roda(b,320,568,iphone),espera(b),automatica(b)]
  const failed=(await Promise.allSettled(jobs)).filter(r=>r.status==='rejected')
  for(const {reason} of failed)console.error(reason)
  await b.close()
  if(!failed.length)console.log('Celular conferido.')
  process.exit(failed.length?1:0)
})()
