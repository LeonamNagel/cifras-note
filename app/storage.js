import {imported} from './catalog.js'
import {validPlays} from './tocadas.js'
const $=s=>document.querySelector(s)
const validId=id=>typeof id==='string' && /^[\w/-]+$/.test(id)
const record=v=>!!v && typeof v==='object' && !Array.isArray(v)
const ids=list=>Array.isArray(list)&&list.every(validId)
const strings=obj=>record(obj)&&Object.values(obj).every(x=>typeof x==='string')
function valid(name,v){
  if(['favorites','recent','queue'].includes(name))return ids(v)
  if(name==='library')return Array.isArray(v)&&v.every(item=>record(item)&&validId(item.id)&&
    ['name','artist','loop','raw','version','slug','key'].every(k=>item[k]==null||typeof item[k]==='string')&&item.name&&imported(item))
  if(name==='history')return validPlays(v)
  if(name==='sets')return Array.isArray(v)&&v.every(x=>record(x)&&typeof x.name==='string'&&ids(x.ids))
  if(name==='tags')return record(v)&&Object.entries(v).every(([k,t])=>validId(k)&&record(t)&&Object.values(t).every(x=>['number','string'].includes(typeof x)))
  if(name==='session')return record(v)&&validId(v.id)&&/^\d+-\d+(?:-\d+)?$/.test(v.position)
  if(name==='distanceSize')return Number.isFinite(v)
  if(name.startsWith('piano:'))return Number.isInteger(v)
  if(name==='pianoMode')return ['melody','both','harmony'].includes(v)
  if(name==='theme')return ['light','dark'].includes(v)
  if(name.startsWith('font:'))return Number.isFinite(v)
  if(name.startsWith('version:'))return typeof v==='string'
  if(name.startsWith('tone:'))return record(v)&&Number.isInteger(v.shift)&&Number.isInteger(v.capo)
  if(name.startsWith('practice:'))return record(v)&&strings(v.notes)&&record(v.hard)&&Array.isArray(v.chords)&&v.chords.every(x=>typeof x==='string')
  return ['anticipate','easyCapo','localVoice','historyOn'].includes(name)&&typeof v==='boolean'
}
export function restore(data,storage){
  if(data?.format!=='cifras-note-1'||!record(data.entries))throw Error('Backup inválido.')
  const entries=Object.entries(data.entries)
  const old=new Map()
  for(const [key,value] of entries){
    if(!key.startsWith('cifras:')||!valid(key.slice(7),value))throw Error('Campo inválido no backup: '+key)
    old.set(key,storage.getItem(key))
  }
  try{
    for(const [key,v] of entries){
      const saved=JSON.parse(old.get(key))
      let merged=v
      if(Array.isArray(saved)&&Array.isArray(v)){
        const id=x=>x.id || x.name || x
        const keys=new Set(saved.map(id))
        merged=[...saved,...v.filter(x=>!keys.has(id(x)))]
      }else if(record(v)&&record(saved))merged={...v,...saved}
      else if(saved!==null)continue
      storage.setItem(key,JSON.stringify(merged))
    }
  }catch(error){
    for(const [key,value] of old)if(value===null)storage.removeItem(key)
    for(const [key,value] of old)if(value!==null)storage.setItem(key,value)
    throw error
  }
}
export function setupStorage(toast){
  const registration='serviceWorker' in navigator?navigator.serviceWorker.register('./sw.js').catch(()=>null):null
  function download(setsOnly){
    try{
      const entries={}
      for(const k of Object.keys(localStorage))if(setsOnly?['cifras:sets','cifras:queue'].includes(k):k.startsWith('cifras:'))entries[k]=JSON.parse(localStorage.getItem(k))
      const a=document.createElement('a')
      a.href=URL.createObjectURL(new Blob([JSON.stringify({format:'cifras-note-1',entries})],{type:'application/json'}))
      a.download=(setsOnly?'repertorios-':'cifras-note-')+new Date().toISOString().slice(0,10)+'.json'
      a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),5000)
    }catch{toast('Não foi possível criar o backup.')}
  }
  $('#backup').onclick=()=>download(false)
  $('#exportSets').onclick=()=>download(true)
  $('#restore').onclick=()=>$('#restoreFile').click()
  $('#restoreFile').onchange=async e=>{
    const file=e.target.files[0]
    if(!file)return
    e.target.value=''
    try{
      if(file.size>16000000)throw Error()
      const data=JSON.parse(await file.text())
      if(!confirm('Adicionar o backup e manter os dados atuais em caso de conflito?'))return
      restore(data,localStorage)
      location.reload()
    }catch{alert('Não foi possível restaurar. Confira o arquivo e o espaço disponível.')}
  }
  return {async prepare(songs){
    const status=$('#offlineStatus')
    const files=songs.flatMap(s=>s.variants || []).filter(s=>s.file)
    try{
      const reg=await registration
      if(!reg)throw Error()
      const worker=reg.installing
      if(worker)await new Promise((resolve,reject)=>{
        worker.onstatechange=()=>{
          if(worker.state==='activated'||worker.state==='installed')resolve()
          if(worker.state==='redundant')reject()
        }
      })
      await navigator.serviceWorker.ready
      const cache=await caches.open('cifras-txt-v1')
      for(const f of files)await cache.put(f.file,new Response(f.raw,{headers:{'Content-Type':'text/plain; charset=utf-8'}}))
      status.textContent='Disponível offline · '+files.length+' cifras e versões neste aparelho. Voz depende do navegador.'
      status.dataset.ready='true'
    }catch{status.textContent='Modo offline indisponível. Abra por HTTPS ou localhost e confira o espaço livre.'}
  }}
}
