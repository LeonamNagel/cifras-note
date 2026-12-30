import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFile,mkdtemp,mkdir,writeFile,readdir,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
import worker from '../nuvem/worker.js'
import {createSync} from '../app/nuvem.js'
import {build,guarded,config,recording,gather,spread,shrunk,separate} from '../ferramentas/publicar.mjs'

const team='https://equipe.cloudflareaccess.com', site='https://cifras.exemplo.workers.dev', AUD='abc'
const rsa={name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'}
const pair=await crypto.subtle.generateKey(rsa,true,['sign','verify'])
const other=await crypto.subtle.generateKey(rsa,true,['sign','verify'])
const jwk={...await crypto.subtle.exportKey('jwk',pair.publicKey),kid:'k1'}
globalThis.fetch=async url=>{
  assert.equal(url,team+'/cdn-cgi/access/certs')
  return Response.json({keys:[jwk]})
}
const b64=data=>Buffer.from(data).toString('base64url')
async function token(claims={},{key=pair.privateKey,alg='RS256',kid='k1'}={}){
  const now=Date.now()/1000
  const text=b64(JSON.stringify({alg,kid}))+'.'+b64(JSON.stringify({iss:team,aud:[AUD],exp:now+60,nbf:now-1,email:'Ana@exemplo.com',...claims}))
  return text+'.'+b64(await crypto.subtle.sign(rsa.name,key,Buffer.from(text)))
}
const schema=await readFile(new URL('../nuvem/banco.sql',import.meta.url),'utf8')
function setup(){
  const db=new DatabaseSync(':memory:'),takes=new Map()
  db.exec(schema)
  const env={EQUIPE:team,AUD,
    AJUSTES:{prepare:sql=>({bind:(...values)=>{
      const named=Object.fromEntries(values.map((v,i)=>['?'+(i+1),v]))
      return {all:async()=>({results:db.prepare(sql).all(named)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(named).changes)}})}
    }})},
    GRAVACOES:{getWithMetadata:async k=>({value:takes.has(k)?new Response(takes.get(k).text).body:null}),
      put:async(k,body,{metadata})=>{takes.set(k,{text:await new Response(body).text(),metadata})}}}
  const call=async(file,{method='GET',body,jwt,origin=site,headers={}}={})=>worker.fetch(new Request(site+file,{method,body,headers:{
    ...(jwt===null?{}:{'Cf-Access-Jwt-Assertion':jwt || await token()}),
    ...(method==='POST'?{Origin:origin,'Content-Type':'application/json','Content-Length':String(body.length)}:{}),...headers}}),env)
  return {env,takes,call}
}
const settings='/dados/ajustes.json', change=(changes,quem='ana@exemplo.com')=>JSON.stringify({format:'cifras-note-nuvem-1',quem,changes})

