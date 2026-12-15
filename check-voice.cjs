const {chromium}=require('playwright')
const assert=require('node:assert/strict')

// O navegador recebe resultados de fala sintéticos, sem acesso ao microfone.
;(async()=>{
  const browser=await chromium.launch({channel:'chrome'})
  try{
    const p=await browser.newPage({viewport:{width:1440,height:708},reducedMotion:'reduce'})
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    await p.addInitScript(()=>{
      window.SpeechRecognition=class {
        start(){
          const results=[]
          window.sing=text=>{
            results.push(Object.assign([{transcript:text,confidence:1}],{isFinal:true}))
            this.onresult({results})
          }
          this.onstart()
        }
        abort(){}
      }
      const nouns='praia canoa estrela casa areia garoa cidade estrada janela varanda montanha madeira'.split(' ')
      const verbs='encontrei desenhei guardei procurei visitei pintei abracei imaginei'.split(' ')
      const raw=nouns.map(n=>'[Verso]\n'+verbs.map(v=>'[G]Eu '+v+' a '+n).join('\n')).join('\n\n')
      const id='ensaio'
      localStorage.setItem('cifras:library',JSON.stringify([{id,name:'Ensaio',raw}]))
      localStorage.setItem('cifras:session',JSON.stringify({id,position:'0-0'}))
    })
    await p.goto('http://127.0.0.1:4183/')
    await p.waitForSelector('body[data-loaded=true]')
    await p.click('#voice')
    assert.equal(await p.locator('#voiceOptions details').evaluate(el=>el.open),false)
    await p.click('#startVoice')
    const cols=p.locator('main .column')
    assert.equal(await cols.count(),3)
    const active=()=>cols.evaluateAll(list=>list.findIndex(c=>c.querySelector('.singing')))
    async function sing(line){
      await line.evaluate(el=>{
        const copy=el.cloneNode(true)
        copy.querySelectorAll('b').forEach(b=>b.remove())
        window.sing(copy.textContent)
      })
    }
    await sing(cols.first().locator('.line').first())
    assert.equal(await active(),0)
    const middle=cols.nth(1).locator('.line')
    await middle.nth(-2).click()
    await sing(middle.last())
    assert.equal(await active(),1)
    assert.equal(await middle.last().evaluate(el=>el.matches('.singing')),true)
    await sing(cols.last().locator('.line').first())
    assert.equal(await active(),1)
    assert.equal(await middle.first().evaluate(el=>el.matches('.singing')),true)
    await cols.first().locator('.line').last().click()
    assert.equal(await active(),1)
    const pages=Number((await p.locator('output').textContent()).split('/')[1])
    assert.ok(pages>2)
    for(let i=1;i<=pages;i++){
      await cols.last().locator('.line').first().click()
      assert.equal(await active(),i===pages?2:1)
    }
    assert.deepEqual(errors,[])
    console.log('Voz e toque em três colunas, até o fim da música:',pages,'janelas')
  }finally{await browser.close()}
})()
