import {imported,packUrl} from './catalog.js'
import {validPlays} from './tocadas.js'
import {validVideo} from './videos.js'
import {validWarmup} from './exercicios.js'
import {createSync,local} from './nuvem.js'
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
  if(name.startsWith('video:') || name.startsWith('karaoke:'))return validVideo(v)
  if(name==='warmup')return validWarmup(v)
  if(name==='pianoMode')return ['melody','both','harmony'].includes(v)
  if(name==='theme')return ['light','dark'].includes(v)
  if(name.startsWith('font:'))return Number.isFinite(v)
  if(name.startsWith('version:'))return typeof v==='string'
  if(name.startsWith('tone:'))return record(v)&&Number.isInteger(v.shift)&&Number.isInteger(v.capo)
  if(name.startsWith('practice:'))return record(v)&&strings(v.notes)&&record(v.hard)&&Array.isArray(v.chords)&&v.chords.every(x=>typeof x==='string')
  return ['anticipate','easyCapo','localVoice','historyOn','shuffle'].includes(name)&&typeof v==='boolean'
}
// Cópia em disco, em dados/ajustes.json, feita pelo servidor local. O navegador
// pode apagar o que guarda, e abrir por outro endereço começa vazio. Na
// abertura, o disco completa e atualiza o navegador. Depois, cada mudança vai
// para o disco. Os testes automáticos não tocam no arquivo de verdade.
const disk='dados/ajustes.json', changed='disco:alterado'
const syncing=typeof document!=='undefined' && typeof location!=='undefined' && /^https?:$/.test(location.protocol) && !navigator.webdriver
let pending=null,ready=false
function snapshot(){
  const entries={}
  for(const k of Object.keys(localStorage))if(k.startsWith('cifras:'))entries[k]=localStorage.getItem(k)
  return JSON.stringify({format:'cifras-note-disco-1',saved:Date.now(),entries})
}
function send(now=false){
  // Sem ter lido o disco, enviar apagaria o que só existe lá.
  if(!ready)return
  clearTimeout(pending)
  const go=()=>{
    pending=null
    const body=snapshot()
    fetch(disk,{method:'POST',headers:{'Content-Type':'application/json'},body,keepalive:body.length<60000}).catch(()=>{})
  }
  if(now)go()
  else pending=setTimeout(go,600)
}
async function bring(){
  try{
    const response=await fetch(disk,{cache:'no-store',signal:AbortSignal.timeout?.(1500)})
    if(response.status===404){ready=true;return send()}
    if(!response.ok)return
    const data=await response.json()
    if(data?.format!=='cifras-note-disco-1' || !record(data.entries))return
    ready=true
    // O navegador mudou depois da última cópia, por exemplo com o servidor
    // desligado: ele vence, e do disco só entra o que falta nele.
    const newer=(Number(localStorage.getItem(changed)) || 0)>(Number(data.saved) || 0)
    for(const [k,v] of Object.entries(data.entries)){
      if(!k.startsWith('cifras:') || typeof v!=='string')continue
      if(!newer || localStorage.getItem(k)===null)localStorage.setItem(k,v)
    }
    if(newer)return send()
    localStorage.setItem(changed,String(data.saved))
  }catch{}
}
// Fora deste computador, os ajustes vão para a nuvem, separados por pessoa.
const cloud=syncing && !local(location.hostname)?createSync({storage:localStorage,ask:(...args)=>fetch(...args),login:enter,restart:()=>location.reload(),arrived:()=>dispatchEvent(new Event('cifras:chegou'))}):null
const patience=3000
// O login venceu. O app abre do cache, então é preciso ir até a tela de entrada.
function enter(){
  const last=Number(sessionStorage.getItem('nuvem:entrada')) || 0
  if(Date.now()-last<60000)return
  sessionStorage.setItem('nuvem:entrada',String(Date.now()))
  location.replace('/entrar')
}
function upload(now=false){
  clearTimeout(pending)
  pending=null
  if(now)cloud.send(true)
  else pending=setTimeout(()=>{pending=null;cloud.send()},patience)
}
if(syncing){
  await (cloud || {bring}).bring()
  if(cloud?.pending())upload()
  const native=Storage.prototype
  for(const name of ['setItem','removeItem']){
    const original=native[name]
    native[name]=function(key,...rest){
      original.call(this,key,...rest)
      if(this===localStorage && String(key).startsWith('cifras:')){
        if(cloud){cloud.mark(String(key));return upload()}
        original.call(this,changed,String(Date.now()))
        send()
      }
    }
  }
  const leave=()=>{if(pending)(cloud?upload:send)(true)}
  addEventListener('pagehide',leave)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)leave()})
  if(cloud){
    addEventListener('online',()=>{if(cloud.pending())upload()})
    // Outra aba entrou com outra pessoa: esta não pode seguir com os dados antigos.
    addEventListener('storage',e=>{if(e.key==='nuvem:quem' && e.oldValue && e.newValue!==e.oldValue)location.reload()})
  }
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
      if(packUrl){
        const packs=await caches.open('cifras-pacote-v1')
        if(!await packs.match(packUrl))await packs.add(packUrl)
        for(const old of await packs.keys())if(old.url!==new URL(packUrl,location.href).href)await packs.delete(old)
      }
      const cache=await caches.open('cifras-txt-v1')
      if(!packUrl)for(const f of files)await cache.put(f.file,new Response(f.raw,{headers:{'Content-Type':'text/plain; charset=utf-8'}}))
      status.textContent='Disponível offline · '+files.length+' cifras e versões neste aparelho. Voz depende do navegador.'
      status.dataset.ready='true'
    }catch{status.textContent='Modo offline indisponível. Abra por HTTPS ou localhost e confira o espaço livre.'}
  }}
}
