// Publica o app, as cifras e as melodias na nuvem e traz as gravações da roda.
//   node ferramentas/publicar.mjs             guarda as cifras na nuvem e publica
//   node ferramentas/publicar.mjs --conteudo  só guarda cifras e melodias na nuvem
//   node ferramentas/publicar.mjs --github    publica o código do GitHub com o
//                                             conteúdo guardado; roda no Cloudflare
//   node ferramentas/publicar.mjs --vazio     publica sem conteúdo, antes de ligar o login
//   node ferramentas/publicar.mjs --gravacoes só baixa as gravações novas
//   node ferramentas/publicar.mjs --montar    só monta nuvem/site, sem enviar
import {cp,mkdir,mkdtemp,readFile,readdir,rm,writeFile,access} from 'node:fs/promises'
import {execFile,spawn} from 'node:child_process'
import {promisify} from 'node:util'
import {fileURLToPath} from 'node:url'
import path from 'node:path'
import {tmpdir} from 'node:os'
import {createHash} from 'node:crypto'

const root=fileURLToPath(new URL('../',import.meta.url)), cloud=path.join(root,'nuvem'), site=path.join(cloud,'site')
const TOOL=['--yes','wrangler@4']
export const recording=/^roda-[\dT-]{10,25}(?:[a-z0-9-]{1,110})?\.json$/
const exists=file=>access(file).then(()=>true,()=>false)

// Só entra o que o app lê. Originais, gravações e ajustes nunca sobem.
export async function build(from=root,to=site,content=from){
  await rm(to,{recursive:true,force:true})
  await mkdir(to,{recursive:true})
  const visible=source=>!path.basename(source).startsWith('.')
  for(const name of ['index.html','manifest.webmanifest','sw.js'])await cp(path.join(from,name),path.join(to,name))
  for(const name of ['app','imagens'])await cp(path.join(from,name),path.join(to,name),{recursive:true,filter:visible})
  const count={}
  for(const [name,end] of [['cifras','.txt'],['melodias','.json']]){
    await mkdir(path.join(to,name))
    const files=(await readdir(path.join(content,name))).filter(f=>visible(f) && f.endsWith(end))
    if(!files.length)throw Error('A pasta '+name+'/ está vazia. Publicar agora apagaria o que está na nuvem.')
    for(const file of files)await cp(path.join(content,name,file),path.join(to,name,file))
    count[name]=files.length
  }
  // As batidas são um extra: sem elas, o app só não mostra o botão.
  const beats=path.join(content,'batidas','indice.json')
  if(await exists(beats)){
    await mkdir(path.join(to,'batidas'))
    await cp(beats,path.join(to,'batidas/indice.json'))
    count.batidas=Object.keys(JSON.parse(await readFile(beats,'utf8'))).length
  }
  await speed(to)
  return count
}
// Só o próprio site roda, e só ele usa o microfone.
const HEADERS=`/*
  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; frame-src https://www.youtube.com; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
  X-Frame-Options: DENY
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Permissions-Policy: microphone=(self), camera=(), geolocation=(), payment=(), usb=()
/cifras/pacote-*
  Cache-Control: private, max-age=31536000, immutable
`
const mark=data=>createHash('sha256').update(data).digest('hex').slice(0,16)
// Um pacote com todas as cifras, os módulos anunciados no início da página e
// a marca da versão, que deixa o app abrir do cache.
async function speed(to){
  const texts={}
  for(const file of (await readdir(path.join(to,'cifras'))).sort())texts[file]=await readFile(path.join(to,'cifras',file),'utf8')
  const pack=JSON.stringify(texts),packed='cifras/pacote-'+mark(pack)+'.json'
  await writeFile(path.join(to,packed),pack)
  const modules=(await readdir(path.join(to,'app'))).filter(f=>f.endsWith('.js') && f!=='theme.js').sort()
  const home=path.join(to,'index.html')
  const html=await readFile(home,'utf8')
  if(!html.includes('<link rel="manifest"'))throw Error('index.html mudou: não achei onde anunciar o pacote.')
  await writeFile(home,html.replace('<link rel="manifest"',()=>'<meta name="pacote" content="./'+packed+'">\n'+
    modules.map(f=>'<link rel="modulepreload" href="app/'+f+'">\n').join('')+'<link rel="manifest"'))
  const parts=[mark(HEADERS)]
  const walk=async folder=>{
    for(const entry of (await readdir(path.join(to,folder),{withFileTypes:true})).sort((a,b)=>a.name<b.name?-1:1)){
      const file=path.join(folder,entry.name)
      if(entry.isDirectory())await walk(file)
      else parts.push(file,mark(await readFile(path.join(to,file))))
    }
  }
  await walk('app')
  await walk('imagens')
  for(const file of ['index.html','manifest.webmanifest','sw.js'])parts.push(mark(await readFile(path.join(to,file))))
  const worker=path.join(to,'sw.js'),code=await readFile(worker,'utf8')
  if(!code.includes("const version=''"))throw Error('sw.js mudou: não achei onde marcar a versão.')
  await writeFile(worker,code.replace("const version=''","const version='"+mark(parts.join('\n'))+"'"))
  await writeFile(path.join(to,'_headers'),HEADERS)
}
export function config(account,empty=false){
  return {name:account.nome,main:'worker.js',compatibility_date:'2026-12-01',account_id:account.conta,workers_dev:true,preview_urls:false,
    ...(empty?{}:{assets:{directory:'./site',run_worker_first:['/dados/*','/gravacoes/*']}}),
    vars:{EQUIPE:account.equipe,AUD:account.aud || ''},
    kv_namespaces:[{binding:'GRAVACOES',id:account.kv}],
    d1_databases:[{binding:'AJUSTES',database_name:'cifras-note',database_id:account.d1}]}
}
// O domínio próprio foi ligado ao Worker no painel e abre o mesmo site.
const DOMAIN='https://cifrasnote.leonamnagel.com.br'
// As cifras são de terceiros. Sem o login na frente de todos os endereços, nada sobe.
export async function guarded(account,ask=fetch){
  for(const address of [account.endereco,DOMAIN])for(const file of ['/','/app/app.js','/cifras/teste.txt','/melodias/indice.json','/batidas/indice.json','/dados/ajustes.json']){
    const response=await ask(address+file,{redirect:'manual',headers:{'User-Agent':'cifras-note-publicar/1.0'}})
    const to=response.headers.get('Location')
    if(response.status!==302 || !to || new URL(to,address).origin!==account.equipe)return false
  }
  return true
}
const run=args=>new Promise((resolve,reject)=>spawn('npx',[...TOOL,...args],{cwd:cloud,stdio:'inherit'})
  .on('error',reject).on('exit',code=>code?reject(Error('O wrangler parou com o código '+code+'.')):resolve()))
