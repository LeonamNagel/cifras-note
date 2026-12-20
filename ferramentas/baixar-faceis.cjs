// Completa o lote do luau: para cada música sem simplificada, procura no menu
// do Cifra Club outra versão da mesma música que seja de fato mais fácil.
// Uso: node ferramentas/baixar-faceis.cjs [artista/música ...]
const {chromium}=require('playwright')
const {readdir}=require('node:fs/promises')
const {join}=require('node:path')
const {abrir,extrair,guardar,versoes,principal,existente,tocavel,pasta,acervo,auditar}=require('./baixar-repertorio.cjs')
const {indexar,metadata,selection}=require('./baixar-luau.cjs')
const limite=4

// Soma o esforço da posição mais simples de cada acorde. Sem desenho, não há medida.
function esforco(sections,{chordList,positions}){
  const acordes=[...new Set(chordList({sections}))]
  const formas=acordes.map(c=>positions(c)[0])
  if(!acordes.length || !formas.every(Boolean))return null
  const pestanas=formas.filter(f=>f.barre).length
  return {acordes:acordes.length,pestanas,total:formas.reduce((n,f)=>n+f.score+1,0)+pestanas*3}
}
const simples=e=>e.acordes<=5 && !e.pestanas
const maisFacil=(a,b)=>a.acordes<=b.acordes && a.total<=b.total*.8

async function candidatas(page,slug){
  const base=principal({slug})
  const links=await page.locator('a[href]').evaluateAll(as=>as.map(a=>[a.href,a.innerText.split('\n')[0].trim()]))
  const vistos=new Map()
  for(const [url,nome] of links)if(url.startsWith(base) && /^[a-z0-9-]+\.html$/.test(url.slice(base.length)) && !vistos.has(url))vistos.set(url,nome)
  // Versões marcadas para iniciantes vêm primeiro. As demais seguem a ordem do site.
  return [...vistos].sort((a,b)=>/^iniciante/i.test(b[1])-/^iniciante/i.test(a[1])).slice(0,limite).map(([url])=>url)
}

async function procurar(page,musica,arquivo,modulos){
  const {parser,harmony,quality}=modulos
  const texto=await existente(join(acervo,arquivo))
  const registro=await existente(join(pasta,arquivo+'.json'))
  if(!texto || !registro)return 'sem principal'
  const origem=JSON.parse(registro)
  const main={slug:musica.slug,...metadata(origem),sections:parser.parse(texto)}
  const base=esforco(main.sections,harmony)
  if(!base)return 'sem medida'
  if(simples(base))return 'principal já é fácil'
  await abrir(page,musica,principal(musica))
  // Abre o botão Mais, que carrega a lista completa de versões.
  await versoes(page,musica)
  let melhor
  for(const url of await candidatas(page,musica.slug)){
    const codigo=url.slice(principal(musica).length,-5)
    try{
      const resposta=await page.goto(url,{waitUntil:'domcontentloaded'})
      if([403,429].includes(resposta?.status()))throw Error('HTTP '+resposta.status())
      if(resposta?.status()!==200 || page.url()!==url || !(await page.title()).toLowerCase().includes(musica.artist.toLowerCase()))continue
      const dados=await extrair(page,musica,parser)
      const versao={slug:musica.slug,...metadata(dados.registro),sections:parser.parse(dados.texto)}
      if(versao.specialTuning || !tocavel(dados.texto,parser))continue
      const medida=esforco(versao.sections,harmony)
      if(!medida || !maisFacil(medida,base) || quality.compareVersions(main,versao).length)continue
      if(!melhor || medida.total<melhor.medida.total)melhor={codigo,medida,...dados}
    }catch(e){
      if(/HTTP (403|429)/.test(e.message))throw e
      console.warn('Ignorada',musica.slug,codigo,e.message.slice(0,100))
    }
  }
  if(!melhor)return 'nenhuma mais fácil'
  await guardar(arquivo.replace('.txt','--simplificada--'+melhor.codigo+'.txt'),melhor.texto,true,melhor.registro)
  return 'BAIXADA '+melhor.codigo+' esforço '+base.total.toFixed(0)+' para '+melhor.medida.total.toFixed(0)
}

async function main(){
  const filtros=process.argv.slice(2)
  if(filtros.some(f=>!selection.some(s=>s.slug===f)))throw Error('Use artista/música da lista do luau')
  const modulos={parser:await import('../app/parser.js'),harmony:await import('../app/harmony.js'),quality:await import('../app/quality.js')}
  const files=await readdir(acervo)
  const browser=await chromium.launch({channel:'chrome',headless:false})
  try{
    const page=await browser.newPage()
    for(const musica of selection){
      if(filtros.length && !filtros.includes(musica.slug))continue
      const arquivo=musica.slug.replace('/','--')+'.txt'
      if(!files.includes(arquivo) || files.some(f=>f.startsWith(arquivo.slice(0,-4)+'--simplificada')))continue
      try{console.log(musica.slug,'|',await procurar(page,{...musica},arquivo,modulos))}
      catch(e){
        process.exitCode=1
        console.error('PENDENTE',musica.slug,e.message.slice(0,180))
        if(/HTTP (403|429)/.test(e.message))break
      }
    }
  }finally{await browser.close()}
  await indexar(filtros)
}
module.exports={esforco,simples,maisFacil}
if(require.main===module)main().then(auditar).catch(e=>{console.error(e);process.exitCode=1})
