const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {execFileSync}=require('node:child_process')
const {join}=require('node:path')

// --baseline usa os módulos da versão anterior sem mudar o checkout.
// Falhas das regressões nessa versão são intencionais e devem aparecer.
const baseline=process.argv.includes('--baseline')
const oldFiles=['app.js','layout.js','voice.js','match.js']
const originals=baseline?oldFiles.map(file=>[file,execFileSync('git',
  ['show','c11a17a:'+file],{cwd:join(__dirname,'..'),encoding:'utf8'})]):[]

// Chrome real em contexto descartável. Só o serviço de fala é simulado.
// Os resultados finais são cumulativos, as parciais ocupam o mesmo índice.
function setup(early){
  window.engines=[]
  window.SpeechRecognition=class {
    start(){
      window.engines.push(this)
      this.finals=[]
      this.onstart()
    }
    send(transcript,final=true){
      const result=Object.assign([{transcript,confidence:1}],{isFinal:final})
      const resultIndex=this.finals.length
      if(final)this.finals.push(result)
      this.onresult({resultIndex,results:final?[...this.finals]:[...this.finals,result]})
    }
    abort(){
      this.aborted=true
      queueMicrotask(()=>this.onend?.())
    }
  }
  window.sing=(...args)=>engines.at(-1).send(...args)
  window.lyric=el=>{
    const copy=el.cloneNode(true)
    copy.querySelectorAll('[data-chord],b').forEach(chord=>chord.remove())
    return copy.textContent.trim()
  }
  const nouns='praia canoa estrela casa areia garoa cidade estrada janela varanda montanha madeira'.split(' ')
  const verbs='encontrei desenhei guardei procurei visitei pintei abracei imaginei'.split(' ')
  const raw=nouns.map(n=>'[Verso]\n'+verbs.map(v=>early?'[G]'+v+' '+n+' de manhã':'[G]Eu '+v+' a '+n).join('\n')).join('\n\n')
  const chorus='[Refrão]\n'+['A lua clareou o quintal','Meu cavalo correu pela serra','Ninguém escutou o trovão',
    'Deixei a lanterna acesa','Voltei cantando sozinho','O rio levou minha pressa'].map(v=>'[G]'+v).join('\n')
  const id='ensaio'
  // Mesma letra, título diferente. Um resultado atrasado da primeira
  // música também seria uma evidência convincente para a segunda.
  localStorage.setItem('cifras:library',JSON.stringify([{id,name:'Ensaio',raw},
    {id:'outra',name:'Outra gravação',raw},
    // O primeiro trecho volta igual no fim, como um refrão.
    {id:'coro',name:'Coro repetido',raw:chorus+'\n\n'+raw+'\n\n'+chorus}]))
  localStorage.setItem('cifras:session',JSON.stringify({id,position:'0-0'}))
}

const desktop={width:1440,height:708}
const portrait={width:390,height:844}
const landscape={width:844,height:390}
const column='main .column:not(.outgoing)'
const rows=(p,col)=>p.locator(column).nth(col).locator('.line')
const first=p=>rows(p,0).first()
const anchor=line=>line.getAttribute('data-anchor')
const verse=line=>line.evaluate(el=>lyric(el))
const number=p=>p.locator('output').evaluate(el=>parseInt(el.textContent))
const sing=(p,text,final=true)=>p.evaluate(([s,f])=>sing(s,f),[text,final])
const highlighted=p=>p.locator(column+' .singing, footer.carry .singing')
async function expectLine(p,line,col){
  assert.equal(await highlighted(p).count(),1,'Um único destaque')
  assert.equal(await anchor(highlighted(p)),line,'Verso em acompanhamento')
  if(col!==undefined)assert.equal(await rows(p,col).evaluateAll(a=>a.some(el=>el.matches('.singing'))),
    true,'Esperava destaque na coluna '+(col+1))
}

