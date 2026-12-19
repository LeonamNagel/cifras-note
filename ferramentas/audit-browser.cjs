// O instrumento roda no escopo do módulo app.js somente no Chrome descartável.
const {chromium}=require('playwright')
const fs=require('node:fs')
const {join}=require('node:path')
const screens=[
  ['pequeno',320,568,16],['iphone',390,844,16],['horizontal',844,390,16],
  ['tablet',768,1024,20],['mac',1440,708,20],['monitor',1920,1080,24],
  ['palco',1440,900,24],['ampliada',1440,708,32],['celular-grande',390,844,22],
  ['transposta',1440,708,20,2],['maxima',320,568,44],['recomendada',1440,708,20],['sem-capo',390,844,18]
]

function instrument(){
  const variants=songs.flatMap(s=>s.variants.map(v=>[s,v]))
  window.inventory=variants.map(([,v])=>({slug:v.slug,variant:v.variant,file:v.file,name:v.name,artist:v.artist}))
  window.fingerprints=Promise.all(variants.map(async ([,v])=>{
    if(!v.file)return null
    const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v.raw))
    return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
  }))
  const spaced=s=>s.replace(/\u200b/g,'').trim().replace(/\s+/g,' ')
  const norm=s=>s.replace(/[\s\u200b]/g,'')
  const rect=e=>e.getBoundingClientRect()
  const intersects=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1 &&
    Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>2
  window.check=({index,size,shift=0,until,capo})=>{
    const [item,v]=variants[index]
    base=item
    write('version:'+v.slug,v.variant)
    write(toneKey(v),{shift,capo:capo ?? v.capo ?? 0})
    song=v
    write('font:'+v.slug,size-defaultSize())
    select()
    const anchors=new Set(),corrections=new Set()
    const issues=[],seen=new Set(),actual=[],sequence=[],expected=[],range=document.createRange()
    function issue(code,section){
      if(!issues.some(x=>x.code===code && x.page===page+1))issues.push({code,page:page+1,section})
    }
    if(song.capo!==(capo ?? v.capo ?? 0) || song.variant!==v.variant || song.slug!==v.slug || song.shift!==shift ||
      !$('#title').textContent.startsWith(v.name) || !$('#key').textContent.startsWith('Tom '+(song.key||'—')))issue('selecao')
    if(parseFloat(getComputedStyle(main).fontSize)!==size)issue('fonte')
    for(const s of song.sections){
      const text=[s.chords,...s.lines].filter(Boolean).join(' ')
      expected.push(spaced(text))
    }
    const wanted=chordList({sections:song.sections.map(s=>({...s,times:1}))})
    const loop=$('#loop .chords')
    if((loop?.textContent.replace(/→/g,'').trim().replace(/\s+/g,' ')||'')!==(song.loop||''))issue('base')
    if(loop && (loop.scrollWidth>loop.clientWidth+1 || rect(loop).right>innerWidth))issue('base-cortada')
    for(let n=0;n<pages.length;n++){
      if(n)$('#next').click()
      if(until===n+1)return
      if(page!==n || parseInt($('output').textContent)!==n+1)issue('navegacao')
      if(!main.querySelector('[data-anchor]'))issue('vazia')
      const bounds=rect(main)
      for(const col of main.children){
        const box=rect(col)
        if(!col.childElementCount){issue('vazia');continue}
        if(col.lastElementChild.lastElementChild.matches('h3'))issue('titulo-isolado')
        const bottom=rect(col.lastElementChild).bottom
        if(bottom>bounds.bottom+1 || box.left<0 || box.right>innerWidth+1 || bottom>innerHeight+1)issue('corte-vertical')
        if((bottom-box.top)<bounds.height*.4 && (n+1<pages.length || col.nextElementSibling))issue('sobra')
        for(const row of col.querySelectorAll('[data-anchor]')){
          const sec=+row.dataset.section
          seen.add(sec)
          if(anchors.has(row.dataset.anchor))issue('ancora-repetida',sec)
          anchors.add(row.dataset.anchor)
          if(!row.checkVisibility({opacityProperty:true,visibilityProperty:true}) || !rect(row).height)issue('oculto',sec)
          if(row.matches('h3,.cue')){
            const s=song.sections[sec]
            if(!row.textContent.includes(s.title) || (row.querySelector('b')?.textContent||'')!==(s.times?s.times+'×':''))issue('secao',sec)
          }
          if(row.matches('.note,.exception') && row.textContent!==song.sections[sec][row.className])issue('nota',sec)
          if(row.scrollWidth>row.clientWidth+2)issue('largura',sec)
          if(!row.matches('.line,.chords'))continue
          const copy=row.cloneNode(true)
          copy.querySelectorAll('b[data-chord]').forEach(e=>e.replaceWith('['+e.textContent+']'))
          copy.querySelectorAll('i').forEach(e=>e.remove())
          // Uma volta resumida vale todas as suas repetições.
          for(const e of copy.querySelectorAll('.times')){
            // A volta pode ter começado na página anterior.
            const before=[...copy.querySelectorAll('[data-chord]')].filter(c=>c.compareDocumentPosition(e)&4).map(c=>c.textContent)
            const lap=[...(actual[sec]||'').replace(/→/g,' ').split(/\s+/),...before].slice(-e.dataset.size)
            e.replaceWith((' '+lap.join(' ')).repeat(e.dataset.times-1))
          }
          actual[sec]=spaced((actual[sec]||'')+' '+copy.textContent)
          const chords=[]
          for(const e of row.querySelectorAll('[data-chord],.times')){
            if(e.matches('.times')){
              const lap=sequence.slice(-e.dataset.size)
              for(let i=1;i<e.dataset.times;i++)sequence.push(...lap)
              continue
            }
            sequence.push(e.dataset.chord)
            range.selectNodeContents(e)
            const r=range.getBoundingClientRect()
            if(r.width<=0 || r.height<=0 || !e.checkVisibility({opacityProperty:true,visibilityProperty:true}))issue('acorde-oculto',sec)
            if(r.right>box.right+1 || r.left<box.left-1)issue('acorde-fora',sec)
            if(chords.some(c=>intersects(c,r)))issue('acordes-sobrepostos',sec)
            if(e.matches('b') && Math.abs(rect(e.nextElementSibling).left-r.left)>2)issue('desalinhado',sec)
            chords.push(r)
          }
          for(const w of row.querySelectorAll('.word')){
            const walker=document.createTreeWalker(w,NodeFilter.SHOW_TEXT)
            while(walker.nextNode()){
              const t=walker.currentNode
              if(t.parentElement.matches('b') || !norm(t.data))continue
              range.selectNodeContents(t)
              const boxes=range.getClientRects()
              if(!boxes.length || !t.parentElement.checkVisibility({opacityProperty:true,visibilityProperty:true}))issue('letra-oculta',sec)
              // Só conta como quebra quando os retângulos estão em linhas diferentes.
              if(boxes.length>1 && [...boxes].some(r=>Math.abs(r.top-boxes[0].top)>1) &&
                  rect(w).width<box.width-1)issue('palavra-quebrada',sec)
              for(const r of boxes){
                if(r.left<box.left-1 || r.right>box.right+1)issue('letra-fora',sec)
                if(chords.some(c=>intersects(c,r)))issue('acorde-sobre-letra',sec)
              }
            }
          }
        }
      }
      if(n+1<pages.length){
        const entry=$('#preview .entry'),next=pages[n+1].columns[0]
        if(entry?.classList.contains('wrap'))corrections.add('refluxo-previa')
        const top=Array.from(next.querySelectorAll('[data-anchor]:not(h3)'),e=>e.textContent).join('')
        if(!entry || !entry.textContent.trim() || !norm(top).startsWith(norm(entry.textContent)))issue('previa-divergente')
        if(entry && [entry,...entry.children,...entry.querySelectorAll('[data-chord],.word')].some(e=>
          e.clientWidth && e.scrollWidth>e.clientWidth+1 || rect(e).right>rect(entry).right+1 ||
          rect(e).bottom>innerHeight+1 || rect(e).top<rect(footer).top-1))issue('previa-cortada')
      }
    }
    if(sequence.join(' ')!==wanted.join(' '))issue('acordes-ordem')
    if([...seen].join()!==song.sections.map((_,i)=>i).join())issue('secoes-ordem')
    expected.forEach((s,i)=>{if(s!==(actual[i]||''))issue('conteudo',i)})
    if(pages.length>1){
      $('#back').click()
      if(page!==pages.length-2)issue('voltar')
    }
    return {pages:pages.length,issues,corrections:[...corrections]}
  }
}

