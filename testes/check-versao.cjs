// Monta duas versões do site publicado e confere a troca de uma para a outra.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {createServer}=require('node:http')
const {appendFile,mkdir,mkdtemp,readFile,rm,writeFile}=require('node:fs/promises')
const {tmpdir}=require('node:os')
const {extname,join}=require('node:path')
const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.mp3':'audio/mpeg','.txt':'text/plain; charset=utf-8','.webmanifest':'application/manifest+json'}

;(async()=>{
  const folder=await mkdtemp(join(tmpdir(),'cifras-versao-')),root=join(__dirname,'..')
  const {build}=await import('../ferramentas/publicar.mjs')
  await mkdir(join(folder,'conteudo/cifras'),{recursive:true})
  await mkdir(join(folder,'conteudo/melodias'))
  // Como no site, todas as cifras estão no pacote. Pedir ao servidor centenas que
  // faltam prenderia a versão antiga.
  const [{songs},{repertorio},{alternatives}]=await Promise.all(['songs','repertorio','alternatives'].map(name=>import('../app/'+name+'.js')))
  for(const slug of [...songs,...repertorio].map(s=>s.slug).concat(Object.keys(alternatives)))
    await writeFile(join(folder,'conteudo/cifras',slug.replaceAll('/','--')+'.txt'),'[Parte 1]\n\n[A]barco vento [D]lua rede\n')
  await writeFile(join(folder,'conteudo/melodias/indice.json'),'[]')
  let site='1'
  // Cada versão muda um arquivo do app, e a marca do sw.js muda junto.
  const publish=async name=>{
    const to=join(folder,name),{cp}=require('node:fs/promises'),code=join(folder,'codigo'+name)
    for(const item of ['index.html','manifest.webmanifest','sw.js','app','imagens'])await cp(join(root,item),join(code,item),{recursive:true})
    await appendFile(join(code,'app/versao.js'),'\ndocument.documentElement.dataset.teste="'+name+'"\n')
    await build(code,to,join(folder,'conteudo'))
  }
  const server=createServer(async(q,r)=>{
    const path=new URL(q.url,'http://x').pathname
    try{
      const body=await readFile(join(folder,site,path==='/'?'index.html':path))
      r.setHeader('Content-Type',types[extname(path)] || 'text/html')
      r.end(body)
    }catch{r.statusCode=404;r.end()}
  })
  let b
  try{
    await Promise.all(['1','2','3','4','5'].map(publish))
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
    b=await chromium.launch({channel:'chrome'})
    const p=await b.newPage({viewport:{width:390,height:844}})
    p.setDefaultTimeout(15000)
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    // Com a marca, alguém toca na tela antes de a versão nova terminar de baixar.
    await p.addInitScript(()=>{
      if(sessionStorage.getItem('teste:toque'))addEventListener('DOMContentLoaded',()=>dispatchEvent(new KeyboardEvent('keydown',{key:'Tab'})))
    })
    let loads=0
    p.on('load',()=>loads++)
    const version=v=>p.waitForFunction(v=>document.documentElement.dataset.teste===v && document.body?.dataset.loaded==='true',v)
    await p.goto('http://127.0.0.1:'+server.address().port+'/')
    await version('1')
    await p.waitForFunction(()=>navigator.serviceWorker.controller)
    await p.waitForTimeout(500)
    assert.equal(loads,1,'a primeira visita não recarrega')

    // Cmd+Shift+R abre a versão nova por fora do que está guardado. Ela também
    // precisa ficar guardada, ou a próxima abertura traz a antiga de volta.
    site='5'
    const cdp=await p.context().newCDPSession(p),loaded=p.waitForEvent('load')
    await cdp.send('Page.reload',{ignoreCache:true})
    await loaded
    await version('5')
    await p.waitForFunction(()=>navigator.serviceWorker.controller,null,{timeout:6000})
    await p.reload()
    assert.equal(await p.evaluate(()=>document.documentElement.dataset.teste),'5','a recarga forte vale para a próxima abertura')
    await p.waitForTimeout(500)
    loads=1

    site='2'
    await p.reload()
    await version('2')
    await p.waitForTimeout(1000)
    assert.equal(loads,3,'troca uma vez só')

    // Quem está usando recebe o aviso e continua onde está.
    await p.evaluate(()=>{sessionStorage.removeItem('versao:troca');sessionStorage.setItem('teste:toque','1')})
    site='3'
    await p.reload()
    await p.click('#newVersion button:last-of-type',{trial:true})
    if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/versao.png'})
    assert.equal(await p.evaluate(()=>document.documentElement.dataset.teste),'2')
    await p.evaluate(()=>sessionStorage.removeItem('teste:toque'))
    await p.click('#newVersion button:first-of-type')
    await version('3')

    // O app que ficou aberto procura a novidade ao voltar para a frente.
    await p.evaluate(()=>sessionStorage.removeItem('versao:troca'))
    site='4'
    await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
    await version('4')
    assert.deepEqual(errors,[])
    console.log('Troca de versão conferida.')
  }finally{
    await b?.close()
    server.close()
    await rm(folder,{recursive:true,force:true})
  }
})().catch(e=>{console.error(e);process.exitCode=1})
