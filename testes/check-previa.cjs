// Confere o trecho da letra na Biblioteca. Os arquivos vêm deste checkout.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {join}=require('node:path')
const url='http://127.0.0.1:4184/'

;(async()=>{
  const b=await chromium.launch({channel:'chrome'})
  try{
    for(const [width,height] of [[1470,956],[800,700],[390,700]]){
      const p=await b.newPage({viewport:{width,height},serviceWorkers:'block'})
      await p.addInitScript(()=>sessionStorage.setItem('cifras:tela','musica'))
      p.setDefaultTimeout(8000)
      const errors=[]
      p.on('pageerror',e=>errors.push(e.message))
      await p.route(url+'**',route=>{
        const file=new URL(route.request().url()).pathname.slice(1) || 'index.html'
        return /^(?:[\w-]+\/)?[\w.-]+\.(?:html|css|js|svg|png|webmanifest)$/.test(file)?route.fulfill({path:join(__dirname,'..',file)}):route.fulfill({status:404,body:''})
      })
      await p.addInitScript(()=>localStorage.setItem('cifras:library',JSON.stringify([
        ...Array.from({length:20},(_,i)=>({id:'m'+i,name:'Música '+String(i).padStart(2,'0'),raw:'[Intro] G D\n\n[Verso]\n[G]Primeiro verso '+i+'\n[D]Segundo verso\n\n[Refrão]\n[C]Canta o refrão '+i+'\n[G]Outra vez'})),
        {id:'solo',name:'Zz só acordes',raw:'[Intro] G D Em C'}
      ])))
      await p.goto(url)
      await p.waitForSelector('body[data-loaded=true]')
      await p.click('#songs')
      const tip=p.locator('.lyricPeek'),row=i=>p.locator('[data-key="m'+i+'"]')
      await p.fill('#query','musica')
      await row(1).hover()
      await p.waitForTimeout(400)
      assert(!await tip.isVisible(),'não aparece só de passar o mouse')
      await tip.waitFor()
      assert.deepEqual(await tip.locator('p').allTextContents(),['Primeiro verso 1','Segundo verso','Canta o refrão 1','Outra vez'])
      const inside=async()=>{
        const r=await tip.boundingBox()
        assert(r.x>=0 && r.y>=0 && r.x+r.width<=width && r.y+r.height<=height,'cabe na tela')
        return r
      }
      const r=await inside(),at=await row(1).boundingBox()
      assert(r.x>=at.x+at.width || r.y>=at.y+at.height || r.y+r.height<=at.y,'não cobre a música')
      if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'/previa-'+width+'.png'})
      await row(2).hover()
      await p.waitForTimeout(350)
      assert.equal(await tip.locator('p').first().textContent(),'Primeiro verso 2')
      await p.mouse.wheel(0,200)
      await p.waitForFunction(()=>{
        const tip=document.querySelector('.lyricPeek')
        return tip.matches(':popover-open') && !tip.textContent.includes('Primeiro verso 2S')
      })
      await row(19).scrollIntoViewIfNeeded()
      await row(19).hover()
      await tip.waitFor()
      await inside()
      await p.keyboard.press('ArrowDown')
      await tip.waitFor({state:'hidden'})
      await p.fill('#query','acordes')
      await p.mouse.move(1,1)
      await p.locator('[data-key=solo]').hover()
      await tip.waitFor()
      assert.equal(await tip.textContent(),'Sem letra nesta cifra.')
      await p.locator('[data-key=solo]').click()
      assert(!await tip.isVisible())
      assert(!await p.locator('#library').evaluate(d=>d.open),'o clique abre a música')
      assert.deepEqual(errors,[])
      await p.close()
    }
    console.log('Prévia da letra conferida.')
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
