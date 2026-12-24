const Recognition=globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition
export const supported=!!Recognition
const errors={
  'not-allowed':'Permita o microfone para o Cifra Club no Chrome e no sistema.',
  'audio-capture':'Confira a entrada de áudio do computador.',
  network:'Serviço de voz indisponível. Confira a conexão.',
  aborted:'Outra aba começou a usar a voz.'
}

// Estado do pacote: available, downloadable, downloading ou unavailable.
export async function packageState(lang){
  if(!Recognition?.available || !('processLocally' in Recognition.prototype))return 'unavailable'
  try{return await Recognition.available({langs:[lang],processLocally:true})}catch{return 'unavailable'}
}
export async function install(lang){
  try{return await Recognition.install({langs:[lang],processLocally:true})}catch{return false}
}

// local=true nunca troca para o serviço remoto: a falha encerra a escuta.
export function createEar({begin,hear,quiet,state,fail}){
  let engine=null,timer
  function stop(){
    clearTimeout(timer)
    const current=engine
    engine=null
    current?.abort()
  }
  function broken(code,local){
    stop()
    fail(local && !['not-allowed','audio-capture','aborted'].includes(code)
      ?'A voz neste computador falhou. Confira o pacote.'
      :errors[code] || 'A escuta parou. Tente de novo.')
  }
  function start(lang,local){
    stop()
    const current=new Recognition()
    engine=current
    current.lang=lang
    current.continuous=current.interimResults=true
    if(local)current.processLocally=true
    let started=false
    begin()
    state('Iniciando…')
    current.onstart=()=>{
      if(engine!==current)return
      started=true
      state('Ouvindo')
    }
    current.onresult=event=>{
      if(engine===current)hear(Array.from(event.results,r=>({text:r[0].transcript,final:r.isFinal,confidence:r[0].confidence})))
    }
    current.onerror=event=>{
      if(engine!==current)return
      if(event.error==='no-speech')quiet()
      else broken(event.error,local)
    }
    current.onend=()=>{
      if(engine!==current)return
      if(!started)return broken('network',local)
      timer=setTimeout(()=>{if(engine===current)start(lang,local)},400)
    }
    try{current.start()}catch{broken('audio-capture',local)}
  }
  return {start,stop,active:()=>!!engine}
}
