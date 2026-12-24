// Confere a extensão no Chromium, com página e fala simuladas.
// O Cifra Club recusa navegador automatizado: confira a página real no Chrome.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {cp,mkdtemp,readFile,writeFile,rm}=require('node:fs/promises')
const {tmpdir}=require('node:os')
const {join}=require('node:path')

// Roda no mundo isolado da extensão. A página manda nele por eventos.
function fake(){
  const root=document.documentElement,state={'pt-BR':'available','en-US':'downloadable'}
  class Speech{
    static available({langs}){return Promise.resolve(state[langs[0]])}
    static install({langs}){state[langs[0]]='available';return Promise.resolve(true)}
    start(){
      Speech.current=this
      this.finals=[]
      root.dataset.engine=this.lang+' '+(this.processLocally?'local':'online')
      this.onstart()
    }
    abort(){delete root.dataset.engine}
  }
  Object.defineProperty(Speech.prototype,'processLocally',{value:false,writable:true})
  globalThis.SpeechRecognition=Speech
  document.addEventListener('falar',event=>{
    const engine=Speech.current
    engine.finals.push(Object.assign([{transcript:event.detail,confidence:.9}],{isFinal:true}))
    engine.onresult({results:[...engine.finals]})
  })
  document.addEventListener('cair',event=>Speech.current.onerror({error:event.detail}))
}

const nouns='praia canoa estrela casa areia garoa cidade estrada'.split(' ')
const verbs='encontrei desenhei guardei procurei visitei pintei'.split(' ')
const verses=nouns.flatMap(n=>verbs.map(v=>'Eu '+v+' a '+n+' de manhã'))
const song=list=>'<pre><div>[Intro] <b>G</b>  <b>D</b>\n\n</div>'+list.map(l=>'<div>   <b>G</b>       <b>Em</b>\n\u200b'+l+'\n</div>').join('')+'</pre>'
const page=list=>'<!doctype html><meta charset="utf-8"><body style="margin:0;background:#191919;color:#eee"><main style="padding:0 40px 900px"><div id="diagramas" style="position:sticky;top:0;height:170px;background:#333">Diagramas</div>'+song(list)+'</main>'
const english=['I painted the boat for you','We carried all the lanterns','And you walked to the river']

;(async()=>{
  const dir=await mkdtemp(join(tmpdir(),'cifras-extensao-')),copy=join(dir,'extensao')
  let context
  try{
    await cp(join(__dirname,'..','extensao'),copy,{recursive:true})
    const loader=join(copy,'carregar.js')
    await writeFile(loader,'('+fake+')()\n'+await readFile(loader,'utf8'))
    context=await chromium.launchPersistentContext(join(dir,'perfil'),{channel:'chromium',headless:true,
      viewport:{width:1280,height:720},reducedMotion:'reduce',
      args:['--disable-extensions-except='+copy,'--load-extension='+copy]})
    const p=await context.newPage()
    p.setDefaultTimeout(8000)
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    await context.route('https://www.cifraclub.com.br/teste/**',route=>route.fulfill({contentType:'text/html',
      body:page(route.request().url().includes('inglesa')?english:verses)}))
    const say=text=>p.evaluate(t=>document.dispatchEvent(new CustomEvent('falar',{detail:t})),text)
    const marked=(name='cifras-verso')=>p.evaluate(n=>[...CSS.highlights.get(n) || []].map(r=>r.toString())[0],name)
    const top=()=>p.evaluate(()=>[...CSS.highlights.get('cifras-verso')][0].getBoundingClientRect().top)
    const engine=()=>p.evaluate(()=>document.documentElement.dataset.engine)

    await p.goto('https://www.cifraclub.com.br/teste/musica/')
    await p.locator('#mic').click()
    await p.waitForFunction(()=>document.documentElement.dataset.engine)
    assert.equal(await engine(),'pt-BR local')
    for(const verse of verses.slice(0,12)){
      await say(verse)
      assert.equal(await marked(),verse)
      await p.waitForTimeout(500)
    }
    // O palpite já sobe a letra: o verso cantado fica no quarto do topo ou pouco acima.
    assert.ok(await top()>185 && await top()<260,'posição '+await top())
    console.log('OK voz, destaque e rolagem')

    const before=await p.evaluate(()=>scrollY)
    await p.mouse.move(300,300)
    await p.mouse.wheel(0,400)
    await p.waitForFunction(y=>scrollY>y+300,before)
    await p.waitForTimeout(900)
    assert.ok(await p.evaluate(()=>scrollY)>before+300,'a rolagem manual foi desfeita')
    await say(verses[12])
    await p.waitForFunction(()=>Math.abs([...CSS.highlights.get('cifras-verso')][0].getBoundingClientRect().top-215)<60)
    console.log('OK rolagem manual')

    const target=verses[10]
    await p.getByText(target).click({position:{x:60,y:28}})
    assert.equal(await marked(),target)
    await p.evaluate(html=>{document.querySelector('pre').outerHTML=html.replaceAll('>G<','>A<')},song(verses))
    await p.waitForFunction(()=>[...CSS.highlights.get('cifras-verso')][0]?.toString())
    assert.equal(await marked(),target)
    assert.equal(await engine(),'pt-BR local')
    console.log('OK clique e troca de tom')

    await p.evaluate(()=>document.dispatchEvent(new CustomEvent('cair',{detail:'network'})))
    assert.match(await p.locator('[role=status]').innerText(),/Confira o pacote/)
    assert.equal(await engine(),undefined)

    await p.goto('https://www.cifraclub.com.br/teste/inglesa/')
    await p.locator('#mic').click()
    assert.match(await p.locator('[role=status]').innerText(),/inglês.*falta baixar/)
    assert.equal(await engine(),undefined)
    await p.getByText('Baixar',{exact:true}).click()
    await p.getByText('Começar',{exact:true}).click()
    await p.waitForFunction(()=>document.documentElement.dataset.engine==='en-US local')
    await say(english[0])
    assert.equal(await marked(),english[0])
    await p.locator('#mic').click()
    assert.equal(await engine(),undefined)
    assert.equal(await marked(),undefined)
    console.log('OK pacote de inglês')
    assert.deepEqual(errors,[])

  }finally{
    await context?.close()
    await rm(dir,{recursive:true,force:true})
  }
})().catch(e=>{console.error(e);process.exitCode=1})