async function open(browser,viewport,motion,errors,early){
  // Janela estreita no computador. Com toque, a tela é a do celular: check-celular.cjs.
  const p=await browser.newPage({viewport,reducedMotion:motion,serviceWorkers:'block'})
  p.setDefaultTimeout(5000)
  p.on('pageerror',e=>errors.push(e.message))
  // Carregue os módulos reais diretamente do checkout. Assim a validação
  // não depende da disponibilidade do servidor compartilhado.
  await p.route('http://127.0.0.1:4184/**',route=>{
    const file=new URL(route.request().url()).pathname.slice(1)||'index.html'
    if(!/^(?:[\w-]+\/)?[\w.-]+\.(?:html|css|js|svg|png|webmanifest)$/.test(file))
      return route.fulfill({status:404,body:''})
    return route.fulfill({path:join(__dirname,'..',file)})
  })
  for(const [file,body] of originals)await p.route('**/'+file,r=>r.fulfill({body,contentType:'application/javascript'}))
  // Os cenários usam só as duas importações. Evite centenas de downloads
  // concorrentes e mantenha este teste reproduzível sem o catálogo privado.
  await p.route('**/cifras/*.txt',r=>r.fulfill({status:404,body:''}))
  await p.addInitScript(setup,early)
  await p.goto('http://127.0.0.1:4184/')
  await p.waitForSelector('body[data-loaded=true]',{timeout:20000})
  if(early)await p.keyboard.press('Shift')
  else await p.click('#voice')
  if(baseline)await p.click('#startVoice')
  assert.equal(await p.locator('#voiceDialog').isVisible(),false)
  assert.equal(await p.getAttribute('#voice','aria-pressed'),'true')
  assert.equal(await p.evaluate(()=>engines.length),1)
  return p
}

async function forecast(p){
  const last=await anchor(rows(p,1).last())
  await rows(p,1).last().click()
  const next=rows(p,2).first()
  const id=await anchor(next),text=await verse(next)
  const prefix=text.split(' ').slice(0,2)
  await sing(p,prefix[0],false)
  assert.equal(await number(p),1)
  await sing(p,prefix.join(' '),false)
  // Na versão A, o prefixo ambíguo mantém o verso atual até haver confirmação.
  await expectLine(p,last,1)
  assert.equal(await number(p),1)
  await sing(p,text)
  await expectLine(p,id,1)
  assert.equal(await number(p),2)
}

// Mantém a cobertura da primeira e última colunas e de todas as janelas.
async function center(p){
  assert.equal(await p.locator(column).count(),3)
  await sing(p,await verse(first(p)))
  await expectLine(p,await anchor(first(p)),0)
  const middle=rows(p,1)
  await middle.nth(-2).click()
  // O verso tocado não move a tela. O seguinte, já no fim, traz o próximo trecho.
  const penultimate=await anchor(middle.nth(-2)),last=await anchor(middle.last())
  await sing(p,await verse(middle.nth(-2)))
  await expectLine(p,penultimate,1)
  assert.equal(await number(p),1)
  await sing(p,await verse(middle.last()))
  await expectLine(p,last,0)
  assert.equal(await number(p),2)
  const entry=rows(p,1).first()
  const id=await anchor(entry)
  await sing(p,await verse(entry))
  await expectLine(p,id,1)
  assert.equal(await number(p),2,'A entrada do trecho não move de novo')
  const next=rows(p,2).first()
  const back=rows(p,0).last()
  const previous=await anchor(back)
  await back.click()
  await expectLine(p,previous,1)
  const pages=Number((await p.locator('output').textContent()).split('/')[1])
  assert.ok(pages>2)
  for(let i=1;i<=pages;i++){
    const target=await anchor(next)
    await next.click()
    await expectLine(p,target,i===pages?2:1)
    assert.equal(await number(p),Math.min(i+1,pages))
  }
  console.log('Navegação até o fim em três colunas ·',pages,'janelas')
}

// Cantando tudo em ordem, cada coluna do meio sai uma única vez.
async function anticipate(p){
  const pages=Number((await p.locator('output').textContent()).split('/')[1])
  for(const text of await rows(p,0).evaluateAll(a=>a.map(el=>lyric(el))))await sing(p,text)
  assert.equal(await number(p),1)
  for(let window=1;window<pages;window++){
    const middle=await rows(p,1).evaluateAll(a=>a.map(el=>[el.dataset.anchor,lyric(el)]))
    for(const [i,[id,text]] of middle.entries()){
      await sing(p,text)
      const early=i>=Math.floor(middle.length/2)
      await expectLine(p,id,early?0:1)
      assert.equal(await number(p),window+(early?1:0))
    }
  }
  // A última coluna da música continua na direita.
  for(const line of await rows(p,1).evaluateAll(a=>a.map(el=>[el.dataset.anchor,lyric(el)]))){
    await sing(p,line[1])
    await expectLine(p,line[0],1)
  }
  const end=await rows(p,2).evaluateAll(a=>a.map(el=>[el.dataset.anchor,lyric(el)]))
  for(const [id,text] of end){
    await sing(p,text)
    await expectLine(p,id,2)
    assert.equal(await number(p),pages)
  }
}

