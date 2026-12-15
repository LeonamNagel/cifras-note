const {chromium}=require('playwright')
const assert=require('node:assert/strict')

const url='http://127.0.0.1:4183/'
async function ready(page){
  await page.waitForSelector('body[data-loaded=true]')
}
async function choose(page,title){
  await page.click('#songs')
  await page.fill('#query',title)
  await page.locator('.trackName').first().click()
  assert.ok((await page.title()).startsWith(title))
}
async function state(page){
  await ready(page)
  return page.evaluate(()=>['#title','#about','#key','#map','output'].map(s=>document.querySelector(s).textContent))
}

;(async()=>{
  const browser=await chromium.launch({channel:'chrome'})
  try{
    const context=await browser.newContext({viewport:{width:390,height:844}})
    const a=await context.newPage()
    await a.goto(url)
    await ready(a)
    await choose(a,'Outra Vida')
    await a.click('#about')
    await a.click('#versions button:last-child')
    await a.click('#key')
    await a.click('.tune-step button:last-child')
    await a.click('.tune-foot button:last-child')
    await a.click('#map')
    await a.click('#sectionList button:last-child')
    const expected=await state(a)
    await a.reload()
    assert.deepEqual(await state(a),expected)
    console.log('Atualização na mesma aba',expected)
    const b=await context.newPage()
    await b.goto(url)
    assert.deepEqual(await state(b),expected)
    await choose(b,'Semente')
    const other=await state(b)
    await a.reload()
    assert.deepEqual(await state(a),expected)
    await b.reload()
    assert.deepEqual(await state(b),other)
    console.log('Abas independentes',expected,other)
    await a.waitForSelector('#offlineStatus[data-ready=true]',{state:'attached'})
    await context.setOffline(true)
    await a.reload()
    assert.deepEqual(await state(a),expected)
    console.log('Retomada offline confirmada')
  }finally{await browser.close()}
})()
