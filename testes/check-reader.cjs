const {chromium}=require('playwright')
const assert=require('node:assert/strict')

;(async()=>{
  const b=await chromium.launch({channel:'chrome'})
  try{
    const p=await b.newPage()
    await p.addInitScript(()=>sessionStorage.setItem('cifras:tela','musica'))
    p.setDefaultTimeout(40000)
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    await p.goto('http://127.0.0.1:4184/')
    await p.waitForSelector('body[data-loaded=true]')
    await p.evaluate(async()=>{
      const {loadItem,loadExtras}=await import('./app/catalog.js')
      const {songs}=await import('./app/songs.js'),{repertorio}=await import('./app/repertorio.js')
      window.all=[]
      for(const item of [...songs,...repertorio]){
        const s=await loadItem(item)
        if(!s)continue
        await loadExtras(s)
        all.push(...s.variants)
      }
      window.paginate=(await import('./app/layout.js')).paginate
      window.chordList=(await import('./app/harmony.js')).chordList
    })
    for(const [width,height,size] of [[1440,708,20],[390,844,16],[844,390,16],[768,1024,20],[320,568,16],[1440,708,32]]){
      await p.setViewportSize({width,height})
      await p.waitForTimeout(100)
      const result=await p.evaluate(size=>{
        const main=document.querySelector('main')
        document.body.style.setProperty('--size',size+'px')
        let issues=[],total=0,single=0,ms=[],missing=[],overlap=[],headers=[],gaps=[]
        for(const song of all){
          const id=song.slug+' '+song.variant
          let t=performance.now()
          const pages=paginate(song)
          ms.push(performance.now()-t)
          total+=pages.length
          if(pages.length===1)single++
          const chords=[]
          for(const page of pages){
            main.replaceChildren(...page.columns)
            for(const c of page.columns){
              if(c.scrollHeight>c.clientHeight+2 || c.scrollWidth>c.clientWidth+3)issues.push([id,c.scrollHeight-c.clientHeight,c.scrollWidth-c.clientWidth])
              if(c===page.columns[0] && page.columns.length>1 && (c.lastChild.offsetTop+c.lastChild.offsetHeight)<c.clientHeight*.45)gaps.push(id)
              if(c.lastChild.lastChild.matches('h3'))headers.push(id)
              let prev
              for(const el of c.querySelectorAll('[data-chord],.times')){
                // Uma volta resumida vale todas as suas repetições.
                if(el.matches('.times')){
                  const lap=chords.slice(-el.dataset.size)
                  for(let i=1;i<el.dataset.times;i++)chords.push(...lap)
                  continue
                }
                const rect=el.getBoundingClientRect()
                if(prev && rect.left<prev.right-.5 && Math.abs(prev.top-rect.top)<3)overlap.push(id)
                prev=rect
                chords.push(el.dataset.chord)
              }
            }
          }
          const wanted=chordList({sections:song.sections.map(s=>({...s,times:1}))})
          if(wanted.join(' ')!==chords.join(' '))missing.push([id,wanted.length,chords.length])
        }
        return {songs:all.length,total,single,avg:Math.round(ms.reduce((a,b)=>a+b)/ms.length),issues:issues.slice(0,5),count:issues.length,missing:missing.slice(0,5),overlap:overlap.slice(0,3),headers:headers.slice(0,3),gaps:gaps.slice(0,3)}
      },size)
      console.log(width,height,size,result)
      assert.ok(result.songs>0)
      for(const field of ['issues','missing','overlap','headers','gaps'])assert.deepEqual(result[field],[])
    }
    assert.deepEqual(errors,[])
  }finally{await b.close()}
})()