async function forward(p){
  const start=rows(p,0).first()
  await start.click()
  const far=rows(p,1).nth(2)
  const next=rows(p,1).nth(3)
  await sing(p,await verse(far))
  await expectLine(p,await anchor(start),0)
  await sing(p,await verse(next),false)
  await sing(p,await verse(next))
  await expectLine(p,await anchor(next),1)
  await sing(p,await verse(start))
  await expectLine(p,await anchor(next),1)
  await start.click()
  await expectLine(p,await anchor(start),0)
}

async function noisy(p){
  const start=first(p)
  await start.click()
  const far=rows(p,1).nth(0),next=rows(p,1).nth(3)
  await sing(p,await verse(far)+' barulho')
  await sing(p,'ruído de fundo')
  await expectLine(p,await anchor(start),0)
  await sing(p,await verse(next)+' barulho')
  await expectLine(p,await anchor(next),1)
}

async function continuous(p){
  const lines=rows(p,0)
  await lines.first().click()
  let text=await verse(lines.first())
  await sing(p,text,false)
  await sing(p,text+' barulho ao fundo',false)
  await expectLine(p,await anchor(lines.first()),0)
  // Uma única parcial atravessa vários versos, com uma linha omitida.
  for(const i of [1,3,4]){
    const line=lines.nth(i)
    text+=' '+await verse(line)
    await sing(p,text+' ah',false)
    await expectLine(p,await anchor(line),0)
  }
}

async function choir(p){
  // Um salto errado se desfaz quando dois versos seguidos só cabem na origem.
  await first(p).click()
  const far=[rows(p,1).nth(0),rows(p,1).nth(2)]
  for(const line of far)await sing(p,await verse(line))
  await expectLine(p,await anchor(far[1]),1)
  for(const i of [1,2])await sing(p,await verse(rows(p,0).nth(i)))
  await expectLine(p,await anchor(rows(p,0).nth(2)),0)
}

async function lateSinger(p){
  // Uma voz atrasada repete versos que já passaram. A cópia deles no fim
  // da música não pode puxar o destaque.
  await p.keyboard.press('/')
  await p.fill('#query','Coro repetido')
  await p.keyboard.press('Enter')
  assert.match(await p.title(),/^Coro repetido/)
  await p.waitForFunction(()=>!engines.at(-1).aborted)
  await rows(p,0).nth(3).click()
  const spot=await anchor(rows(p,0).nth(3))
  for(const i of [1,2,1,2])await sing(p,await verse(rows(p,0).nth(i)))
  await expectLine(p,spot,0)
  await sing(p,await verse(rows(p,0).nth(4)))
  await expectLine(p,await anchor(rows(p,0).nth(4)),0)
}

// Com violão ao fundo, a parcial aberta antes do clique pode nunca fechar.
async function openPartial(p){
  const lines=rows(p,0)
  let text=await verse(lines.nth(1))
  await sing(p,text,false)
  await lines.nth(2).click()
  const id=await anchor(lines.nth(2))
  await sing(p,text+' '+await verse(lines.nth(4)),false)
  await expectLine(p,id,0)
  text+=' '+await verse(lines.nth(4))
  await p.waitForTimeout(1600)
  for(const i of [3,4]){
    text+=' '+await verse(lines.nth(i))
    await sing(p,text,false)
    await expectLine(p,await anchor(lines.nth(i)),0)
  }
}

