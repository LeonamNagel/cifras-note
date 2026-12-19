import {tally} from './palpite.js'

// Diário da roda. Só grava depois do toque no botão e tudo fica em memória
// até parar. O arquivo vai para a pasta de gravações deste computador, pelo
// servidor local. Sem ele, é baixado. Nada sai do aparelho.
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
  if(!['127.0.0.1','localhost'].includes(location.hostname))return false
  try{return (await fetch('/gravacoes/'+name,{method:'POST',headers:{'Content-Type':'application/json'},body:file})).status===201}
  catch{return false}
}

// Se alguém esquecer ligado, a gravação para e salva sozinha.
export const LIMIT=30*60

export function createRecorder({rail,toast,begin}){
  let entries=null,origin=0,stream,media,chunks=[],busy=false,clock
  const button=document.createElement('button')
  button.id='record'
  button.type='button'
  button.innerHTML=icon+'<span></span>'
  function label(){
    const seconds=entries?Math.floor((performance.now()-origin)/1000):0
    button.ariaPressed=String(!!entries)
    button.ariaLabel=button.title=entries?'Parar e salvar a gravação':'Gravar a roda para análise (som e acompanhamento)'
    button.querySelector('span').textContent=entries?Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'):''
  }
  function log(tipo,dados={}){
    if(entries && entries.length<200000)entries.push({t:Math.round(performance.now()-origin),tipo,...dados})
  }
  async function start(){
    chunks=[]
    let audio=true
    try{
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
    origin=performance.now()
    log('inicio',{som:audio,data:new Date().toISOString(),navegador:navigator.userAgent,tela:[innerWidth,innerHeight]})
    clock=setInterval(()=>{
      label()
      if(performance.now()-origin>=LIMIT*1000)press()
    },1000)
    label()
    begin()
    toast(audio?'Gravando som e acompanhamento. Se o destaque errar, toque no verso certo.':'Sem acesso ao som. Gravando só o acompanhamento.')
  }
  async function finish(){
    clearInterval(clock)
    const full=performance.now()-origin>=LIMIT*1000
    const score=tally(entries)
    log('fim',{limite:full,palpites:score})
    const saved=entries
    entries=null
    label()
    if(media && media.state!=='inactive')await new Promise(resolve=>{
      media.onstop=resolve
      media.stop()
    })
    stream?.getTracks().forEach(track=>track.stop())
    const blob=chunks.length?new Blob(chunks,{type:media?.mimeType || 'audio/webm'}):null
    const data={formato:'cifras-roda-1',entradas:saved,som:blob && await dataUrl(blob)}
    const file=new Blob([JSON.stringify(data)],{type:'application/json'})
    const name='roda-'+saved[0].data.slice(0,19).replaceAll(':','-')+'.json'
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
    const total=score.certos+score.errados
    const place=stored?'na pasta de gravações.':'em Downloads.'
    toast((full?'30 minutos gravados. A gravação parou e foi salva ':'Gravação salva ')+place+
      (total?' Palpites certos: '+score.certos+' de '+total+'.':''))
  }
  async function press(){
    if(busy)return
    busy=true
    button.blur()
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
