// Escolhe a versão karaokê de cada música no YouTube e monta app/karaokes.js.
//   node ferramentas/karaokes.mjs           procura as que faltam e monta
//   node ferramentas/karaokes.mjs --montar  só monta com o que já foi procurado
//   node ferramentas/karaokes.mjs --de-novo procura todas outra vez
// O que foi achado, com visualizações e críticas, fica em karaokes/busca.json.
import {mkdir,readFile,rename,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'

const root=new URL('../',import.meta.url),store=new URL('karaokes/busca.json',root),target=new URL('app/karaokes.js',root)
const YT='https://www.youtube.com'
const headers={'accept-language':'pt-BR','content-type':'application/json'}
// Estes não deixam o vídeo tocar fora do YouTube. Viram só um atalho.
const outside=[[/^karafun/i,'KaraFun'],[/^sing king/i,'Sing King']]
// Canais dedicados a karaokê, com som e letra bem feitos.
const liked=/^(zoom karaoke|party tyme|easy karaoke|cc karaoke|clubinho do karaok|karaok. club|prime karaok|jj karaok|alysson pe.a|karaok. show oficial|stingray karaoke)/i
// Música pouco conhecida tem poucas visualizações até em canal bom.
export const enough=video=>video.vistas>=(liked.test(video.canal)?1000:10000)

const flat=text=>String(text).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/&/g,' e ').replace(/['’´`]/g,'').replace(/[^a-z0-9]+/g,' ').trim()
const common=new Set(['banda','with','para','grupo','trio','dupla','the','and'])
// Outro tom, outro ritmo, outra voz ou mais de uma música: não serve.
const odd=/\b(female|male|feminin[oa]|femenin[oa]|masculin[oa]|(higher|lower|high|low) key|step|semitons?|meio tom|tom (alto|baixo|acima|abaixo)|mais (alto|baixo)|mashup|mix|medley|pot ?pourri|ao vivo|live|seresta|forro|forrozin|xote|piseiro|sertanej[oa]|com voz|voz do cantor|piano|ukulele|8 bit|parodia|versao (mariana|acustica)|remix|nightcore|slowed|reaction|tutorial|como)\b/g
const seconds=text=>String(text || '').split(':').reduce((all,n)=>all*60+Number(n),0)

export function fits(song,video){
  const title=flat(video.titulo),artist=flat(song.artist || ''),whole=flat(song.name.replace(/\(.*?\)/g,'')) || flat(song.name)
  // Em "Natiruts Reggae Power", o artista já vem no nome.
  const name=whole.startsWith(artist+' ')?whole.slice(artist.length+1):whole
  if(!name || !/karao|videok/.test(flat(video.titulo+' '+video.canal)))return false
  if(!(' '+title+' ').includes(' '+name+' '))return false
  const words=artist.split(' ').filter(w=>w.length>2 && !common.has(w))
  // O nome da música pode ter as mesmas palavras do artista: tire antes.
  const rest=title.replace(name,' ')
  if(artist && !(words.length?words:[artist]).some(w=>(' '+rest+' ').includes(' '+w+' ')))return false
  if((title.match(odd) || []).some(word=>!name.includes(word) && !artist.includes(word)))return false
  return video.segundos>=100 && video.segundos<=600
}
// Dez vezes mais visualizações valem um ponto. Um canal bom vale outro.
export const score=video=>Math.log10(Math.max(1,video.vistas))+(liked.test(video.canal)?1:0)-(/violao|acoustic|acustico/.test(flat(video.titulo+' '+video.canal))?1:0)

// Reclamação do karaokê, e não da vida ou da dificuldade da música.
const complaint=/(tom|letra|tempo|ritmo|nota|melodia|base|sincronia)s? (est[aá]|t[aá]|[eé]|ficou|completamente|totalmente|toda|todo|muito|bem)? ?(errad|ruim|horr|p[eé]ssim|atrasad|adiantad|desafinad)|fora d[eo] (tom|tempo|ritmo|sincronia)|desafinad|dessincroniz|p[eé]ssim[oa]|horr[ií]vel|que (lixo|bosta|merda)|karaok[eê] (muito )?ruim|n[aã]o (gostei|presta)|(wrong|incorrect|bad) (key|lyrics|words|timing|tempo|notes|chords)|(lyrics|timing|words|key|tempo) (are|is|were|was) (all |so |totally |completely )?(wrong|off|incorrect|bad)|out of (sync|key|tune|time)|off[- ]key|(terrible|horrible|awful|worst|crappy) (karaoke|version|quality|sound|track|instrumental|backing)|this (sucks|is (terrible|awful|horrible|trash|garbage))/i
export const critical=comments=>comments.filter(text=>complaint.test(text))
export const disliked=video=>video.criticas.length>1 && video.criticas.length>=video.comentarios*.1

function walk(node,visit){
  if(!node || typeof node!=='object')return
  visit(node)
  for(const child of Object.values(node))walk(child,visit)
}
class Refused extends Error{}
async function ask(address,options={}){
  for(let i=0,offline=0;;i++){
    let response
    try{
      response=await fetch(address,{headers,signal:AbortSignal.timeout(20000),...options})
      if(response.ok)return await response.text()
    }catch(error){
      // Sem internet: espere voltar, por até dez minutos.
      if(++offline>20)throw new Refused('Sem conexão com o YouTube ('+(error.cause?.code || error.message)+'). Rode de novo mais tarde.')
      await new Promise(r=>setTimeout(r,30000))
      i=-1
      continue
    }
    // Limite de pedidos: pare tudo, sem insistir.
    if(response && [403,429].includes(response.status))throw new Refused('O YouTube respondeu '+response.status+'. Rode de novo mais tarde.')
    if(i>1)throw Error('O YouTube respondeu '+response?.status)
    await new Promise(r=>setTimeout(r,1500*(i+1)))
  }
}
function data(html,name){
  const found=html.match(new RegExp(name+'\\s*=\\s*(\\{.*?\\});(?:var|<\\/script>)','s'))
  if(!found)throw Error('A página do YouTube veio sem os dados de sempre ('+name+').')
  return JSON.parse(found[1])
}
async function search(song){
  const html=await ask(YT+'/results?hl=pt&gl=BR&search_query='+encodeURIComponent(['karaoke',song.artist,song.name].filter(Boolean).join(' ')))
  const list=[]
  walk(data(html,'var ytInitialData'),({videoRenderer:v})=>{
    if(v)list.push({id:v.videoId,titulo:v.title?.runs?.map(r=>r.text).join('') || '',canal:(v.ownerText?.runs?.[0].text || '').trim(),
      vistas:Number((v.viewCountText?.simpleText || '').replace(/\D/g,'')),segundos:seconds(v.lengthText?.simpleText)})
  })
  return [...new Map(list.map(v=>[v.id,v])).values()]
}
// Se toca aqui, e o que dizem os primeiros comentários.
async function inspect(video){
  const html=await ask(YT+'/watch?hl=pt&gl=BR&v='+video.id)
  const {playabilityStatus:play}=data(html,'ytInitialPlayerResponse')
  const result={...video,toca:play?.status==='OK' && play.playableInEmbed===true,comentarios:0,criticas:[]}
  if(!result.toca)return result
  let token
  walk(data(html,'var ytInitialData'),({itemSectionRenderer:s})=>{
    if(s?.sectionIdentifier==='comment-item-section')token=JSON.stringify(s).match(/"token":"([^"]+)"/)?.[1]
  })
  const clientVersion=html.match(/"INNERTUBE_CLIENT_VERSION":"([^"]+)"/)?.[1]
  if(!token || !clientVersion)return result
  const answer=JSON.parse(await ask(YT+'/youtubei/v1/next?prettyPrint=false',{method:'POST',
    body:JSON.stringify({context:{client:{clientName:'WEB',clientVersion,hl:'pt',gl:'BR'}},continuation:token})}))
  const comments=[]
  walk(answer,({commentEntityPayload:c})=>{if(c)comments.push(c.properties?.content?.content || '')})
  return {...result,comentarios:comments.length,criticas:critical(comments).map(t=>t.slice(0,200))}
}
export async function choose(song,found,look=inspect){
  const good=found.filter(v=>fits(song,v) && enough(v)).sort((a,b)=>score(b)-score(a))
  const name=v=>outside.find(([test])=>test.test(v.canal))?.[1]
  const away=outside.map(([,channel])=>good.find(v=>name(v)===channel)).find(Boolean)
  const seen=[]
  let pick=null
  for(const video of good.filter(v=>!name(v)).slice(0,4)){
    const checked=await look(video)
    seen.push(checked)
    if(checked.toca && !disliked(checked)){pick=checked;break}
  }
  return {escolha:pick,fora:away?{...away,canal:name(away)}:null,recusados:seen.filter(v=>v!==pick)}
}