async function manual(p){
  await p.keyboard.press('ArrowRight')
  const start=await anchor(first(p))
  const prior=await verse(rows(p,1).last())
  await sing(p,prior,false)
  await p.keyboard.press('ArrowLeft')
  assert.equal(await number(p),2)
  await expectLine(p,start,0)
  await p.keyboard.press('ArrowLeft')
  assert.equal(await number(p),1)
  const reset=await anchor(first(p))
  await sing(p,prior)
  await expectLine(p,reset,0)
  const target=rows(p,0).nth(2)
  const id=await anchor(target)
  // A próxima linha também é plausível após o clique. Um bloqueio
  // genérico de saltos longos não protege esta correção.
  const pending=await verse(rows(p,0).nth(3))
  await sing(p,pending,false)
  await target.click()
  await expectLine(p,id,0)
  await sing(p,'agora '+pending)
  await expectLine(p,id,0)
  await sing(p,await verse(rows(p,0).nth(4)))
  await expectLine(p,await anchor(rows(p,0).nth(4)),0)
}

async function changeSong(p){
  const pending=await verse(rows(p,0).nth(1))
  await sing(p,pending,false)
  await p.keyboard.press('/')
  await p.fill('#query','Outra gravação')
  await p.keyboard.press('Enter')
  assert.match(await p.title(),/^Outra gravação/)
  assert.equal(await p.getAttribute('#voice','aria-pressed'),'true')
  await p.evaluate(s=>engines[0].send('agora '+s),pending)
  assert.equal(await highlighted(p).count(),0,'Final atrasada da música anterior')
  await p.waitForFunction(()=>!engines.at(-1).aborted)
  await sing(p,await verse(first(p)))
  await expectLine(p,await anchor(first(p)),0)
  await p.evaluate(()=>{window.beforeStop=engines.at(-1)})
  await p.keyboard.press('Shift')
  assert.equal(await p.getAttribute('#voice','aria-pressed'),'false')
  await p.keyboard.press('Shift')
  await p.evaluate(s=>beforeStop.send(s),pending)
  assert.equal(await highlighted(p).count(),0,'Evento vindo de uma escuta anterior')
  assert.equal(await p.getAttribute('#voice','aria-pressed'),'true')
}

async function resize(p){
  const line=rows(p,1).nth(2)
  const id=await anchor(line)
  await line.click()
  await p.click('#more')
  await expectLine(p,id)
  for(const [size,n] of [[portrait,1],[landscape,2],[desktop,3]]){
    await p.setViewportSize(size)
    await p.waitForFunction(([css,n])=>document.querySelectorAll(css).length===n,[column,n])
    await expectLine(p,id)
  }
}

async function resume(p){
  const line=rows(p,0).nth(3)
  const id=await anchor(line)
  await line.click()
  await p.evaluate(()=>{
    const engine=engines.at(-1)
    engine.onerror({error:'no-speech'})
    engine.onend()
  })
  await p.waitForFunction(()=>engines.length>=2)
  await p.evaluate(s=>engines[0].send(s),await verse(rows(p,1).last()))
  await expectLine(p,id,0)
  await sing(p,'cadê a cerveja')
  await expectLine(p,id,0)
  const next=rows(p,0).nth(4)
  await sing(p,await verse(next))
  await expectLine(p,await anchor(next),0)
}

