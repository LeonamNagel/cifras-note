// Quando a versão principal do site é só tablatura, usa como principal a
// versão mais procurada que tenha letra e acordes. A escolha fica em
// luau-versoes.json. Depois rode baixar-faceis.cjs para a versão fácil.
// Uso: node ferramentas/baixar-outras.cjs artista/música [...]
const {chromium}=require('playwright')
const {writeFile}=require('node:fs/promises')
const {join}=require('node:path')
const {tocavel,extrair,guardar,versoes,principal,existente,acervo,auditar}=require('./baixar-repertorio.cjs')
const {indexar,selection}=require('./baixar-luau.cjs')
const escolhas=require('./luau-versoes.json')

async function candidatas(page,base){
  const links=await page.locator('a[href]').evaluateAll(as=>as.map(a=>[a.href,a.innerText]))
  const vistos=new Map()
  for(const [url,texto] of links){
    if(!url.startsWith(base) || !/^[a-z0-9-]+\.html$/.test(url.slice(base.length)) || vistos.has(url))continue
    // Outro instrumento não serve. O número de listas mostra o quanto a versão é usada.
    if(/ukulele|cavaco|teclado|baixo|bateria|gaita|flauta/i.test(texto+url))continue
    vistos.set(url,(/verificada/i.test(texto)?1000:0)+Number(texto.match(/([\d.]+)\s+listas?/)?.[1].replace('.','') || 0))
  }
  return [...vistos].sort((a,b)=>b[1]-a[1]).slice(0,8).map(([url])=>url)
}

async function main(){
  const filtros=process.argv.slice(2)
  if(!filtros.length || filtros.some(f=>!selection.some(s=>s.slug===f)))throw Error('Use artista/música da lista do luau')
  const parser=await import('../app/parser.js')
  const browser=await chromium.launch({channel:'chrome',headless:false})
  try{
    const page=await browser.newPage()
    for(const item of selection.filter(s=>filtros.includes(s.slug))){
      const arquivo=item.slug.replace('/','--')+'.txt',base=principal(item)
      if(await existente(join(acervo,arquivo)))continue
      const ir=async url=>{
        const r=await page.goto(url,{waitUntil:'domcontentloaded'})
        if([403,429].includes(r?.status()))throw Error('HTTP '+r.status())
        const titulo=await page.title(),fim=' - '+item.artist+' - Cifra Club'
        if(r?.status()!==200 || page.url()!==url || !titulo.toLowerCase().endsWith(fim.toLowerCase()))throw Error('Página inesperada '+titulo)
        item.name??=titulo.slice(0,-fim.length)
      }
      try{
        await ir(base)
        await versoes(page,item)
        let feito
        for(const url of await candidatas(page,base)){
          try{
            await ir(url)
            const {texto,registro}=await extrair(page,item,parser)
            if(!tocavel(texto,parser))throw Error('Depende da tablatura')
            if(registro.afinacao && !/^(1\/2|1) tom abaixo|^padr/i.test(registro.afinacao.trim()) && !/E A D G B E/.test(registro.afinacao))throw Error('Afinação '+registro.afinacao)
            const codigo=url.slice(base.length,-5)
            await guardar(arquivo,texto,true,registro)
            escolhas[item.slug]=codigo
            await writeFile(join(__dirname,'luau-versoes.json'),JSON.stringify(escolhas,null,2)+'\n')
            feito=codigo
            break
          }catch(e){
            if(/HTTP (403|429)/.test(e.message))throw e
            console.warn('Ignorada',url.slice(base.length),e.message.slice(0,90))
          }
        }
        console.log(feito?'OK':'SEM VERSÃO',item.slug,feito||'')
      }catch(e){
        process.exitCode=1
        console.error('PENDENTE',item.slug,e.message.slice(0,180))
        if(/HTTP (403|429)/.test(e.message))break
      }
    }
  }finally{await browser.close()}
  await indexar(filtros)
}
main().catch(e=>{console.error(e);process.exitCode=1})
