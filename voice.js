import {createFollower} from './follower.js'

const $=selector=>document.querySelector(selector)
const Recognition=window.SpeechRecognition || window.webkitSpeechRecognition
const errors={
  'not-allowed':'Permita o microfone neste site e no sistema.',
  'service-not-allowed':'Serviço de voz indisponível. Confira as opções de voz.',
  'audio-capture':'Confira a entrada de áudio do dispositivo.',
  network:'Serviço de voz indisponível. Confira a conexão.',
  'language-not-supported':'Português do Brasil indisponível neste modo.',
  local:'Voz local indisponível. Confira o pacote em Configurar voz.'
}

// Cada coluna deslizante está presente em várias páginas. Indexe cada
// linha uma vez, registrando todas as páginas onde ela pode ser vista.
function indexMusic(pages){
  const rows=[],columns=new Map()
  for(const [page,{columns:visible}] of pages.entries()){
    for(const [columnIndex,column] of visible.entries()){
      if(!columns.has(column)){
        const entries=[]
        for(const el of column.querySelectorAll('.line')){
          const copy=el.cloneNode(true)
          copy.querySelectorAll('b,[data-chord]').forEach(chord=>chord.remove())
          const text=copy.textContent.replaceAll('\u200b','')
          if(!/\p{L}/u.test(text) || /^Parte \d+ de \d+$/i.test(text))continue
          const row={el,text,visible:new Map(),id:el.dataset.anchor,
            section:el.dataset.section,kind:el.dataset.kind,changes:el.querySelectorAll('[data-chord]').length}
          entries.push(row)
          rows.push(row)
        }
        columns.set(column,entries)
      }
      for(const row of columns.get(column))row.visible.set(page,columnIndex)
    }
  }
  return rows
}

// A instalação é sempre explícita. Uma preferência por voz local nunca
// autoriza enviar áudio ao serviço remoto se o pacote ficar indisponível.
function localOptions(){
  const options=$('#voiceOptions')
  const preference='cifras:localVoice'
  let selected=false
  try{selected=localStorage.getItem(preference)==='true'}catch{}
  const supported=Recognition?.available && Recognition.prototype && 'processLocally' in Recognition.prototype
  const settings={langs:['pt-BR'],processLocally:true}
  const local=document.createElement('input')
  local.type='checkbox'
  local.id='localVoice'
  local.checked=selected
  const label=document.createElement('label')
  label.className='auto'
  label.append(local,' Usar apenas voz local (pt-BR)')
  const hint=document.createElement('p')
  hint.role='status'
  const install=document.createElement('button')
  install.type='button'
  install.textContent='Baixar pacote de português (Brasil)'
  install.hidden=true
  const offline=document.createElement('details')
  const summary=document.createElement('summary')
  summary.textContent='Reconhecimento offline · opcional'
  offline.open=selected
  offline.append(summary,label,hint,install)
  options.append(offline)
  async function check(){
    local.checked=selected
    local.disabled=!selected
    label.hidden=!supported && !selected
    if(!supported){
      hint.textContent='O navegador não oferece voz local em português neste dispositivo.'
      return
    }
    try{
      const state=await Recognition.available(settings)
      install.hidden=state!=='downloadable' || !Recognition.install
      hint.textContent=state==='available'?'Pacote disponível para uso sem internet.':
        state==='downloading'?'Instalando pacote de voz…':
        !install.hidden?'Para reconhecer a fala sem internet, baixe o pacote e marque a opção acima. Para usar online, basta ativar o microfone.':
        'Português local indisponível neste dispositivo.'
      local.disabled=state!=='available' && !selected
    }catch{
      hint.textContent='Não foi possível verificar o pacote de voz local.'
      local.disabled=!selected
    }
  }
  install.onclick=async()=>{
    install.disabled=true
    hint.textContent='Instalando pacote de voz…'
    try{
      if(!await Recognition.install(settings))throw new Error()
      await check()
    }catch{hint.textContent='Não foi possível instalar o pacote de voz.'}
    finally{install.disabled=false}
  }
  return {
    check,
    enabled:()=>selected,
    save(){
      selected=local.checked
      try{localStorage.setItem(preference,String(selected))}catch{}
    }
  }
}

