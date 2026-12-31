// Confere o modo Distância com fala simulada. Os arquivos vêm deste checkout.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {join}=require('node:path')

function setup(){
  window.engines=[]
  window.SpeechRecognition=class{
    start(){window.engines.push(this);this.finals=[];this.onstart()}
    send(transcript){
      this.finals.push(Object.assign([{transcript,confidence:1}],{isFinal:true}))
      this.onresult({resultIndex:this.finals.length-1,results:[...this.finals]})
    }
    abort(){queueMicrotask(()=>this.onend?.())}
  }
  window.lyric=el=>{
    const copy=el.cloneNode(true)
    copy.querySelectorAll('[data-chord],b').forEach(chord=>chord.remove())
    return copy.textContent.trim()
  }
  const nouns='praia canoa estrela casa areia garoa cidade estrada'.split(' ')
  const verbs='encontrei desenhei guardei procurei visitei pintei'.split(' ')
  const raw=nouns.map((n,i)=>'['+(i%2?'Refrão':'Verso')+']\n'+verbs.map(v=>'[G]Eu '+v+' a [D/F#]'+n+' de ma[Em]nhã').join('\n')).join('\n\n')
  if(!localStorage.getItem('cifras:library'))
    localStorage.setItem('cifras:library',JSON.stringify([{id:'longe',name:'De longe',raw},{id:'curta',name:'Curta',raw:'[Verso]\n[G]Sol na areia\n[D]Vento no mar'}]))
  if(!localStorage.getItem('cifras:session'))localStorage.setItem('cifras:session',JSON.stringify({id:'longe',position:'0-0'}))
}
const url='http://127.0.0.1:4184/'

