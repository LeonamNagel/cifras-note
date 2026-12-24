// Cifras Note na nuvem. Os arquivos do site saem direto do Cloudflare. Aqui só
// passam os ajustes de cada pessoa e as gravações da roda. O Cloudflare Access
// barra quem não está na lista. O Worker confere a assinatura de novo, porque
// é dela que sai o e-mail de quem pede.
const DADOS=1900000, SOM=25*1024*1024
// Limites por pessoa, para uma não ocupar o espaço de todas.
const TOTAL=12000000, CHAVES=5000, SOM_TOTAL=300*1024*1024, SOM_DIA=20
const reply=status=>new Response(null,{status,headers:{'Cache-Control':'no-store'}})
const bytes=text=>Uint8Array.from(atob(text.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))
const part=text=>JSON.parse(new TextDecoder().decode(bytes(text)))

let ring={team:'',until:0,keys:[]}
async function keysOf(team,kid){
  const known=()=>ring.team===team && ring.keys.find(k=>k.kid===kid)
  // A chave troca de tempos em tempos. Uma desconhecida pede nova busca, mas
  // não a cada pedido, para ninguém forçar buscas sem fim.
  if(!known() && (ring.team!==team || Date.now()>ring.until)){
    const response=await fetch(team+'/cdn-cgi/access/certs')
    if(!response.ok)return null
    ring={team,until:Date.now()+60000,keys:(await response.json()).keys || []}
  }
  return known() || null
}
export async function person(request,env){
  try{
    if(!env.EQUIPE || !env.AUD)return null
    const [head,body,signature]=request.headers.get('Cf-Access-Jwt-Assertion').split('.')
    const {alg,kid}=part(head)
    if(alg!=='RS256')return null
    const jwk=await keysOf(env.EQUIPE,kid)
    if(!jwk)return null
    const rsa={name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'}
    const key=await crypto.subtle.importKey('jwk',{kty:jwk.kty,n:jwk.n,e:jwk.e},rsa,false,['verify'])
    if(!await crypto.subtle.verify(rsa.name,key,bytes(signature),new TextEncoder().encode(head+'.'+body)))return null
    const data=part(body),now=Date.now()/1000
    if(data.iss!==env.EQUIPE || ![data.aud].flat().includes(env.AUD))return null
    if(!(data.exp>now) || data.nbf>now+60)return null
    return typeof data.email==='string' && data.email?data.email.toLowerCase():null
  }catch{return null}
}

async function read(env,email){
  const {results}=await env.AJUSTES.prepare('SELECT chave,valor FROM ajustes WHERE email=?1').bind(email).all()
  return Response.json({format:'cifras-note-nuvem-1',quem:email,entries:Object.fromEntries(results.map(r=>[r.chave,r.valor]))},
    {headers:{'Cache-Control':'no-store'}})
}
// Só chegam as chaves que mudaram. Assim, celular e notebook abertos juntos
// não apagam um o que o outro mudou. Valor nulo marca o que foi apagado.
async function write(request,env,email){
  if(!(Number(request.headers.get('Content-Length'))<=DADOS))return reply(413)
  const text=await request.text()
  if(new TextEncoder().encode(text).length>DADOS)return reply(413)
  let changes,owner
  try{
    const data=JSON.parse(text)
    owner=data.quem
    changes=data.format==='cifras-note-nuvem-1' && data.changes
  }catch{}
  if(!changes || typeof changes!=='object' || Array.isArray(changes))return reply(400)
  if(!Object.entries(changes).every(([k,v])=>k.startsWith('cifras:') && k.length<300 && (v===null || typeof v==='string')))return reply(400)
  // O aparelho ainda tem os ajustes de outra pessoa.
  if(owner!==email)return reply(409)
  const [used]=(await env.AJUSTES.prepare('SELECT count(*) AS n,coalesce(sum(length(chave)+length(valor)),0) AS t FROM ajustes WHERE email=?1').bind(email).all()).results
  if(used.t+text.length>TOTAL || used.n+Object.keys(changes).length>CHAVES)return reply(413)
  await env.AJUSTES.prepare(`INSERT INTO ajustes(email,chave,valor,quando)
    SELECT ?1,key,value,?3 FROM json_each(?2) WHERE true
    ON CONFLICT(email,chave) DO UPDATE SET valor=excluded.valor,quando=excluded.quando`).bind(email,JSON.stringify(changes),Date.now()).run()
  return reply(204)
}
async function record(request,env,email,name){
  const size=Number(request.headers.get('Content-Length'))
  if(!(size>0 && size<=SOM))return reply(413)
  const now=Date.now()
  const [used]=(await env.AJUSTES.prepare('SELECT coalesce(sum(tamanho),0) AS t,count(CASE WHEN quando>?2 THEN 1 END) AS n FROM gravacoes WHERE email=?1').bind(email,now-864e5).all()).results
  if(used.t+size>SOM_TOTAL || used.n>=SOM_DIA)return reply(413)
  // O banco reserva o nome de uma vez só. Dois envios iguais não se sobrescrevem.
  const {meta}=await env.AJUSTES.prepare('INSERT INTO gravacoes(nome,email,tamanho,quando) VALUES(?1,?2,?3,?4) ON CONFLICT DO NOTHING').bind(name,email,size,now).run()
  if(!meta.changes)return reply(409)
  try{await env.GRAVACOES.put(name,request.body,{metadata:{quem:email}})}
  catch{
    await env.AJUSTES.prepare('DELETE FROM gravacoes WHERE nome=?1').bind(name).run()
    return reply(500)
  }
  return reply(201)
}

export default {async fetch(request,env){
  const url=new URL(request.url)
  const take=url.pathname.match(/^\/gravacoes\/(roda-[\dT-]{10,25}(?:[a-z0-9-]{1,110})?\.json)$/)
  const settings=url.pathname==='/dados/ajustes.json'
  // O Access pede o login antes de chegar aqui. Depois dele, volta ao app.
  if(url.pathname==='/entrar')return new Response(null,{status:302,headers:{Location:'/','Cache-Control':'no-store'}})
  if(!take && !settings)return reply(404)
  const email=await person(request,env)
  if(!email)return reply(403)
  if(request.method==='GET' && settings)return read(env,email)
  if(request.method!=='POST')return reply(405)
  if(request.headers.get('Origin')!==url.origin)return reply(403)
  if(request.headers.get('Content-Type')!=='application/json')return reply(415)
  return settings?write(request,env,email):record(request,env,email,take[1])
}}
