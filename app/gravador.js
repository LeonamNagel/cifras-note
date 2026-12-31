import {local as onNotebook} from './nuvem.js'

// Diário da roda. Só grava depois do toque no botão e tudo fica em memória
// até parar. O arquivo vai para a pasta de gravações deste computador, pelo
// servidor local, ou para o armazenamento privado do app na nuvem. Se o envio
// falhar, o arquivo é baixado.
const icon='<svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="9"/></svg>'

function dataUrl(blob){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(reader.result)
    reader.onerror=reject
    reader.readAsDataURL(blob)
  })
}

async function keep(name,file){
  if(!/^https?:$/.test(location.protocol))return false
  try{return (await fetch('/gravacoes/'+name,{method:'POST',headers:{'Content-Type':'application/json'},body:file})).status===201}
  catch{return false}
}

// O resumo abre o arquivo. Quem analisa sabe qual música, versão e tom
// estavam na tela, e onde o reconhecimento falhou, sem ler o diário todo.
const DEAF=6000
export function summary(entries){
  const end=entries.at(-1)?.t || 0
  const songs=[],gaps=[]
  let current=null,last=null,verse=-1
  const heard=t=>{
    if(last!==null && t-last>DEAF)gaps.push({de:seconds(last),ate:seconds(t),verso:verse})
    last=t
  }
  // Nas repetidas, a ficha e os versos estão na entrada apontada por "igual".
  const known=new Map()
  for(const entry of entries){
    if(entry.tipo==='musica' && entry.ficha)known.set(entry.t,entry)
    if(entry.tipo==='musica' && entry.chave!==current?.chave){
      if(current)current.ate=entry.t
      const {chave}=entry,{ficha={},versos=[]}=known.get(entry.igual) || entry
      songs.push(current={chave,...ficha,versos:versos.length,de:entry.t,ate:end})
    }
    if(entry.tipo==='escuta' && last===null)last=entry.t
    if(entry.tipo==='fala')heard(entry.t)
    if(entry.tipo==='voz desligada'){heard(entry.t);last=null}
    if(entry.tipo==='posicao')verse=entry.verso
  }
  if(last!==null)heard(end)
  const count=type=>entries.filter(e=>e.tipo===type).length
  return {inicio:local(entries[0]?.data),duracao:seconds(end),
    musicas:songs.map(s=>({...s,de:seconds(s.de),ate:seconds(s.ate)})),
    toques:count('toque'),escutasNovas:entries.filter(e=>e.tipo==='escuta' && e.motivo).length,
    semTexto:gaps}
}
// Cada virada de página registra a música de novo. A ficha e os versos só
// entram quando são novos. Abrir o piano rearruma as páginas e fechar volta
// ao arranjo anterior: o que já foi registrado vem como "repetida", com "igual"
// apontando o tempo da entrada completa que vale.
export function once(seen,dados,ficha,t){
  const full=JSON.stringify([ficha,dados.versos])
  const known=seen.get(dados.chave) || new Map()
  seen.set(dados.chave,known)
  if(known.has(full)){
    const {versos,...rest}=dados
    return {...rest,repetida:true,igual:known.get(full)}
  }
  known.set(full,t)
  return {...dados,ficha}
}
const seconds=ms=>Math.round(ms/100)/10
// Hora do relógio de quem gravou, e não a de Londres.
function local(date){
  const time=new Date(date)
  return new Date(time-time.getTimezoneOffset()*60000).toISOString().slice(0,19)
}
const plain=text=>text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
// roda-2026-12-20T11-26-07--armandinho--a-ilha.json. Com várias músicas, vale
// a que ficou mais tempo na tela.
export function fileName({inicio,musicas}){
  const length=new Map()
  for(const song of musicas)length.set(song.chave,(length.get(song.chave) || 0)+song.ate-song.de)
  const key=[...length].sort((a,b)=>b[1]-a[1])[0]?.[0]
  const main=musicas.find(song=>song.chave===key)
  const title=main?[main.artista,main.musica].filter(Boolean).map(plain).filter(Boolean).join('--').slice(0,90):''
  const others=new Set(musicas.map(song=>[song.artista,song.musica].join())).size-1
  return 'roda-'+inicio.replaceAll(':','-')+(title?'--'+title:'')+(title && others>0?'--mais-'+others:'')+'.json'
}