test('sem login válido, nada responde',async()=>{
  const {call}=setup(),past=Date.now()/1000-10
  assert.equal((await call(settings,{jwt:null})).status,403)
  for(const jwt of ['x','a.b.c',await token({aud:['outro']}),await token({iss:'https://falso.com'}),await token({exp:past}),await token({exp:undefined}),
    await token({email:''}),await token({},{key:other.privateKey}),await token({},{alg:'none'}),await token({},{kid:'k9'})])
    assert.equal((await call(settings,{jwt})).status,403)
  assert.equal((await call(settings)).status,200)
})
test('ajustes ficam separados por pessoa e só a chave enviada muda',async()=>{
  const {call}=setup(),bia=await token({email:'bia@exemplo.com'})
  const read=async jwt=>(await (await call(settings,{jwt})).json()).entries
  assert.equal((await call(settings,{method:'POST',body:change({'cifras:a':'1','cifras:b':'2'})})).status,204)
  assert.equal((await call(settings,{method:'POST',body:change({'cifras:a':'9'},'bia@exemplo.com'),jwt:bia})).status,204)
  assert.equal((await call(settings,{method:'POST',body:change({'cifras:b':null})})).status,204)
  assert.deepEqual(await read(),{'cifras:a':'1','cifras:b':null})
  assert.deepEqual(await read(bia),{'cifras:a':'9'})
})
test('recusa outra origem, formato errado e chave de fora',async()=>{
  const {call}=setup(),post=(body,extra)=>call(settings,{method:'POST',body,...extra}).then(r=>r.status)
  assert.equal(await post(change({'cifras:a':'1'}),{origin:'https://outro.com'}),403)
  for(const body of ['{','[]','{}',change({x:'1'}),change({'cifras:a':1}),change([])])assert.equal(await post(body),400)
  assert.equal(await post(change({'cifras:a':'x'.repeat(2e6)})),413)
  assert.equal(await post(change({'cifras:a':'1'},'bia@exemplo.com')),409)
  const codes=[]
  for(let i=0;i<9;i++)codes.push(await post(change({['cifras:n'+i]:'x'.repeat(1.8e6)})))
  assert.deepEqual(codes,[204,204,204,204,204,204,413,413,413])
  assert.equal((await call('/originais/x.txt')).status,404)
})
test('guarda a gravação uma vez só e com o nome certo',async()=>{
  const {call,takes}=setup(),file='/gravacoes/roda-2026-12-20T14-26-07--banda--musica.json'
  const post=(name,extra)=>call(name,{method:'POST',body:'{"som":null}',...extra}).then(r=>r.status)
  assert.equal(await post(file),201)
  assert.equal(await post(file),409)
  assert.equal(takes.get(file.slice(11)).metadata.quem,'ana@exemplo.com')
  assert.equal(await post('/gravacoes/../x.json'),404)
  assert.equal(await post('/gravacoes/roda-2026-12-20T14-26-08.json',{headers:{'Content-Length':'30000000'}}),413)
  assert.equal((await call(file)).status,405)
  const codes=[]
  for(let i=10;i<32;i++)codes.push(await post('/gravacoes/roda-2026-12-21T14-26-'+i+'.json'))
  assert.equal(codes.filter(c=>c===201).length,19)
  assert.equal(codes.at(-1),413)
})

function browser(server){
  const data=new Map()
  const storage={get length(){return data.size},key:i=>[...data.keys()][i],getItem:k=>data.get(k) ?? null,setItem:(k,v)=>{data.set(k,String(v))},removeItem:k=>{data.delete(k)}}
  const net={on:true,hook:null,restarts:0,hurry:50}
  const sync=createSync({storage,restart:()=>net.restarts++,hurry:net.hurry,ask:async(file,options={})=>{
    if(!net.on)throw Error('sem rede')
    const response=await server.call(file,{method:options.method,body:options.body,jwt:net.jwt})
    await net.hook?.()
    return response
  }})
  return {storage,sync,net,set(k,v){v===null?storage.removeItem(k):storage.setItem(k,v);sync.mark(k)}}
}
test('dois aparelhos abertos juntos não apagam um o do outro',async()=>{
  const server=setup(),phone=browser(server),laptop=browser(server)
  phone.storage.setItem('cifras:theme','"dark"')
  await phone.sync.bring();await phone.sync.send()
  await laptop.sync.bring()
  assert.equal(laptop.storage.getItem('cifras:theme'),'"dark"')
  phone.set('cifras:favorites','["a"]');laptop.set('cifras:tone:b','{}')
  await phone.sync.send();await laptop.sync.send()
  phone.set('cifras:theme',null);await phone.sync.send()
  for(const device of [phone,laptop]){
    await device.sync.bring()
    assert.equal(device.storage.getItem('cifras:favorites'),'["a"]')
    assert.equal(device.storage.getItem('cifras:tone:b'),'{}')
    assert.equal(device.storage.getItem('cifras:theme'),null)
    assert.equal(device.sync.pending(),false)
  }
})
test('sem rede, a mudança espera e vence a cópia antiga da nuvem',async()=>{
  const server=setup(),phone=browser(server)
  await phone.sync.bring()
  phone.set('cifras:a','1');await phone.sync.send()
  phone.net.on=false
  phone.set('cifras:a','2');await phone.sync.send()
  assert.equal(phone.sync.pending(),true)
  phone.net.on=true
  await phone.sync.bring()
  assert.equal(phone.storage.getItem('cifras:a'),'2')
  await phone.sync.send()
  assert.equal(phone.sync.pending(),false)
})
test('mudança feita durante o envio continua na lista',async()=>{
  const phone=browser(setup())
  await phone.sync.bring()
  phone.set('cifras:a','1')
  phone.net.hook=()=>{phone.net.hook=null;phone.set('cifras:a','2')}
  await phone.sync.send()
  assert.equal(phone.sync.pending(),true)
})
test('quem entra depois no mesmo aparelho não herda ajustes',async()=>{
  const phone=browser(setup())
  phone.set('cifras:a','1');await phone.sync.bring();await phone.sync.send()
  phone.net.jwt=await token({email:'bia@exemplo.com'})
  await phone.sync.bring()
  assert.equal(phone.storage.getItem('cifras:a'),null)
  assert.equal(phone.sync.pending(),false)
})