// Mede do envio do evento até o primeiro requestAnimationFrame com o novo
// destaque. Não inclui captação, transcrição nem a pintura física da tela.
async function turn(p,n,motion,durationMs){
  // Compare durações no mesmo navegador, sem trocar a animação real.
  if(durationMs)await p.evaluate(duration=>{
    const animate=Element.prototype.animate
    Element.prototype.animate=function(frames,options){
      return animate.call(this,frames,this.matches('main .column')?{...options,duration}:options)
    }
  },durationMs)
  assert.equal(await p.locator(column).count(),n)
  const source=rows(p,n===1?0:1)
  const target=n===3?rows(p,2).first():source.last()
  await source.nth(-3).click()
  // Cante até a primeira virada, aceitando a antecipação antes do fim.
  const path=n===3?[source.nth(-2),source.last(),target]:[source.nth(-2),target]
  const ids=await Promise.all(path.map(anchor))
  const next=await p.locator('#preview .line').getAttribute('data-anchor')
  const stats=await p.evaluate(async({ids,n})=>{
    const out=document.querySelector('output')
    const main=document.querySelector('main')
    let start,active,line,y,heard,duration
    for(const id of ids){
      line=main.querySelector('[data-anchor="'+id+'"]')
      y=line.getBoundingClientRect().top
      heard=lyric(line)
      start=performance.now()
      sing(heard)
      if(parseInt(out.textContent)>1)break
      await new Promise(resolve=>setTimeout(resolve,650))
    }
    const updating=performance.now()-start
    const samples=[]
    let frame
    do{
      await new Promise(requestAnimationFrame)
      frame=performance.now()
      active=document.querySelector(n===1?'footer.carry .singing':'main .column:not(.outgoing) .singing')
      const rect=active?.getBoundingClientRect()
      const motions=Array.from(main.children,col=>{
        const animations=col.getAnimations()
        duration??=animations[0]?.effect.getTiming().duration
        return animations.length
      })
      samples.push({id:active?.dataset.anchor,ms:frame-start,dy:rect?Math.abs(rect.top-y):null,
        visible:!!rect&&rect.height>0&&rect.top>=0&&rect.bottom<=innerHeight&&rect.left>=0&&rect.right<=innerWidth,
        motions:Math.max(...motions),same:active===line})
      if(samples.length===1)for(let i=0;i<8;i++)sing(heard,false)
    }while(([...main.children].some(col=>col.getAnimations().length)||samples.length<3)&&frame-start<1500)
    sing(heard)
    return {samples,updating,id:line.dataset.anchor,duration}
  },{ids,n})
  const frames=stats.samples
  const duration=Math.round(frames.at(-1).ms)
  console.log(n,n===1?'coluna ·':'colunas ·',stats.duration?stats.duration+' ms':motion,'· DOM',stats.updating.toFixed(1),'ms · 1º quadro',
    frames[0].ms.toFixed(1),'ms · janela observada',duration,'ms ·',frames.length,'quadros')
  assert.equal(await number(p),2,'Deve haver exatamente uma virada')
  if(durationMs)assert.equal(stats.duration,durationMs)
  assert(frames.every(f=>f.visible),'Verso visível em todos os quadros')
  assert.deepEqual([...new Set(frames.map(f=>f.id))],[stats.id],'Destaque constante durante a transição')
  if(n===1){
    await expectLine(p,stats.id)
    assert.equal(await anchor(first(p)),next,'Prévia reaparece na próxima página')
    await sing(p,await verse(first(p)))
    await expectLine(p,next,0)
    assert.equal(await p.locator('footer.carry').count(),0)
  }else{
    assert(frames.every(f=>f.same&&f.dy<=1),'Preservar verso e altura durante a virada')
    await expectLine(p,stats.id,0)
  }
  assert(frames.every(f=>f.motions<=1),'Sem animações concorrentes na mesma coluna')
  if(motion==='reduce'||n===1)assert(frames.every(f=>!f.motions),'Dispensar animações')
  else assert(frames.some(f=>f.motions),'Animação ausente')
  assert.equal(await p.locator('.outgoing').count(),0)
}

// O próximo verso acende no fim do atual, sem mudar a posição reconhecida.
async function prediction(p){
  const guessed=()=>p.locator(column+' .guess').evaluateAll(a=>a.map(el=>el.dataset.anchor))
  const lines=rows(p,0)
  const id=n=>anchor(lines.nth(n)),text=n=>verse(lines.nth(n))
  await lines.nth(0).click()
  await sing(p,(await text(0)).split(' ').slice(0,3).join(' '),false)
  assert.deepEqual(await guessed(),[],'No meio do verso não há marca')
  // O fim do verso não acende o próximo: quem canta ainda pode segurar a nota.
  await sing(p,await text(0))
  await expectLine(p,await id(0),0)
  assert.deepEqual(await guessed(),[])
  await p.waitForTimeout(700)
  await sing(p,'cadê a cerveja gelada')
  assert.deepEqual(await guessed(),[],'Conversa também não acende')
  // Com os versos entrando em intervalos iguais, a marca vem na hora do próximo.
  const step=1600
  for(const n of [1,2]){
    await sing(p,await text(n))
    await expectLine(p,await id(n),0)
    if(n===1)await p.waitForTimeout(step)
  }
  await p.waitForTimeout(step)
  await sing(p,await text(3))
  assert.deepEqual(await guessed(),[],'Nada antes da hora')
  await p.waitForFunction(()=>document.querySelector('main .column:not(.outgoing) .guess'),null,{timeout:step})
  assert.deepEqual(await guessed(),[await id(4)])
  await expectLine(p,await id(3),0)
  const colors=await p.evaluate(()=>['.singing','.guess'].map(s=>getComputedStyle(document.querySelector('main '+s)).backgroundColor))
  assert.equal(colors[1],'rgba(0, 0, 0, 0)','A marca do próximo não tem fundo')
  // Um toque tem prioridade e limpa a marca.
  await lines.nth(1).click()
  await expectLine(p,await id(1),0)
  assert.deepEqual(await guessed(),[])
  // O último verso da tela palpita o próximo sem virar a página.
  const last=rows(p,2).last()
  if(await number(p)===1){
    await last.click()
    const before=await number(p)
    await sing(p,await verse(last))
    assert.ok(await number(p)-before<=1)
  }
  await p.keyboard.press('Shift')
  assert.equal(await p.locator('.guess').count(),0,'Parar a voz limpa o palpite')
}

