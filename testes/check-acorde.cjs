// O acorde abre quando o mouse vai até ele, e não quando a letra rola embaixo
// de um mouse parado. Precisa do servidor local.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const url=process.env.CIFRAS_URL || 'http://127.0.0.1:4184/'
;(async()=>{
  const b=await chromium.launch({channel:'chrome'})
  try{
    for(const far of [false,true]){
      const name=far?'distância':'leitura',p=await b.newPage({viewport:{width:1280,height:800},serviceWorkers:'block'}),errors=[]
      p.on('pageerror',e=>errors.push(e.message))
      await p.goto(url+'?musica=titas/marvin')
      await p.waitForSelector('body[data-loaded=true]')
      await p.click('#home[open] #homeSearch',{timeout:300}).catch(()=>{})
      if(far){await p.keyboard.press('d');await p.waitForTimeout(700)}
      const grip=()=>p.evaluate(()=>[...document.querySelectorAll('.grip-nav')].some(e=>e.parentElement.checkVisibility()))
      const spot=()=>p.evaluate(()=>{
        const r=[...document.querySelectorAll('main [data-chord]')].map(e=>e.getBoundingClientRect()).find(r=>r.width && r.top>250 && r.top<600 && r.left>40 && r.right<innerWidth-40)
        return {x:r.left+r.width/2,y:r.top+r.height/2}
      })
      // Mouse parado perto: a letra anda até um acorde ficar embaixo dele.
      const at=await spot()
      await p.mouse.move(at.x+3,at.y+90)
      await p.mouse.move(at.x,at.y+90)
      await p.waitForTimeout(400)
      await p.keyboard.press('Escape')
      if(far){
        // No Distância a letra rola de verdade.
        await p.mouse.move(at.x+3,at.y)
        await p.mouse.move(at.x,at.y)
        assert(await grip(),'não abriu no acorde')
        // As setas andam verso a verso, como a voz faz.
        // A primeira pode só marcar o verso, sem mover a letra.
        let over=0
        await p.keyboard.press('ArrowDown')
        await p.keyboard.press('ArrowDown')
        await p.waitForTimeout(700)
        for(let i=0;i<14;i++){
          await p.keyboard.press('ArrowDown')
          for(let k=0;k<6;k++){
            await p.waitForTimeout(80)
            over+=await p.evaluate(({x,y})=>!!document.elementFromPoint(x,y)?.closest('[data-chord]'),at)
            assert(!await grip(),'abriu durante a rolagem')
          }
        }
        assert(over>0,'nenhum acorde passou embaixo do mouse')
        for(let i=0;i<16;i++)await p.keyboard.press('ArrowUp')
        await p.waitForTimeout(700)
        await p.mouse.move(at.x+3,at.y+90)
        await p.mouse.move(at.x,at.y+90)
        await p.waitForTimeout(400)
        await p.keyboard.press('Escape')
      }
      await p.evaluate(({x,y})=>{
        const main=document.querySelector('main')
        const el=[...main.querySelectorAll('[data-chord]')].find(e=>{const r=e.getBoundingClientRect();return x>r.left && x<r.right && y>r.top && y<r.bottom})
        window.moved=main;main.style.translate='0 90px';window.under=el
      },at)
      await p.waitForFunction(()=>window.under.matches(':hover'))
      await p.waitForTimeout(500)
      assert(!await grip(),name+': abriu com o mouse parado')
      assert.equal(await p.locator('.pointed').count(),0,name+': realçou com o mouse parado')
      // Mexeu o mouse em cima dele: abre. Saiu: fecha.
      await p.mouse.move(at.x+2,at.y+91)
      assert(await grip(),name+': não abriu ao mexer o mouse')
      assert.equal(await p.locator('.pointed').count(),1)
      await p.mouse.move(2,798)
      await p.waitForTimeout(400)
      assert(!await grip(),name+': não fechou ao sair')
      // O clique continua fixando o acorde.
      await p.mouse.click(at.x,at.y+90)
      await p.mouse.move(2,798)
      await p.waitForTimeout(400)
      assert(await grip(),name+': o clique não fixou')
      // Aberto pelo mouse, fecha quando a letra leva o acorde embora.
      await p.keyboard.press('Escape')
      await p.mouse.move(at.x+1,at.y+90)
      assert(await grip())
      if(far)await p.mouse.wheel(0,300)
      else await p.keyboard.press('ArrowRight')
      await p.waitForTimeout(600)
      assert(!await grip(),name+': ficou aberto depois que a letra andou')
      assert.deepEqual(errors,[])
      console.log('OK',name)
      await p.close()
    }
  }catch(e){console.error(e);process.exitCode=1}
  await b.close()
  process.exit()
})()