test('resposta atrasada para outra pessoa limpa e recomeça, sem misturar contas',async()=>{
  const server=setup(),phone=browser(server),bia=await token({email:'bia@exemplo.com'})
  await phone.sync.bring()
  phone.set('cifras:library','da Ana');await phone.sync.send()
  phone.net.jwt=bia
  phone.net.hook=()=>new Promise(r=>setTimeout(r,90))
  assert.equal(await phone.sync.bring(),false)
  phone.set('cifras:recent','da Ana');await phone.sync.send()
  await new Promise(r=>setTimeout(r,120))
  assert.ok(phone.net.restarts>=1)
  assert.equal(phone.storage.getItem('cifras:library'),null)
  assert.deepEqual((await (await server.call(settings,{jwt:bia})).json()).entries,{})
})
test('login vencido chama a entrada e rede lenta não segura a abertura',async()=>{
  const data=new Map([['nuvem:quem','ana@exemplo.com'],['cifras:a','1']])
  const storage={get length(){return data.size},key:i=>[...data.keys()][i],getItem:k=>data.get(k) ?? null,setItem:(k,v)=>{data.set(k,v)},removeItem:k=>{data.delete(k)}}
  let entered=0
  await createSync({storage,login:()=>entered++,ask:async()=>({type:'opaqueredirect',ok:false})}).bring()
  assert.equal(entered,1)
  let arrived=0
  const slow=createSync({storage,arrived:()=>arrived++,hurry:10,ask:()=>new Promise(r=>setTimeout(()=>r(Response.json({format:'cifras-note-nuvem-1',quem:'ana@exemplo.com',entries:{'cifras:a':'2'}})),40))})
  assert.equal(await slow.bring(),false)
  await new Promise(r=>setTimeout(r,60))
  // O que chega tarde não se perde. Senão, um aparelho sempre lento nunca receberia nada.
  assert.equal(storage.getItem('cifras:a'),'2')
  assert.equal(arrived,1)
  assert.equal(slow.pending(),false)
  // O que mudou aqui enquanto a resposta vinha continua valendo.
  const again=slow.bring()
  storage.setItem('cifras:a','3');slow.mark('cifras:a')
  await again
  await new Promise(r=>setTimeout(r,60))
  assert.equal(storage.getItem('cifras:a'),'3')
  assert.equal(slow.pending(),true)
  assert.equal((await setup().call('/entrar',{jwt:null})).headers.get('Location'),'/')
})

