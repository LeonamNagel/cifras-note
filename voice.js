import {match} from './match.js'

const $=selector=>document.querySelector(selector)
const Recognition=window.SpeechRecognition || window.webkitSpeechRecognition
const errors={
  'not-allowed':'O microfone foi bloqueado. Confira a permissão deste site e do navegador no sistema.',
  'service-not-allowed':'O navegador bloqueou o serviço de voz. Experimente o Google Chrome.',
  'audio-capture':'Não consegui acessar o microfone. Confira a entrada de áudio.',
  network:'O serviço de voz não respondeu. Confira a conexão ou tente no Google Chrome.',
  'language-not-supported':'O navegador não oferece reconhecimento em português do Brasil.'
}

function indexPage(page){
  const rows=[]
  for(const [columnIndex,column] of page.columns.entries()){
    for(const el of column.querySelectorAll('.line')){
      const copy=el.cloneNode(true)
      copy.querySelectorAll('b').forEach(chord=>chord.remove())
      const text=copy.textContent.replaceAll('\u200b','')
      if(/[a-zá-ú]/i.test(text) && !/^Parte \d+ de \d+$/i.test(text))rows.push({el,text,columnIndex})
    }
  }
  return rows
}

export function createVoice({advance,setMode,clearCarry,onActive}){
  const button=$('#voice'), dialog=$('#voiceDialog')
  let recognizer, timer, pages, page, rows=[], cursor=-1, auto=true
  let recent='', firstResult=0, pending=[], ignored=[], manual=false
  function status(text){
    button.querySelector('span').textContent=text
    button.ariaPressed=String(!!recognizer)
    button.ariaLabel=recognizer?'Parar microfone · '+text:'Acompanhar por voz'
    button.title=button.ariaLabel+' (Shift)'
  }
  function clear(){
    rows[cursor]?.el.classList.remove('singing')
    cursor=-1
  }
  function follow(list,index){
    clear()
    recent=''
    manual=false
    ignored=pending.slice()
    pages=list
    page=index
    rows=indexPage(pages[page])
  }
  function seek(el,index=page){
    if(!recognizer)return false
    // No celular, a linha mantida no rodapé pertence à página anterior.
    clearCarry()
    follow(pages,index)
    cursor=el ? rows.findIndex(row=>row.el===el) : (rows.length ? 0 : -1)
    if(cursor<0)return false
    manual=true
    rows[cursor].el.classList.add('singing')
    return true
  }
  function stop(){
    clearTimeout(timer)
    const current=recognizer
    recognizer=null
    recent=''
    current?.abort()
    clear()
    onActive(false)
    status('Voz')
    setMode(false)
  }
  function prompt(message=''){
    const reason=!Recognition?'Este navegador não oferece reconhecimento de fala. Abra o app no Google Chrome.':
      !rows.length?'Esta página não tem versos para acompanhar. Avance até a letra.':''
    $('#voiceOptions').hidden=$('#startVoice').hidden=!!reason
    $('#voiceError').textContent=reason || message
    $('#autoTurn').checked=auto
    dialog.showModal()
  }
  function fail(code){
    stop()
    prompt(errors[code] || 'Não consegui iniciar a escuta. Tente novamente no Chrome.')
  }
  function listen(){
    const engine=new Recognition()
    recognizer=engine
    status('Iniciando…')
    engine.lang='pt-BR'
    engine.continuous=true
    engine.interimResults=true
    let started=false
    firstResult=0
    pending=[]
    ignored=[]
    engine.onstart=()=>{
      if(recognizer!==engine)return
      started=true
      status('Ouvindo')
    }
    engine.onresult=event=>{
      if(recognizer!==engine)return
      // Durante o canto uma frase pode chegar em várias pausas. Guarde
      // somente o contexto recente, sem contar revisões parciais duas vezes.
      const results=Array.from(event.results).slice(firstResult)
      if(!results.length)return
      // Uma parcial anterior ao clique pode voltar como resultado final.
      // Desconte as palavras já ouvidas, mantendo o canto novo na mesma frase.
      pending=[]
      const parts=[recent]
      for(const [i,result] of results.entries()){
        const tokens=result[0].transcript.trim().split(/\s+/)
        const old=ignored[i] || []
        let skip=0
        while(skip<old.length && old[skip]===tokens[skip])skip++
        const fresh=tokens.slice(skip).join(' ')
        parts.push(fresh)
        if(!result.isFinal){
          pending.push(tokens)
          continue
        }
        recent=(recent+' '+fresh).trim().split(/\s+/).slice(-12).join(' ')
        firstResult++
      }
      ignored=ignored.slice(results.length-pending.length,results.length)
      const text=parts.join(' ')
      const found=match(rows.map(row=>row.text),cursor,text)
      if(found<0 || (found===cursor && !manual))return
      manual=false
      clearCarry()
      clear()
      cursor=found
      const current=rows[cursor]
      current.el.classList.add('singing')
      if(auto && pages[page+1]){
        const single=pages[page].columns.length===1
        const remaining=rows.slice(cursor+1).filter(row=>row.columnIndex===1).length
        // Uma transcrição parcial já permite antecipar a virada.
        const ready=single ? cursor===rows.length-1 :
          current.columnIndex>1 || (current.columnIndex===1 && remaining<=1)
        if(ready){
          advance(current.el)
          const nextRows=indexPage(pages[++page])
          if(single){
            // Mantenha o fim da página no contexto para que a confirmação
            // da mesma frase não salte para outra repetição do refrão.
            rows=[...rows.slice(-3),...nextRows]
          }else rows=nextRows
          cursor=rows.findIndex(row=>row.el===current.el)
        }
      }
      status('Parar')
    }
    engine.onerror=event=>{
      if(recognizer===engine && event.error!=='no-speech')fail(event.error)
    }
    engine.onend=()=>{
      if(recognizer!==engine)return
      if(!started)return fail('network')
      timer=setTimeout(listen,400)
    }
    try{engine.start()}catch{fail('audio-capture')}
  }
  const preference='cifras:anticipate'
  let configured=false
  try{
    const saved=localStorage.getItem(preference)
    configured=saved==='true' || saved==='false'
    auto=saved!=='false'
  }catch{}
  function activate(){
    button.blur()
    onActive(true)
    setMode(auto)
    listen()
  }
  function toggle(){
    if(recognizer)return stop()
    if(!configured || !Recognition || !rows.length)return prompt()
    activate()
  }
  button.onclick=toggle
  $('#voiceSettings').onclick=()=>{
    $('#info').close()
    prompt()
  }
  $('#cancelVoice').onclick=()=>dialog.close()
  $('#startVoice').onclick=()=>{
    auto=$('#autoTurn').checked
    configured=true
    try{localStorage.setItem(preference,String(auto))}catch{}
    dialog.close()
    activate()
  }

  // Só dispare ao soltar Shift, se ele não fez parte de outra ação.
  let shift=false
  const blocked=()=>document.querySelector('dialog[open],input:focus,textarea:focus,select:focus') ||
    document.activeElement.isContentEditable
  window.addEventListener('keydown',e=>{
    if(e.key==='Shift' && e.repeat)return
    shift=e.key==='Shift' && !e.metaKey && !e.altKey && !e.ctrlKey && !blocked()
  })
  for(const event of ['blur','pointerdown','wheel']){
    window.addEventListener(event,()=>{shift=false})
  }
  window.addEventListener('keyup',e=>{
    const alone=shift && e.key==='Shift' && !e.shiftKey && !blocked()
    shift=false
    if(alone)toggle()
  })
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
  window.addEventListener('pagehide',stop)
  return {stop,follow,seek}
}