export function createVoice({advance,jump,setMode,clearCarry,onActive,onLine=()=>{},toast=()=>{}}){
  const button=$('#voice'), dialog=$('#voiceDialog'), local=localOptions()
  let recognizer,timer,pages,page,rows=[],cursor=-1,auto=true
  let detector,songKey,epoch=0,firstResult=0,pending=-1,discard=-1
  // Só a sessão de diagnóstico tem acesso ao último quadro, nunca ao áudio.
  if(location.hash==='#voz')window.diagnosticoVoz=()=>detector?.inspect()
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
  function fence(){
    if(pending>=0)discard=pending
  }
  function render(out){
    const {index,confirmed}=out
    const row=rows[index]
    if(!row || !out.move && !row.visible.has(page))return
    if(cursor!==index){
      clear()
      clearCarry()
      cursor=index
      row.el.classList.add('singing')
    }
    if(out.move){
      if(out.page===page+1 && row.visible.has(page))advance(row.el)
      else jump(out.page)
      page=out.page
    }
    if(confirmed===index && row.visible.has(page))onLine(row.el)
  }
  function follow(list,index,key=songKey){
    const changed=songKey!==key
    const reflow=detector && pages!==list && !changed
    page=index
    if(pages!==list){
      clear()
      pages=list
      rows=indexMusic(pages)
    }
    songKey=key
    if(!recognizer){detector=null;return}
    const view={page,columns:pages[page].columns.length,auto}
    if(reflow){
      const out=detector.reflow(rows,view)
      if(out.replacement)detector=out.replacement
      if(out.page!==page){page=out.page;jump(page)}
      if(rows[out.index]?.visible.has(page))render({...out,move:false})
      return
    }
    fence()
    clear()
    if(changed || !detector){
      detector=createFollower(rows,view)
      if(changed && recognizer){
        const old=recognizer
        recognizer=null
        clearTimeout(timer)
        old.abort()
        listen()
      }
    }else detector.seek(-1,index,performance.now())
  }
  function seek(el,index=page){
    if(!recognizer)return false
    const target=rows.findIndex(row=>row.visible.has(index) && (!el || row.el===el))
    fence()
    clear()
    clearCarry()
    page=index
    const out=detector.seek(target,index,performance.now(),!!el)
    render(out)
    return target>=0
  }
  function stop(){
    clearTimeout(timer)
    const current=recognizer
    recognizer=null
    current?.abort()
    clear()
    detector=null
    onActive(false)
    status('Voz')
    setMode(false)
  }
  function prompt(){
    const reason=!Recognition?'Este navegador não oferece reconhecimento de fala. Abra o app no Google Chrome.':
      !rows.length?'Esta música não tem versos para acompanhar.':''
    $('#voiceOptions').hidden=$('#startVoice').hidden=!!reason
    $('#voiceError').textContent=reason
    $('#autoTurn').checked=auto
    if(!reason)local.check()
    dialog.showModal()
  }
  function fail(code){
    stop()
    toast(errors[code] || 'Escuta encerrada. Use o toque ou as setas.')
  }
  function listen(){
    let engine
    try{engine=new Recognition()}catch{return fail('audio-capture')}
    recognizer=engine
    status('Iniciando…')
    engine.lang='pt-BR'
    if(local.enabled()){
      if(!('processLocally' in engine))return fail('local')
      try{engine.processLocally=true}catch{return fail('local')}
      if(!engine.processLocally)return fail('local')
    }
    engine.continuous=true
    engine.interimResults=true
    let started=false
    firstResult=0
    pending=discard=-1
    const generation=++epoch
    engine.onstart=()=>{
      if(recognizer!==engine)return
      started=true
      status('Ouvindo')
    }
    engine.onresult=event=>{
      if(recognizer!==engine)return
      const at=performance.now()
      let decision
      // O navegador devolve todos os finais anteriores e uma cauda mutável.
      // Uma revisão substitui o mesmo segmento. Aplique só o último quadro.
      const from=Math.max(firstResult,event.resultIndex ?? 0)
      pending=event.results.length-1
      for(let i=from;i<event.results.length;i++){
        const result=event.results[i]
        if(result.isFinal)firstResult=i+1
        if($('dialog[open]') || i<=discard){
          if(!result.isFinal)discard=Math.max(discard,i)
          else if(i===discard)discard=-1
          continue
        }
        const out=detector.feed({at,id:generation+'-'+i,text:result[0].transcript,
          final:result.isFinal,confidence:result[0].confidence})
        decision=out
      }
      if(pending<firstResult)pending=-1
      if(!decision)return
      render({...decision,move:decision.page!==page})
      if(decision.index>=0)status('Parar')
    }
    engine.onerror=event=>{
      if(recognizer!==engine)return
      if(event.error==='no-speech'){fence();detector.pause();return}
      fail(local.enabled() && event.error==='service-not-allowed'?'local':event.error)
    }
    engine.onend=()=>{
      if(recognizer!==engine)return
      if(!started)return fail('network')
      detector.pause()
      engine.onresult=()=>{}
      timer=setTimeout(()=>{if(recognizer===engine)listen()},400)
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
    detector=createFollower(rows,{page,columns:pages[page].columns.length,auto})
    listen()
  }
  function toggle(){
    if(recognizer)return stop()
    if(!configured || !Recognition || !rows.length)return prompt()
    activate()
  }
  button.onclick=toggle
  $('#voiceSettings').onclick=()=>{
    stop()
    $('#voiceSettings').closest('dialog')?.close()
    prompt()
  }
  $('#cancelVoice').onclick=()=>dialog.close()
  $('#startVoice').onclick=()=>{
    auto=$('#autoTurn').checked
    local.save()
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