test('monta só o que o app lê',async()=>{
  const from=await mkdtemp(path.join(tmpdir(),'cifras-')),to=path.join(from,'saida')
  try{
    for(const name of ['app','imagens','cifras','melodias','originais','gravacoes','dados']){
      await mkdir(path.join(from,name))
      for(const file of ['a.txt','b.json','.oculto'])await writeFile(path.join(from,name,file),'x')
    }
    await writeFile(path.join(from,'index.html'),'<link rel="manifest">')
    await writeFile(path.join(from,'manifest.webmanifest'),'x')
    await writeFile(path.join(from,'sw.js'),"const version=''")
    assert.deepEqual(await build(from,to),{cifras:1,melodias:1})
    assert.deepEqual((await readdir(to)).sort(),['_headers','app','cifras','imagens','index.html','manifest.webmanifest','melodias','sw.js'])
    // As batidas entram quando existem, só com o índice.
    await mkdir(path.join(from,'batidas'))
    await writeFile(path.join(from,'batidas/indice.json'),'{"a--b":{"v":"x"}}')
    await writeFile(path.join(from,'batidas/a--b.json'),'{}')
    assert.deepEqual(await build(from,to),{cifras:1,melodias:1,batidas:1})
    assert.deepEqual(await readdir(path.join(to,'batidas')),['indice.json'])
    const html=await readFile(path.join(to,'index.html'),'utf8'),pack=html.match(/content="\.\/(cifras\/pacote-[0-9a-f]{16}\.json)"/)[1]
    assert.deepEqual(JSON.parse(await readFile(path.join(to,pack),'utf8')),{'a.txt':'x'})
    const stamp=async()=>(await readFile(path.join(to,'sw.js'),'utf8')).match(/version='([0-9a-f]{16})'/)[1]
    const before=await stamp()
    assert.match(await readFile(path.join(to,'_headers'),'utf8'),/default-src 'none'/)
    await build(from,to)
    assert.equal(await stamp(),before)
    await writeFile(path.join(from,'cifras','a.txt'),'mudou')
    await build(from,to)
    assert.notEqual(await stamp(),before)
    assert.deepEqual((await readdir(path.join(to,'app'))).sort(),['a.txt','b.json'])
    await rm(path.join(from,'cifras','a.txt'))
    await assert.rejects(build(from,to),/vazia/)
  }finally{await rm(from,{recursive:true})}
})
test('conteúdo guardado volta igual e recusa nome estranho',async()=>{
  const folder=await mkdtemp(path.join(tmpdir(),'cifras-'))
  try{
    const texts={'a--b.txt':'[C]Olá\n','c.txt':'é'}
    await spread(texts,path.join(folder,'cifras'),'.txt')
    assert.deepEqual(await gather(path.join(folder,'cifras'),'.txt'),texts)
    for(const name of ['../x.txt','a/b.txt','.oculto.txt','x.js'])await assert.rejects(spread({[name]:'x'},path.join(folder,'cifras'),'.txt'))
    assert.equal(shrunk(1000,1309),true)
    assert.equal(shrunk(1300,1309),false)
  }finally{await rm(folder,{recursive:true})}
})
test('só publica com o login na frente de tudo',async()=>{
  const account={endereco:site,equipe:team},gate=to=>new Response(null,{status:302,headers:{Location:to}})
  assert.equal(await guarded(account,async()=>gate(team+'/cdn-cgi/access/login/x')),true)
  assert.equal(await guarded(account,async()=>new Response('oi')),false)
  assert.equal(await guarded(account,async()=>gate('https://outro.com/')),false)
  assert.equal(await guarded(account,async url=>url.includes('/cifras/')?new Response('',{status:404}):gate(team)),false)
  assert.equal(await guarded(account,async url=>url.startsWith(site)?gate(team):new Response('oi')),false,'o domínio próprio também precisa do login')
  assert.equal(config({nome:'x'},true).assets,undefined)
  assert.equal(config({nome:'x'}).preview_urls,false)
  assert.equal(recording.test('../roda-2026-12-20T14-26-07.json'),false)
})
test('o modo offline guarda todos os módulos do app',async()=>{
  const worker=await readFile(new URL('../sw.js',import.meta.url),'utf8')
  for(const file of await readdir(new URL('../app/',import.meta.url)))if(file.endsWith('.js'))assert.ok(worker.includes("'app/"+file+"'"),file)
})