// Se alguém esquecer ligado, a gravação para e salva sozinha.
export const LIMIT=30*60
const away=()=>!onNotebook(location.hostname)

export function createRecorder({rail,toast,begin,end=()=>{},about=()=>({}),quiet=()=>false}){
  let entries=null,origin=0,stream,media,chunks=[],busy=false,clock,seen=new Map()
  const button=document.createElement('button')
  button.id='record'
  button.type='button'
  button.innerHTML=icon+'<span></span>'
  function label(){
    const seconds=entries?Math.floor((performance.now()-origin)/1000):0
    button.ariaPressed=String(!!entries)
    button.ariaLabel=button.title=entries?'Gravando. Parar e salvar a gravação':'Gravar a roda para análise (som e acompanhamento'+(away()?', enviados para a nuvem do Cifras Note)':')')
    button.querySelector('span').textContent=entries?Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'):''
  }
  function log(tipo,dados={}){
    if(!entries || entries.length>=200000)return
    const t=Math.round(performance.now()-origin)
    if(tipo==='musica')dados=once(seen,dados,about(),t)
    entries.push({t,tipo,...dados})
  }
  async function start(){
    chunks=[]
    // No celular, gravar o som disputaria o microfone com a escuta.
    const mute=quiet()
    let audio=!mute
    if(audio)try{
      // Som cru: palmas e conversa precisam chegar como são na roda.
      stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}})
      const type='audio/webm;codecs=opus'
      media=new MediaRecorder(stream,{audioBitsPerSecond:48000,...(MediaRecorder.isTypeSupported(type)?{mimeType:type}:{})})
      media.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
      media.start(5000)
    }catch{
      audio=false
      media=null
      stream?.getTracks().forEach(track=>track.stop())
    }
    entries=[]
    seen=new Map()
    origin=performance.now()
    log('inicio',{som:audio,data:new Date().toISOString(),navegador:navigator.userAgent,tela:[innerWidth,innerHeight]})
    clock=setInterval(()=>{
      label()
      if(performance.now()-origin>=LIMIT*1000)press()
    },1000)
    label()
    begin()
    toast(mute?'Gravando o acompanhamento, sem som. Se o destaque errar, toque no verso certo.':audio?'Gravando som e acompanhamento. Se o destaque errar, toque no verso certo.':'Sem acesso ao som. Gravando só o acompanhamento.')
  }
  async function finish(){
    clearInterval(clock)
    const full=performance.now()-origin>=LIMIT*1000
    log('fim',{limite:full})
    const saved=entries
    entries=null
    label()
    end()
    if(media && media.state!=='inactive')await new Promise(resolve=>{
      media.onstop=resolve
      media.stop()
    })
    stream?.getTracks().forEach(track=>track.stop())
    const blob=chunks.length?new Blob(chunks,{type:media?.mimeType || 'audio/webm'}):null
    const digest=summary(saved)
    const data={formato:'cifras-roda-1',resumo:digest,entradas:saved,som:blob && await dataUrl(blob)}
    const file=new Blob([JSON.stringify(data)],{type:'application/json'})
    const name=fileName(digest)
    const stored=await keep(name,file)
    if(!stored){
      const link=document.createElement('a')
      link.href=URL.createObjectURL(file)
      link.download=name
      link.click()
      setTimeout(()=>URL.revokeObjectURL(link.href),60000)
    }
    media=stream=null
    chunks=[]
    const place=stored?(away()?'na nuvem.':'na pasta de gravações.'):'em Downloads.'
    toast((full?'30 minutos gravados. A gravação parou e foi salva ':'Gravação salva ')+place)
  }
  async function press(){
    if(busy)return
    busy=true
    if(!button.matches(':focus-visible'))button.blur()
    try{await (entries?finish():start())}
    catch{toast('Não foi possível salvar a gravação.')}
    finally{busy=false}
  }
  button.onclick=press
  window.addEventListener('beforeunload',e=>{if(entries)e.preventDefault()})
  label()
  rail.append(button)
  return {log,active:()=>!!entries}
}