const read=async args=>(await promisify(execFile)('npx',[...TOOL,...args],{cwd:cloud,maxBuffer:64*1024*1024})).stdout

// As cifras e as melodias não estão no GitHub. Ficam num armazenamento privado,
// que o site não alcança, para dar para publicar sem o computador.
const CONTENT=[['cifras','.txt'],['melodias','.json'],['batidas','indice.json']]
const plain=/^[\w.-]+$/
export async function gather(folder,end){
  const texts={}
  for(const file of (await readdir(folder)).sort())
    if(!file.startsWith('.') && file.endsWith(end))texts[file]=await readFile(path.join(folder,file),'utf8')
  return texts
}
export async function spread(texts,folder,end){
  await mkdir(folder,{recursive:true})
  for(const [file,text] of Object.entries(texts)){
    if(!plain.test(file) || file.startsWith('.') || !file.endsWith(end) || typeof text!=='string')throw Error('Nome inesperado no conteúdo guardado.')
    await writeFile(path.join(folder,file),text)
  }
}
export function shrunk(now,before){return now<before*.9}
const stored=async(account,name)=>JSON.parse(await read(['kv','key','get',name,'--namespace-id',account.conteudo,'--remote']))
const store=(account,name,file)=>read(['kv','key','put',name,'--path',file,'--namespace-id',account.conteudo,'--remote'])
async function saveContent(account){
  const names=JSON.parse(await read(['kv','key','list','--namespace-id',account.conteudo,'--remote'])).map(k=>k.name)
  const marks=names.includes('marcas')?await stored(account,'marcas'):{}
  const temp=await mkdtemp(path.join(tmpdir(),'cifras-conteudo-'))
  try{
    let changed=false
    for(const [name,end] of CONTENT){
      if(name==='batidas' && !await exists(path.join(root,name,end)))continue
      const texts=await gather(path.join(root,name),end),total=Object.keys(texts).length,body=JSON.stringify(texts)
      if(!total || shrunk(total,marks[name]?.total || 0))throw Error('A pasta '+name+'/ tem '+total+' arquivos e a nuvem tem '+(marks[name]?.total || 0)+'. Nada foi trocado.')
      if(marks[name]?.marca===mark(body))continue
      const file=path.join(temp,name)
      await writeFile(file,body)
      await store(account,name,file)
      marks[name]={total,marca:mark(body)}
      changed=true
    }
    if(changed){
      await writeFile(path.join(temp,'marcas'),JSON.stringify(marks))
      await store(account,'marcas',path.join(temp,'marcas'))
    }
    console.log('Conteúdo na nuvem: '+CONTENT.filter(([name])=>marks[name]).map(([name])=>marks[name].total+' '+name).join(', ')+(changed?'.':', sem mudança.'))
  }finally{await rm(temp,{recursive:true})}
}
async function loadContent(account){
  const folder=await mkdtemp(path.join(tmpdir(),'cifras-site-'))
  const marks=await stored(account,'marcas')
  await Promise.all(CONTENT.filter(([name])=>marks[name]).map(async([name,end])=>spread(await stored(account,name),path.join(folder,name),end)))
  return folder
}
// O site segue a main do GitHub, que também muda pelo celular. Publicar daqui
// um código diferente desfaria essas mudanças.
async function inStep(){
  const git=async(...args)=>(await promisify(execFile)('git',args,{cwd:root})).stdout.trim()
  await git('fetch','-q','origin','main')
  return await git('rev-parse','HEAD')===await git('rev-parse','origin/main') && !await git('status','--porcelain','--','app','imagens','nuvem','ferramentas/publicar.mjs','index.html','sw.js','manifest.webmanifest')
}

