// Publica o app, as cifras e as melodias na nuvem e traz as gravações da roda.
//   node ferramentas/publicar.mjs             guarda as cifras na nuvem e publica
//   node ferramentas/publicar.mjs --conteudo  só guarda cifras e melodias na nuvem
//   node ferramentas/publicar.mjs --github    publica o código do GitHub com o
//                                             conteúdo guardado; roda no Cloudflare
//   node ferramentas/publicar.mjs --vazio     publica sem conteúdo, antes de ligar o login
//   node ferramentas/publicar.mjs --gravacoes só baixa as gravações novas
//   node ferramentas/publicar.mjs --montar    só monta nuvem/site, sem enviar
//   node ferramentas/publicar.mjs --qa        publica a pasta atual só na QA
//   node ferramentas/publicar.mjs --qa ramo   publica outro ramo só na QA
//   node ferramentas/publicar.mjs --qa --vazio  QA sem conteúdo, antes de ligar o login
import {cp,mkdir,mkdtemp,readFile,readdir,rm,writeFile,access,appendFile} from 'node:fs/promises'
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
export async function build(from=root,to=site,content=from,label=''){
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
  if(label)await stamp(to,label)
  await speed(to)
  return count
}
// O selo da QA entra só na montagem. Vai no style.css, que já abre sem internet,
// e não recebe toques.
async function stamp(to,label){
  const change=async(name,from,into)=>{
    const file=path.join(to,name),text=await readFile(file,'utf8')
    if(!text.includes(from))throw Error(name+' mudou: não achei onde pôr o selo da QA.')
    await writeFile(file,text.replaceAll(from,()=>into))
  }
  await change('index.html','<title>Cifras Note</title>','<title>QA · Cifras Note</title>')
  await change('manifest.webmanifest','"Cifras Note"','"QA Cifras Note"')
  await change('app/app.js',"' · Cifras Note'","' · QA Cifras Note'")
  const name='QA · '+label.replace(/[^\p{L}\p{N}._/-]/gu,'-')
  await appendFile(path.join(to,'app/style.css'),`
html::after,dialog:modal::after{content:"${name}";position:fixed;z-index:2147483647;left:50%;bottom:0;transform:translateX(-50%);max-width:60vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:1px 7px;border-radius:5px 5px 0 0;background:#b3261e;color:#fff;font:600 9px/1.3 system-ui,sans-serif;pointer-events:none}
`)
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
    d1_databases:[{binding:'AJUSTES',database_name:account.banco || 'cifras-note',database_id:account.d1}]}
}
// O domínio próprio foi ligado ao Worker no painel e abre o mesmo site.
const DOMAIN='https://cifrasnote.leonamnagel.com.br'
// As cifras são de terceiros. Sem o login na frente de todos os endereços, nada sobe.
export async function guarded(account,ask=fetch){
  for(const address of account.qa?[account.endereco]:[account.endereco,DOMAIN])for(const file of ['/','/app/app.js','/cifras/teste.txt','/melodias/indice.json','/batidas/indice.json','/dados/ajustes.json']){
    const response=await ask(address+file,{redirect:'manual',headers:{'User-Agent':'cifras-note-publicar/1.0'}})
    const to=response.headers.get('Location')
    if(response.status!==302 || !to || new URL(to,address).origin!==account.equipe)return false
  }
  return true
}
const run=(args,cwd=cloud)=>new Promise((resolve,reject)=>spawn('npx',[...TOOL,...args],{cwd,stdio:'inherit'})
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

// A QA tem Worker, endereço, gravações, ajustes e login próprios. Um campo igual
// ao do site principal pararia aqui, antes de qualquer envio.
export function separate(qa,main,empty=false){
  for(const name of ['nome','endereco','kv','d1','banco','aud']){
    if(name==='aud' && empty && !qa.aud)continue
    if(!qa[name])throw Error('Falta "'+name+'" em nuvem/conta-qa.json. Nada foi enviado.')
    if(Object.values(main).includes(qa[name]) || name==='banco' && qa.banco==='cifras-note')throw Error('"'+name+'" da QA é do site principal. Nada foi enviado.')
  }
  if(!/^https:\/\/[a-z0-9.-]+$/.test(qa.endereco) || qa.endereco===DOMAIN)throw Error('Endereço da QA inválido. Nada foi enviado.')
  // Conta, equipe e conteúdo são os mesmos. O conteúdo daqui só é lido.
  return {...qa,conta:main.conta,equipe:main.equipe,conteudo:main.conteudo,qa:true}
}
async function publishQa(args){
  const empty=args.includes('--vazio'),[branch,...rest]=args.filter(a=>a!=='--qa' && a!=='--vazio')
  if(rest.length || branch?.startsWith('-'))throw Error('Use --qa, --qa ramo ou --qa --vazio. Nada foi enviado.')
  const git=async(...a)=>(await promisify(execFile)('git',a,{cwd:root})).stdout.trim()
  // Os dados da conta ficam só na pasta principal, fora do Git.
  const home=path.join(path.dirname(await git('rev-parse','--path-format=absolute','--git-common-dir')),'nuvem')
  const json=async name=>JSON.parse(await readFile(path.join(home,name),'utf8'))
  const account=separate(await json('conta-qa.json'),await json('conta.json'),empty)
  const work=await mkdtemp(path.join(tmpdir(),'cifras-qa-'))
  let content
  try{
    let from=root,label=branch
    if(branch){
      const commit=await git('rev-parse','--verify','--quiet','--end-of-options',branch+'^{commit}').catch(()=>{throw Error('Não achei o ramo '+branch+'. Nada foi enviado.')})
      from=path.join(work,'codigo')
      await mkdir(from)
      await git('archive','--format=tar','-o',path.join(work,'codigo.tar'),commit)
      await promisify(execFile)('tar',['-xf',path.join(work,'codigo.tar'),'-C',from])
    }else label=await git('branch','--show-current') || await git('rev-parse','--short','HEAD')
    await cp(path.join(from,'nuvem/worker.js'),path.join(work,'worker.js'))
    const setup=(empty,open=true)=>writeFile(path.join(work,'wrangler.json'),JSON.stringify({...config(account,empty),workers_dev:open},null,2)+'\n')
    await setup(empty)
    if(empty)return await run(['deploy'],work)
    if(!await guarded(account))throw Error('O login não está na frente de '+account.endereco+'. Nada foi enviado.')
    content=await loadContent(account)
    const count=await build(from,path.join(work,'site'),content,label)
    await run(['deploy'],work)
    if(!await guarded(account).catch(()=>false)){
      await setup(true,false)
      await run(['deploy'],work)
      throw Error('A QA ficou sem login e foi tirada do ar. Confira o Access de '+account.endereco+'.')
    }
    console.log('QA publicada em '+account.endereco+' com '+label+': '+count.cifras+' cifras e '+count.melodias+' melodias.')
  }finally{
    await rm(work,{recursive:true,force:true})
    if(content)await rm(content,{recursive:true,force:true})
  }
}

async function main(flags){
  if(flags.includes('--qa'))return publishQa(flags)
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