;(async()=>{
  const b=await chromium.launch({channel:'chrome'})
  try{
    for(const [width,height] of [[1470,956],[1440,900],[1280,720]]){
      const p=await b.newPage({viewport:{width,height},serviceWorkers:'block',reducedMotion:width===1470?'no-preference':'reduce'})
      await p.addInitScript(()=>sessionStorage.setItem('cifras:tela','musica'))
      p.setDefaultTimeout(8000)
      const errors=[]
      p.on('pageerror',e=>errors.push(e.message))
      await p.route(url+'**',route=>{
        const file=new URL(route.request().url()).pathname.slice(1) || 'index.html'
        return /^(?:[\w-]+\/)?[\w.-]+\.(?:html|css|js|svg|png|webmanifest)$/.test(file)?route.fulfill({path:join(__dirname,'..',file)}):route.fulfill({status:404,body:''})
      })
      await p.addInitScript(setup)
      await p.goto(url)
      await p.waitForSelector('body[data-loaded=true]')
      const settled=()=>p.waitForFunction(()=>![...document.querySelectorAll('main .column')].some(c=>c.getAnimations().length))
      const state=()=>p.evaluate(()=>{
        const m=document.querySelector('main').getBoundingClientRect(),el=document.querySelector('main .singing')
        const rect=el?.getBoundingClientRect(),lines=[...document.querySelectorAll('main .line')]
        const col=document.querySelector('main .column').getBoundingClientRect()
        return {text:el && lyric(el),at:rect && (rect.top-m.top)/m.height,count:document.querySelectorAll('.singing').length,
          seen:lines.filter(l=>{const r=l.getBoundingClientRect();return r.top>=m.top-1 && r.bottom<=m.bottom+1}).length,
          size:parseFloat(getComputedStyle(document.querySelector('main')).fontSize),
          top:col.top-m.top,bottom:col.bottom-m.bottom,wide:lines.some(l=>l.scrollWidth>l.clientWidth+2)}
      })
      const verses=()=>p.evaluate(()=>[...document.querySelectorAll('main .line')].map(lyric))
      const sing=async text=>{await p.evaluate(t=>engines.at(-1).send(t),text);await settled()}

      await p.keyboard.press('d')
      await p.waitForSelector('body.distance.stage')
      let s=await state()
      console.log(width+'x'+height,'· letra',s.size,'px ·',s.seen,'versos na tela')
      assert.equal(await p.locator('main .column').count(),1)
      assert.ok(s.seen>=(height>=900?7:6) && s.seen<=9,'versos na tela '+s.seen)
      assert.ok(!s.wide)
      const inset=await p.evaluate(()=>parseFloat(getComputedStyle(document.querySelector('main .column')).paddingLeft))
      assert.ok(inset>width*.05 && inset<width*.2,'letra afastada da borda '+inset)

      // O microfone já liga junto com o modo Distância.
      await p.waitForSelector('#stageVoice[aria-pressed=true]')
      // O trackpad rola a letra e o próximo verso cantado traz a tela de volta.
      const shift=()=>p.evaluate(()=>new DOMMatrix(getComputedStyle(document.querySelector('main .column')).transform).m42)
      const resting=await shift()
      await p.mouse.move(width/2,height/2);await p.mouse.wheel(0,300);await p.waitForTimeout(100)
      assert.ok(await shift()<resting-200,'trackpad rola a letra')
      await p.mouse.wheel(0,-300);await p.waitForTimeout(100)
      // Seta para baixo e para cima pulam blocos inteiros.
      const block=()=>p.evaluate(()=>document.querySelector('main [data-anchor="'+JSON.parse(sessionStorage.getItem('cifras:session')).position+'"]')?.dataset.section)
      await p.keyboard.press('ArrowDown');await settled()
      assert.equal(await block(),'1')
      await p.keyboard.press('ArrowDown');await settled()
      assert.equal(await block(),'2')
      for(let i=0;i<4;i++){await p.keyboard.press('ArrowUp');await settled()}
      assert.equal(await block(),'0')
      const list=await verses()
      let quarter=0
      for(const [i,text] of list.entries()){
        await sing(text)
        s=await state()
        assert.equal(s.text,text,'acompanha o verso '+i)
        assert.equal(s.count,1)
        assert.ok(s.at>=-.01 && s.at<.97,'verso visível '+s.at)
        // A letra só sobe quando a voz chega ao verso.
        if(Math.abs(s.at-.25)<.01)quarter++
        if(i===12 && process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/longe-'+width+'.png'})
      }
      assert.ok(quarter>=list.length-9,'mesma altura no meio da música: '+quarter+' de '+list.length)
      assert.ok(Math.abs(s.bottom)<2,'o fim da música encosta embaixo')

      // Pular versos é um movimento só. Barulho não mexe na tela.
      await p.locator('main .line').nth(10).evaluate(el=>el.click())
      await settled()
      assert.equal((await state()).text,list[10])
      await p.evaluate(()=>{window.moves=0;let last=-99;document.querySelector('main .column').addEventListener('transitionrun',e=>{
        if(e.propertyName!=='transform')return
        if(e.timeStamp-last>50)moves++
        last=e.timeStamp
      })})
      await sing(list[13])
      assert.equal((await state()).text,list[13])
      await p.evaluate(()=>new Promise(done=>setTimeout(done,100)))
      assert.equal(await p.evaluate(()=>moves),width===1470?1:0)
      const before=await state()
      await sing('cadê a cerveja gelada')
      assert.deepEqual(await state(),before)

      // Um trecho distante precisa de continuação, como nas colunas.
      await sing(list[30])
      assert.equal((await state()).text,list[13])
      await p.keyboard.press('ArrowRight');await settled()
      assert.equal((await state()).text,list[14])
      await p.keyboard.press('ArrowLeft');await p.keyboard.press('ArrowLeft');await settled()
      assert.equal((await state()).text,list[12])

      // Trocar o tamanho e recolher o modo preservam o verso.
      await p.click('#reveal')
      await p.click('#more')
      assert.equal((await state()).text,list[12])
      assert.equal((await state()).size,s.size+4)
      // Sair da Distância desfaz o que ela ligou: Palco, tela cheia e escuta.
      await p.click('#distance')
      await p.waitForFunction(()=>!document.body.matches('.distance,.stage') && !document.fullscreenElement)
      assert.equal(await p.getAttribute('#stageVoice','aria-pressed'),'false','a escuta desliga junto')
      await p.click('#distance')
      await p.waitForSelector('body.distance.stage')
      await p.waitForSelector('#stageVoice[aria-pressed=true]')
      await sing(list[12])
      assert.equal((await state()).text,list[12])
      // Com o Palco já aberto antes, sair da Distância mantém o Palco.
      await p.click('#distance')
      await p.waitForFunction(()=>!document.body.matches('.distance,.stage'))
      await p.keyboard.press('f')
      await p.waitForSelector('body.stage')
      await p.click('#distance')
      await p.waitForSelector('body.distance.stage')
      await p.click('#distance')
      await p.waitForFunction(()=>document.body.matches('.stage:not(.distance)'))
      await p.click('#distance')
      await p.waitForSelector('body.distance.stage')
      await p.waitForSelector('#stageVoice[aria-pressed=true]')
      await sing(list[12])
      assert.equal((await state()).text,list[12])

      // Sem voz, as setas percorrem a música inteira sem pular versos.
      await p.keyboard.press('Shift')
      for(let i=0;i<20;i++)await p.keyboard.press('ArrowLeft')
      await settled()
      assert.ok(Math.abs((await state()).top)<1,'volta ao começo')
      // Sem voz, o toque põe o marcador, as setas o levam e outro toque o tira.
      const marked=()=>p.evaluate(()=>[...document.querySelectorAll('.marked')].map(lyric))
      const tap=n=>p.locator('main .line').nth(n).evaluate(el=>(el.querySelector('.change span') || el).click())
      await tap(9);await settled()
      assert.deepEqual(await marked(),[list[9]])
      await p.keyboard.press('ArrowRight');await settled()
      assert.deepEqual(await marked(),[list[10]])
      const font=()=>state().then(s=>s.size)
      const was=await font()
      await p.keyboard.press('-');await p.keyboard.press('-')
      assert.equal(await font(),was-8)
      await p.keyboard.press('=')
      assert.equal(await font(),was-4)
      await p.keyboard.press('+')
      assert.deepEqual(await marked(),[list[10]],'o zoom preserva o marcador')
      await p.keyboard.press('Shift')
      assert.deepEqual(await marked(),[list[10]],'a voz começa do marcador')
      await sing(list[11])
      assert.equal((await state()).text,list[11])
      assert.deepEqual(await marked(),[])
      await p.keyboard.press('Shift')
      await tap(9);await settled();await tap(9)
      assert.deepEqual(await marked(),[])
      for(let i=0;i<20;i++)await p.keyboard.press('ArrowLeft')
      await settled()
      const seen=new Set()
      for(let i=0;i<25;i++){
        for(const n of await p.evaluate(()=>{
          const m=document.querySelector('main').getBoundingClientRect()
          return [...document.querySelectorAll('main .line')].map((l,n)=>[l.getBoundingClientRect(),n]).filter(([r])=>r.top>=m.top-1 && r.bottom<=m.bottom+1).map(([,n])=>n)
        }))seen.add(n)
        await p.keyboard.press('ArrowRight');await settled()
      }
      assert.equal(seen.size,list.length,'as setas mostram todos os versos')
      await p.evaluate(()=>document.exitFullscreen?.().catch(()=>{}))
      if(await p.evaluate(()=>document.body.matches('.stage')))await p.keyboard.press('Escape')
      await p.waitForFunction(()=>!document.body.matches('.distance,.stage'))

      // Música que cabe inteira fica parada.
      await p.keyboard.press('/')
      await p.fill('#query','Curta');await p.keyboard.press('Enter')
      await p.keyboard.press('d')
      await p.waitForSelector('body.distance')
      await p.waitForSelector('#stageVoice[aria-pressed=true]')
      await p.waitForTimeout(500)
      await sing('vento no mar')
      s=await state()
      assert.equal(s.text,'Vento no mar')
      assert.ok(Math.abs(s.top)<1)
      assert.deepEqual(errors,[])
      await p.close()
    }
    console.log('Distância conferida.')
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