// O idioma da escuta sai da letra, vale por música e pode ser trocado.
async function idiom(p){
  const lang=()=>p.evaluate(()=>engines.at(-1).lang)
  assert.equal(await lang(),'pt-BR')
  // O preparo do teste roda de novo ao recarregar. Este vem depois dele.
  await p.addInitScript(()=>{
    const list=JSON.parse(localStorage.getItem('cifras:library'))
    const raw='[Verse]\n'+['I painted the little boat for you','We walked along the river in the rain',
      'You gave me the lantern and the map','And my dog was sleeping by the door'].map(v=>'[G]'+v).join('\n')+
      '\n\nSegunda parte - repete dedilhado\n[G]We can follow the road to the hill'
    localStorage.setItem('cifras:library',JSON.stringify([...list,{id:'boat',name:'Little boat',raw}]))
    for(const store of [localStorage,sessionStorage])store.setItem('cifras:session',JSON.stringify({id:'boat',position:'0-0'}))
  })
  // A letra em inglês muda a escuta sem ninguém escolher nada.
  await p.reload()
  await p.waitForSelector('body[data-loaded=true]')
  await p.keyboard.press('Shift')
  assert.equal(await lang(),'en-US')
  const configure=async value=>{
    await p.evaluate(()=>document.querySelector('#voiceSettings').click())
    const before=await p.inputValue('#voiceLang')
    if(value)await p.selectOption('#voiceLang',value)
    await p.click(value?'#startVoice':'#cancelVoice')
    return before
  }
  assert.equal(await configure('pt-BR'),'en-US')
  assert.equal(await lang(),'pt-BR')
  assert.equal(await configure(),'pt-BR','a escolha fica guardada')
}

;(async()=>{
  const browser=await chromium.launch({channel:'chrome'})
  const failures=[]
  try{
    for(const [name,fn,size=desktop,motion='reduce'] of [
      ['confirmar a entrada na versão A',forecast],['palpite do próximo verso',prediction],['avanço e retomada por clique',forward],['ruído e versos omitidos',noisy],['centralizar',center],['antecipar em três colunas',anticipate],['correção manual',manual],['troca de música',changeSong],['idioma da escuta',idiom],['fonte e orientação',resize],
      ['parcial contínua com ruído',continuous],['clique durante parcial aberta',openPartial],['volta após salto errado',choir],['voz atrasada no coro',lateSinger],['retomada',resume],['rodapé',p=>turn(p,1,'reduce'),portrait],
      ['duas colunas',p=>turn(p,2,'no-preference'),landscape,'no-preference'],
      ['três colunas',p=>turn(p,3,'no-preference'),desktop,'no-preference'],
      ['animação de 160 ms',p=>turn(p,3,'no-preference',160),desktop,'no-preference'],
      ['animação de 240 ms',p=>turn(p,3,'no-preference',240),desktop,'no-preference'],
      ['movimento reduzido',p=>turn(p,3,'reduce')]
    ]){
      const errors=[]
      let p
      try{
        p=await open(browser,size,motion,errors,fn===forecast)
        await fn(p)
        assert.deepEqual(errors,[])
        console.log('OK',name)
      }catch(error){failures.push(name);console.error(name,error)}
      finally{await p?.close()}
    }
  }finally{await browser.close()}
  assert.deepEqual(failures,[])
})()
