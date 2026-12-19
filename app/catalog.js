import {songs as guides} from './songs.js'
import {repertorio} from './repertorio.js'
import {alternatives} from './alternatives.js'
import {playable} from './parser.js'

export const songId=s=>s.id || s.slug
export const fileFor=path=>'./cifras/'+path.replaceAll('/','--')+'.txt'
const catalog=[...guides,...repertorio]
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
async function load(item,path,meta){
  const url=fileFor(path)
  try{
    const response=await fetch(url,{signal:AbortSignal.timeout?.(8000)})
    if(!response.ok || response.headers.get('content-type')?.includes('html'))return
    const raw=await response.text()
    if(!raw || raw.includes('�'))return
    const sections=playable(raw)
    if(!sections.some(s=>s.chords || s.lines.some(l=>/\[[A-G]/.test(l))))return
    return {...item,...meta,raw,sections,loop:'',file:url}
  }catch{return}
}
export async function loadItem(item){
  const primary=await load(item,item.slug,{variant:'main',label:'Principal'})
  const guide=item.sections?{...item,variant:'guide',label:'Guia curto'}:null
  const variants=[primary,guide].filter(Boolean)
  if(!variants.length)return
  return {...variants[0],variants}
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
  const extra=await Promise.all(entries.map(([path,meta],i)=>load(item,path,{
    shape:null,capo:0,tuning:0,specialTuning:null,...meta,variant:path.split('/').pop(),label:'Simplificada'+(entries.length>1?' '+(i+1):''),
    url:'https://www.cifraclub.com.br/'+path.replace('/simplificada--','/')+'.html'
  })))
  for(const version of extra)if(version){
    delete version.variants
    item.variants.push(version)
  }
}
export async function fillCatalog(songs,first,update){
  const rest=catalog.filter(item=>item!==first)
  for(let i=0;i<rest.length;i+=5){
    const batch=await Promise.all(rest.slice(i,i+5).map(loadItem))
    songs.push(...batch.filter(Boolean))
    if(i%20===0)update()
  }
  update()
  for(let i=0;i<songs.length;i+=5){
    await Promise.all(songs.slice(i,i+5).filter(s=>!s.id && s.slug!==first.slug).map(loadExtras))
  }
  update()
}