async function fetchRecordings(account){
  const list=JSON.parse(await read(['kv','key','list','--namespace-id',account.kv,'--remote']))
  await mkdir(path.join(root,'gravacoes'),{recursive:true})
  let fresh=0
  for(const {name} of list){
    const file=path.join(root,'gravacoes',name)
    if(!recording.test(name) || await exists(file))continue
    // Um arquivo estragado não impede os outros.
    try{
      const text=await read(['kv','key','get',name,'--namespace-id',account.kv,'--remote'])
      if(JSON.parse(text)?.formato!=='cifras-roda-1')throw Error('formato desconhecido')
      await writeFile(file,text,{flag:'wx'})
      fresh++
    }catch(error){console.error('Gravação ignorada: '+name+'. '+String(error.message).split('\n')[0].slice(0,120))}
  }
  console.log('Gravações novas: '+fresh+'.')
}

async function main(flags){
  if(flags.includes('--montar'))return console.log('Montado em nuvem/site:',await build())
  const account=JSON.parse(process.env.CIFRAS_CONTA || await readFile(path.join(cloud,'conta.json'),'utf8'))
  const empty=flags.includes('--vazio'),github=flags.includes('--github')
  await writeFile(path.join(cloud,'wrangler.json'),JSON.stringify(config(account,empty),null,2)+'\n')
  if(flags.includes('--gravacoes'))return fetchRecordings(account)
  if(empty)return run(['deploy'])
  if(!github)await saveContent(account)
  if(flags.includes('--conteudo'))return
  if(!github && !await inStep())throw Error('O código daqui não é igual ao da main do GitHub. O conteúdo já foi guardado. Envie ou traga as mudanças e rode de novo.')
  if(!account.aud || !await guarded(account))throw Error('O login não está na frente de '+account.endereco+' e '+DOMAIN+'. Nada foi enviado.')
  const count=await build(root,site,github?await loadContent(account):root)
  await run(['deploy'])
  if(!await guarded(account))throw Error('ATENÇÃO: o site está no ar sem login. Desligue o endereço workers.dev e o domínio próprio no painel agora.')
  console.log('Publicado em '+DOMAIN+': '+count.cifras+' cifras e '+count.melodias+' melodias.')
  if(!github)await fetchRecordings(account)
}
if(process.argv[1]===fileURLToPath(import.meta.url))main(process.argv.slice(2)).catch(error=>{console.error(error.message);process.exitCode=1})