async function save(url,text){
  const part=new URL(url.href+'.parte')
  await writeFile(part,text)
  await rename(part,url)
}
async function main(){
  const {catalog}=await import('../app/catalog.js')
  const songs=[...new Map(catalog.filter(s=>s.slug).map(s=>[s.slug,s])).values()]
  await mkdir(new URL('.',store),{recursive:true})
  const known=process.argv.includes('--de-novo')?{}:await readFile(store,'utf8').then(JSON.parse,e=>{if(e.code==='ENOENT')return {};throw e})
  const queue=process.argv.includes('--montar')?[]:songs.filter(s=>!known[s.slug]),total=queue.length
  console.log(songs.length+' músicas, '+total+' para procurar')
  let stop=null,done=0,bad=0
  const again=new Set()
  const failed=[]
  const keep=()=>save(store,JSON.stringify(known,null,1)+'\n')
  // Uma de cada vez e com pausa: mais rápido que isso, o YouTube limita.
  while(queue.length && !stop){
    const song=queue.shift()
    try{
      known[song.slug]=await choose(song,await search(song))
      bad=0
      if(++done%25===0){
        console.log(done+'/'+total)
        await keep()
      }
    }catch(error){
      if(error instanceof Refused)stop=error
      // Uma página estranha pode ser soluço. Várias seguidas são recusa.
      else if(++bad>5)stop=error
      else if(again.has(song))failed.push(song.slug+': '+error.message)
      else{again.add(song);queue.push(song)}
    }
    await new Promise(r=>setTimeout(r,1000))
  }
  if(total)await keep()
  const lines=songs.flatMap(({slug})=>{
    const {escolha,fora}=known[slug] || {}
    if(!escolha && !fora)return []
    return ['  '+JSON.stringify(slug)+':'+JSON.stringify({...(escolha && {id:escolha.id}),...(fora && {fora:fora.id,canal:fora.canal})})+',']
  })
  await save(target,'// Montado por ferramentas/karaokes.mjs. `id` toca aqui. `fora` só abre no YouTube,\n// porque o canal não deixa o vídeo tocar em outro site.\nexport const karaokes={\n'+lines.join('\n')+'\n}\n')
  const found=songs.map(s=>known[s.slug]).filter(Boolean)
  console.log(found.filter(k=>k.escolha).length+' tocam aqui, '+found.filter(k=>!k.escolha && k.fora).length+' só no YouTube, '+found.filter(k=>!k.escolha && !k.fora).length+' sem karaokê bom.')
  if(failed.length)console.log(failed.length+' falharam:\n  '+failed.join('\n  '))
  if(stop)throw stop
}
if(process.argv[1]===fileURLToPath(import.meta.url))main().catch(error=>{console.error(error.message);process.exitCode=1})