const principal={nome:'cifras-note',endereco:site,equipe:team,aud:'abc',conta:'c1',kv:'k1',d1:'d1',conteudo:'t1'}
const teste={nome:'cifras-note-qa',endereco:'https://cifras-qa.exemplo.workers.dev',aud:'qa',kv:'k2',d1:'d2',banco:'cifras-note-qa'}
test('a configuração do site principal não muda com a QA',()=>{
  assert.deepEqual(config(principal),{name:'cifras-note',main:'worker.js',compatibility_date:'2026-12-01',account_id:'c1',workers_dev:true,preview_urls:false,
    assets:{directory:'./site',run_worker_first:['/dados/*','/gravacoes/*']},vars:{EQUIPE:team,AUD:'abc'},
    kv_namespaces:[{binding:'GRAVACOES',id:'k1'}],d1_databases:[{binding:'AJUSTES',database_name:'cifras-note',database_id:'d1'}]})
})
test('a QA nunca usa um recurso do site principal',async()=>{
  const qa=separate(teste,principal),made=JSON.stringify(config(qa))
  for(const id of ['"k1"','"d1"','"t1"','"cifras-note"','"abc"'])assert.ok(!made.includes(id),id)
  assert.equal(config(qa).d1_databases[0].database_name,'cifras-note-qa')
  for(const name of ['nome','endereco','kv','d1','aud'])assert.throws(()=>separate({...teste,[name]:principal[name]},principal),/site principal/)
  assert.throws(()=>separate({...teste,kv:'t1'},principal),/site principal/)
  assert.throws(()=>separate({...teste,banco:'cifras-note'},principal),/site principal/)
  assert.throws(()=>separate({...teste,endereco:'https://cifrasnote.leonamnagel.com.br'},principal),/inválido/)
  for(const name of Object.keys(teste))assert.throws(()=>separate({...teste,[name]:''},principal),/Falta/)
  assert.equal(separate({...teste,aud:''},principal,true).aud,'')
  const asked=new Set(),gate=async url=>{asked.add(new URL(url).origin);return new Response(null,{status:302,headers:{Location:team}})}
  assert.equal(await guarded(qa,gate),true)
  assert.deepEqual([...asked],[teste.endereco])
  assert.equal(await guarded(qa,async()=>new Response('oi')),false)
})
test('o selo entra só na QA',async()=>{
  const root=path.dirname(path.dirname(new URL(import.meta.url).pathname)).replaceAll('%20',' ')
  const temp=await mkdtemp(path.join(tmpdir(),'cifras-'))
  try{
    for(const [name,file] of [['cifras','a.txt'],['melodias','b.json']]){await mkdir(path.join(temp,name));await writeFile(path.join(temp,name,file),'x')}
    const make=async label=>{
      const to=path.join(temp,'saida')
      await build(root,to,temp,label)
      return Promise.all(['app/style.css','index.html','manifest.webmanifest','app/app.js'].map(f=>readFile(path.join(to,f),'utf8')))
    }
    const plain=await make(),marked=await make('fix/a"}b')
    assert.equal(plain[0],await readFile(path.join(root,'app/style.css'),'utf8'))
    for(const text of plain)assert.ok(!/QA · |QA Cifras/.test(text))
    assert.ok(marked[0].includes('content:"QA · fix/a--b"'))
    assert.ok(marked[1].includes('<title>QA · Cifras Note</title>'))
    assert.equal(JSON.parse(marked[2]).short_name,'QA Cifras Note')
    assert.ok(marked[3].includes('QA Cifras Note'))
  }finally{await rm(temp,{recursive:true})}
})