async function visual(root,out,{configs=screens,targets,examples=[],recommended={}}={}){
  const browser=await chromium.launch({channel:'chrome'})
  const errors=[],captures=[],results=[],origin='http://127.0.0.1:4184/'
  try{
    const p=await browser.newPage({serviceWorkers:'block',reducedMotion:'reduce'})
    p.on('pageerror',e=>errors.push(e.message))
    p.on('console',e=>{if(e.type()==='error')errors.push(e.text())})
    await p.route('**/*',route=>{
      const url=route.request().url(),file=url.slice(origin.length)||'index.html'
      if(!url.startsWith(origin)||!/^((?:[\w-]+\/)?[\w.-]+\.(js|css|svg|png|webmanifest|html)|cifras\/[\w.-]+\.txt)$/.test(file))
        return route.fulfill({status:204})
      const path=join(root,file)
      if(file==='app/app.js')return route.fulfill({contentType:'text/javascript',body:fs.readFileSync(path,'utf8')+
        '\n;('+instrument.toString()+')()'})
      if(!fs.existsSync(path))return route.fulfill({status:404})
      return route.fulfill({path})
    })
    await p.goto(origin)
    await p.waitForFunction(()=>window.inventory)
    const inventory=await p.evaluate(async()=>{
      const sha=await window.fingerprints
      return window.inventory.map((v,i)=>({...v,sha256:sha[i]}))
    })
    for(const [screen,width,height,size,shift] of configs){
      const before=await p.title()
      await p.setViewportSize({width,height})
      await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
      if((screen==='palco')!==await p.evaluate(()=>!!document.fullscreenElement)){
        await p.evaluate(()=>document.querySelector('#full').click())
        await p.waitForFunction(active=>!!document.fullscreenElement===active,screen==='palco',{timeout:3000})
      }
      if(await p.title()!==before)errors.push('Música alterada no redimensionamento: '+screen)
      const selected=inventory.map((v,index)=>({...v,index,
        capo:screen==='sem-capo'?0:screen==='recomendada'?recommended[v.file]:undefined})).filter(v=>!targets || targets.has(v.slug+':'+v.variant))
      const batch=await p.evaluate(args=>args.map(arg=>{
        try{return check(arg)}catch(e){return {pages:0,issues:[{code:'execucao',detail:e.message,page:1}]}}
      }),selected.map(({index,capo})=>({index,size,shift,capo})))
      for(const [i,r] of batch.entries()){
        const {slug,variant,index,capo}=selected[i]
        results.push({screen,slug,variant,capo,shift,...r})
        const samples=[...examples.filter(x=>x.slug===slug && x.variant===variant && x.screen===screen),
          ...r.issues]
        for(const {code,page} of samples){
          if(captures.some(c=>c.code===code && c.screen===screen && c.slug===slug && c.variant===variant))continue
          const file=screen+'-'+index+'-'+code+'.png'
          try{
            await p.evaluate(arg=>check(arg),{index,size,shift,capo,until:page})
            await p.screenshot({path:join(out,file)})
            captures.push({screen,slug,variant,code,page,file})
          }catch(e){errors.push(e.message)}
        }
      }
      const counts={}
      for(const r of batch)for(const i of r.issues)counts[i.code]=(counts[i.code]||0)+1
      console.log(screen,batch.reduce((n,r)=>n+r.pages,0),JSON.stringify(counts))
      fs.writeFileSync(join(out,'telas.json'),JSON.stringify({inventory,results,errors,captures}))
    }
    return {inventory,results,errors,captures}
  }finally{await browser.close()}
}
module.exports={visual,screens}
