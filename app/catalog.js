import {songs as guides} from './songs.js'
import {repertorio} from './repertorio.js'
import {alternatives} from './alternatives.js'
import {formas} from './formas.js'
import {playable} from './parser.js'

export const songId=s=>s.id || s.slug
export const fileFor=path=>'./cifras/'+path.replaceAll('/','--')+'.txt'
export const catalog=[...guides,...repertorio]
export function read(key,fallback){
  try{return JSON.parse(localStorage.getItem('cifras:'+key)) ?? fallback}
  catch{return fallback}
}
export function write(key,value){
  try{localStorage.setItem('cifras:'+key,JSON.stringify(value));return true}
  catch{return false}
}

export function imported(item){
  const sections=playable(item.raw)
  if(!sections.some(s=>s.lines.length || s.chords))throw new Error('Cifra vazia')
  const {id,name,artist,key,loop,version,raw,slug}=item
  return {id,name,artist,key,loop,version,raw,slug,sections}
}
// Na nuvem, todas as cifras vêm num pacote só, em vez de um pedido para cada.
// O endereço dele muda com o conteúdo. No servidor local não há pacote.
export const packUrl=typeof document==='undefined'?null:document.querySelector('meta[name=pacote]')?.content
let packing=null,texts=null
function pack(){
  if(!packUrl)return Promise.resolve(null)
  return packing??=fetch(packUrl).then(r=>r.ok?r.json():null).then(data=>texts=data,()=>null)
    .then(data=>{if(!data)packing=null;return data})
}
async function single(url){
  try{
    const response=await fetch(url,{signal:AbortSignal.timeout?.(8000)})
    if(response.ok && !response.headers.get('content-type')?.includes('html'))return await response.text()
  }catch{}
}
async function load(item,path,meta){
  const url=fileFor(path),name=url.split('/').pop()
  try{
    const raw=texts?.[name] ?? await single(url) ?? (await pack())?.[name]
    if(!raw || raw.includes('�'))return
    const sections=playable(raw)
    if(!sections.some(s=>s.chords || s.lines.some(l=>/\[[A-G]/.test(l))))return
    return {...item,...meta,raw,sections,loop:'',file:url,grips:formas[path]}
  }catch{return}
}
export async function loadItem(item){
  const primary=await load(item,item.slug,{variant:'main',label:'Principal'})
  const guide=item.sections?{...item,variant:'guide',label:'Guia curto'}:null
  const variants=[primary,guide].filter(Boolean)
  if(!variants.length)return
  return {...variants[0],variants}
}
// Música pedida pelo endereço, como em ?musica=artista/nome. Maiúsculas,
// espaços e barras sobrando não atrapalham, e só o nome serve quando uma
// única música tem esse nome. Uma que não existe aqui não vale, e o app abre
// onde a pessoa parou.
export function asked(search,library=read('library',[])){
  const typed=new URLSearchParams(search).get('musica')
  if(!typed)return null
  const own=Array.isArray(library)?library.map(item=>item?.id).filter(id=>typeof id==='string'):[]
  const ids=[...own,...catalog.map(songId)]
  if(ids.includes(typed))return typed
  const id=typed.trim().toLowerCase().replace(/\s+/g,'-').replace(/^\/+|\/+$/g,'')
  if(ids.includes(id))return id
  const named=id.includes('/')?[]:ids.filter(other=>other.toLowerCase().endsWith('/'+id))
  return named.length===1?named[0]:null
}
export async function startCatalog(session){
  const saved=[]
  const library=read('library',[])
  for(const item of Array.isArray(library)?library:[]){
    try{
      const local=item.raw?imported(item):item
      if(!local.sections?.length)continue
      const version={...local,variant:'local',label:'Importada'}
      saved.push({...version,variants:[version]})
    }catch{console.warn('Importação preservada, formato inválido')}
  }
  let first=catalog.find(item=>item.slug===session.id) || catalog[0]
  const initial=saved.find(s=>s.id===session.id)
  let loaded=await loadItem(first)
  if(!loaded){
    first=catalog[0]
    loaded=await loadItem(first)
  }
  return {saved,first,initial,loaded}
}
export async function loadExtras(item){
  const entries=Object.entries(alternatives).filter(([path])=>path.startsWith(item.slug+'/'))
  const simple=entries.filter(([,meta])=>!meta.label)
  const extra=await Promise.all(entries.map(([path,meta],i)=>load(item,path,{
    shape:null,capo:0,tuning:0,specialTuning:null,label:'Simplificada'+(simple.length>1?' '+(i+1):''),
    url:'https://www.cifraclub.com.br/'+path.replace('/simplificada--','/')+'.html',...meta,variant:path.split('/').pop()
  })))
  for(const version of extra)if(version){
    delete version.variants
    item.variants.push(version)
  }
}
export async function fillCatalog(songs,first,update){
  const rest=catalog.filter(item=>item!==first)
  // Com o pacote, nada mais espera a rede. Devolva a vez à tela a cada fatia.
  const packed=!!await pack()
  let since=performance.now()
  const breathe=async()=>{
    if(!packed || performance.now()-since<10)return
    await (globalThis.scheduler?.yield?.() ?? new Promise(resolve=>setTimeout(resolve)))
    since=performance.now()
  }
  for(let i=0;i<rest.length;i+=5){
    const batch=await Promise.all(rest.slice(i,i+5).map(loadItem))
    songs.push(...batch.filter(Boolean))
    if(i%(packed?200:20)===0)update()
    await breathe()
  }
  // Todas as músicas já estão na lista. Faltam só as outras versões.
  update(true)
  for(let i=0;i<songs.length;i+=5){
    await breathe()
    await Promise.all(songs.slice(i,i+5).filter(s=>!s.id && s.slug!==first.slug).map(loadExtras))
  }
  update()
}
