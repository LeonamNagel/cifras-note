const {chromium}=require('playwright')
const {mkdir,readdir,writeFile,rename,lstat}=require('node:fs/promises')
const {join}=require('node:path')
const {abrir,extrair,guardar,versoes,baixarVersoes,principal,existente,pasta,acervo,auditar,
  conferirOrigem,validar,afinacaoFonte}=require('./baixar-repertorio.cjs')
const lista=require('./luau-lista.json')
const selection=lista.flatMap(([id,artist,paths])=>paths.map(path=>({slug:id+'/'+path,artist})))
const filename=slug=>slug.replaceAll('/','--')+'.txt'

const slugs=new Set(selection.map(s=>s.slug))
if(slugs.size!==selection.length || [...slugs].some(s=>!/^([a-z0-9-]+)\/([a-z0-9-]+)$/.test(s) || s.includes('--')))
  throw Error('Confira os caminhos e duplicatas em luau-lista.json')

async function baixar(){
  const parser=await import('../app/parser.js')
  const filters=process.argv.slice(2)
  if(filters.some(f=>!selection.some(s=>s.slug===f)))throw Error('Use artista/música da lista do luau')
  await mkdir(pasta,{recursive:true})
  await mkdir(acervo,{recursive:true})
  for(const dir of [pasta,acervo])if(!(await lstat(dir)).isDirectory())throw Error('Confira '+dir)
  const browser=await chromium.launch({channel:'chrome',headless:false})
  try{
    const page=await browser.newPage()
    for(const musica of selection){
      if(filters.length && !filters.includes(musica.slug))continue
      const nome=filename(musica.slug)
      try{
        const url=principal(musica)
        let texto=await existente(join(pasta,nome)),registro
        await abrir(page,musica,url)
        if(texto===null)({texto,registro}=await extrair(page,musica,parser))
        validar(texto,parser)
        await guardar(nome,texto,!!registro,registro)
        const links=await versoes(page,musica)
        const extras=await baixarVersoes(page,musica,links,nome,texto,parser)
        console.log('OK',musica.slug,extras)
      }catch(e){
        process.exitCode=1
        console.error('PENDENTE',musica.slug,e.message.slice(0,180))
        if(/HTTP (403|429)/.test(e.message))break
      }
    }
  }finally{await browser.close()}
}

function metadata({tom,capo,afinacao}){
  const key=tom?.match(/^[A-G][b#]?m?(?=\s|$)/)?.[0]
  if(!key)throw Error('Tom não identificado')
  const result={key}
  const shape=tom.match(/forma de ([A-G][b#]?m?)/i)?.[1]
  if(shape)result.shape=shape
  if(capo){
    const n=parseInt(capo,10)
    if(!(n>=1 && n<=9))throw Error('Capotraste não identificado')
    result.capo=n
  }
  return {...result,...afinacaoFonte(afinacao)}
}

// O índice só recebe novos itens. Ajustes manuais já cadastrados têm precedência.
const prefix='// Índice do luau. Os arquivos de cifra permanecem locais.\nexport const lote = '
async function indexar(filters=[]){
  const parser=await import('../app/parser.js')
  const path=join(__dirname,'..','app','luau-catalogo.js')
  const prior=await existente(path)
  if(prior && !prior.startsWith(prefix))throw Error('Índice alterado manualmente, preservado.')
  const lote=prior?JSON.parse(prior.slice(prefix.length)):{songs:[],alternatives:{}}
  const {alternatives}=await import('../app/alternatives.js')
  const files=await readdir(acervo)
  let added=0
  for(const {slug,artist} of selection){
    const base=filename(slug)
    if(!files.includes(base) && (!filters.length || filters.includes(slug))){
      console.error('FALTA',base)
      process.exitCode=1
    }
    const versions=files.filter(f=>f.startsWith(base.slice(0,-4)+'--simplificada') && f.endsWith('.txt')).sort()
    for(const file of [base,...versions]){
      // As versões adaptadas aqui não têm origem para conferir.
      if(!files.includes(file) || alternatives[slug+'/'+file.slice(base.length-2,-4)]?.adaptada)continue
      try{
        const source=JSON.parse(await existente(join(pasta,file+'.json')))
        const variant=file===base?'main':file.slice(base.length-2,-4)
        const expected=principal({slug})
        if(!source?.name || source.artist!==artist || !source.url.startsWith(expected))throw Error('Origem não confirmada')
        const meta=metadata(source)
        const report=await conferirOrigem(file,{slug,variant,...meta})
        if(report.issues.length)throw Error(report.issues.map(x=>x.detail).join(', '))
        validar(await existente(join(acervo,file)),parser)
        const found=lote.songs.some(s=>s.slug===slug)
        if(variant==='main'){
          if(found)continue
          lote.songs.push({slug,name:source.name,artist,...meta})
        }else{
          if(!found)throw Error('Principal não cadastrada')
          const key=slug+'/'+variant
          if(lote.alternatives[key])continue
          lote.alternatives[key]=meta
        }
        added++
      }catch(e){console.error('REVISÃO',file,e.message);process.exitCode=1}
    }
  }
  if(added || !prior){
    const body=prefix+'{\n  "songs": [\n    '+lote.songs.map(s=>JSON.stringify(s)).join(',\n    ')+
      '\n  ],\n  "alternatives": {\n    '+Object.entries(lote.alternatives).map(([k,v])=>JSON.stringify(k)+': '+JSON.stringify(v)).join(',\n    ')+'\n  }\n}\n'
    if(await existente(path)!==prior)throw Error('O catálogo mudou durante a leitura')
    const tmp=path+'.'+process.pid+'.tmp'
    await writeFile(tmp,body,{flag:'wx'})
    await rename(tmp,path)
  }
  console.log(lote.songs.length,'principais e',Object.keys(lote.alternatives).length,'alternativas no lote')
}
async function main(){
  const filters=process.argv.slice(2)
  const offline=filters.length===1 && filters[0]==='--indexar'
  if(!offline)await baixar()
  await indexar(offline?[]:filters)
  auditar()
}
module.exports={indexar,metadata,selection,baixar}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1})
