// Confere a tela de início: chegar, buscar, continuar, fila, listas e recarga.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {openPage}=require('./inventadas.cjs')
const url=process.env.CIFRAS_URL || 'http://127.0.0.1:4184/'

async function check(b,name,options){
  const p=await openPage(b,url,{...options,home:true,deviceScaleFactor:process.env.SHOTS?2:1}),phone=!!options.hasTouch
  p.setDefaultTimeout(15000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  const shot=n=>process.env.SHOTS && p.screenshot({path:process.env.SHOTS+'/inicio-'+name+'-'+n+'.png'})
  const ready=()=>p.waitForSelector('body[data-loaded=true]')
  const inside=()=>p.isVisible('#home')
  const fits=()=>p.$eval('#home',d=>d.scrollWidth<=d.clientWidth)
  const title=()=>p.evaluate(()=>document.title.split(' · ')[0])
  const home=async()=>{
    if(phone){await p.click('#phoneTune');await p.click('#phoneTools [value="#goHome"]')}
    else await p.click('#goHome')
  }
  // Primeira visita: nada foi tocado, então não há o que continuar.
  await p.goto(url)
  await ready()
  assert.ok(await inside())
  assert.equal(await p.locator('#home .homeBig').count(),0)
  assert.ok(await fits())
  await p.keyboard.press('Escape')
  assert.ok(await inside(),'sem música escolhida, Esc não mostra uma qualquer')
  await shot('primeira')

  // As sugestões abrem a música, e recarregar volta para ela.
  const picks=()=>p.locator('#home section',{hasText:'Que tal uma destas?'}).locator('.homeSong')
  assert.equal(await picks().count(),4)
  const first=await picks().first().locator('b').textContent()
  await picks().first().click()
  assert.equal(await inside(),false)
  assert.equal(await title(),first)
  await p.reload()
  await ready()
  assert.equal(await inside(),false)
  assert.equal(await title(),first)

  // De volta ao início, Continuar leva à mesma música.
  await home()
  assert.equal(await p.locator('#home .resume b').textContent(),first)
  assert.equal(await p.evaluate(()=>!!document.querySelector('main').closest('[inert]')),true)
  await p.click('#home .resume')
  assert.equal(await inside(),false)
  assert.equal(await p.evaluate(()=>!!document.querySelector('main').closest('[inert]')),false)

  // Buscar e pôr na fila; a tela mostra a fila ao fechar a Biblioteca.
  await home()
  await p.click('#homeSearch')
  const adds=p.locator('#results .addQueue:enabled')
  const next=(await adds.first().getAttribute('aria-label')).split(' · ').pop()
  await adds.first().click()
  await adds.nth(1).click()
  if(!phone){await p.focus('#query');await p.keyboard.press('Escape')}
  else await p.click('#closeLib')
  assert.ok(await inside(),'fechar a Biblioteca volta ao início')
  const queue=p.locator('#home .homeBig',{hasText:'Tocar a fila'})
  assert.equal(await queue.locator('b').textContent(),next)
  // Um repertório e um estilo abrem na lista certa.
  await p.getByRole('button',{name:'Montar um repertório'}).click()
  await p.fill('#library input[placeholder="Nome do repertório"]','Roda de sexta')
  await p.locator('#library').getByRole('button',{name:'Salvar a fila',exact:true}).click()
  await p.click('#closeLib')
  await p.locator('#home').getByRole('button',{name:/^Roda de sexta/}).click()
  assert.match(await p.textContent('#results h4'),/^Roda de sexta/)
  await p.click('#closeLib')
  await shot('cheia')
  await p.locator('#home').getByRole('button',{name:/^Rock nacional/}).click()
  const style=await p.textContent('#results h4')
  assert.match(style,/^Rock nacional/)
  await p.click('#closeLib')
  assert.equal(await p.locator('#home').getByRole('button',{name:/^Rock nacional/}).locator('small').textContent(),style.split(' · ')[1],'o número é o da lista')
  assert.ok(await fits())
  await queue.click()
  assert.equal(await title(),next)

  // Uma visita nova, em outra aba, começa no início.
  await p.evaluate(()=>sessionStorage.clear())
  await p.goto(url)
  await ready()
  assert.ok(await inside())
  assert.equal(await p.locator('#home .resume b').textContent(),next)
  // O link de uma música vai direto para ela.
  await p.goto(url+'?musica=engenheiros-do-hawaii/3x4')
  await ready()
  assert.equal(await inside(),false)
  if(!phone){
    await p.keyboard.press('h')
    assert.ok(await inside())
    await p.keyboard.press('Escape')
    assert.equal(await inside(),false)
  }
  assert.deepEqual(errors,[])
  await p.close()
}
;(async()=>{
  const b=await chromium.launch({channel:'chrome'})
  try{
    await Promise.all([
      check(b,'computador',{viewport:{width:1440,height:800}}),
      check(b,'celular',{viewport:{width:390,height:844},isMobile:true,hasTouch:true}),
      check(b,'deitado',{viewport:{width:844,height:390},isMobile:true,hasTouch:true})
    ])
    console.log('Início conferido.')
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
