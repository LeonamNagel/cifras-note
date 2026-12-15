import {createMatcher,createRecovery} from './match.js'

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
          const row={el,text,visible:new Map()}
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
  let songKey,discard=-1,lastFinal='',finalAt=0
  let recent='',firstResult=0,pending=[],ignored=[]
  let align,recover,kinds,proposal,lastMove=0,lastWord=0,interval=0
  if(window.location?.hash==='#voz')window.diagnosticoVoz=()=>({
    modelo:'A',pagina:page,confirmado:cursor,proposto:proposal?.index,intervaloMs:interval
  })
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
  function startPhrase(){
    lastFinal=''
    recent=''
    proposal=null
    lastWord=lastMove=interval=0
    ignored=pending.slice()
  }
  function follow(list,index,key=songKey){
    const changed=key!==songKey
    const anchor=!changed && list!==pages && rows[cursor]?.el.dataset.anchor
    songKey=key
    if(list===pages && pending.length)discard=firstResult+pending.length-1
    clear()
    startPhrase()
    if(pages!==list){
      pages=list
      rows=indexMusic(pages)
      kinds=rows.map(row=>row.el.dataset.kind)
      const lines=rows.map(row=>row.text)
      align=createMatcher(lines)
      recover=createRecovery(lines)
    }
    page=index
    if(recognizer && changed){
      const previous=recognizer
      recognizer=null
      clearTimeout(timer)
      previous.abort()
      listen()
    }else if(recognizer && anchor){
      const target=rows.findIndex(row=>row.el.dataset.anchor===anchor && row.visible.has(page))
      if(target>=0)highlight(target)
    }
  }
  function highlight(index){
    clear()
    cursor=index
    const el=rows[cursor].el
    el.classList.add('singing')
    onLine(el)
  }
  // A mesma linha pode estar à direita, no meio ou à esquerda de janelas vizinhas.
  function center(row){
    const windows=[...row.visible]
    // Só a primeira e a última coluna não têm uma janela central.
    const target=(windows.find(([,column])=>column===1) || windows[0])[0]
    if(target===page)return
    if(target===page+1)advance(row.el)
    else jump(target)
    page=target
  }
  function seek(el,index=page){
    if(!recognizer)return false
    const target=rows.findIndex(row=>row.visible.has(index) && (!el || row.el===el))
    if(target<0)return false
    clearCarry()
    follow(pages,index)
    highlight(target)
    if(el && auto && pages[page].columns.length===3)center(rows[target])
    return true
  }
  function stop(){
    clearTimeout(timer)
    const current=recognizer
    recognizer=null
    pending=[]
    startPhrase()
    current?.abort()
    clear()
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
  function track(text,fresh,final,confidence,now){
    const first=rows.findIndex(row=>row.visible.has(page))
    const last=rows.findLastIndex(row=>row.visible.has(page))
    if(first<0)return
    const elapsed=now-lastMove
    const rapid=interval>0 && elapsed<interval*.3
    const limit=auto && jump && cursor>=0 ? rows.length-1 : last
    let candidate=align(cursor,text,{first,last:limit,kinds,confidence,rapid})
    // No canto contínuo a parcial pode durar o refrão inteiro. Recupere
    // versos próximos mesmo com ruído no fim, sem autorizar saltos longos.
    if(!final && !candidate && cursor>=0 && (!confidence || confidence>=.45)){
      const lastNear=Math.min(limit,cursor+3)
      const local=recover(cursor,text,fresh,lastNear)
      if(local?.certain)candidate=local
      else{
        // Preserve o contexto se uma resposta curta repete o fim do verso.
        const prefix=fresh.trim().split(/\s+/).slice(0,-1)
        const prior=prefix.length>=2 && align(cursor,prefix.join(' '),{first,last:lastNear,kinds,confidence,rapid})
        if(prior?.certain && prior.index>cursor)candidate=prior
      }
    }
    if(final && (!candidate || candidate.index>cursor+5 || !candidate.certain && candidate.index>cursor)){
      const local=recover(cursor,text,fresh,limit)
      if(local && (!candidate || local.index<=candidate.index))candidate=local
    }
    // Um ruído entre duas pistas não apaga a primeira.
    if(!candidate)return
    const {index,certain}=candidate
    const row=rows[index]
    const visible=row.visible.has(page)
    if(!visible && (!auto || !jump || index===cursor))return

    // Uma revisão parcial não vale como uma segunda frase. Espere mais
    // palavras ou a confirmação do navegador antes de um salto arriscado.
    // Um refrão distante pode ser só alguém cantando junto. Quando já
    // estamos acompanhando, use a continuação para confirmar esse salto.
    const continuation=proposal && index>proposal.index && index<=proposal.index+4 && now-proposal.time<10000
    const confirmed=proposal?.index===index && text!==proposal.text && now-proposal.time>150
    if(proposal?.index!==index)proposal={index,text,time:now,continuation}
    if(cursor>=0 && index-cursor>5 && !proposal.continuation)return
    if((!certain || !visible || rapid) && !final && !confirmed)return
    if(!visible && !certain)return
    const three=auto && pages[page].columns.length===3
    if(index!==cursor){
      if(index===cursor+1 && lastMove && elapsed>450 && elapsed<9000)
        interval=interval ? interval*.7+elapsed*.3 : elapsed
      lastMove=now
      clearCarry()
      if(!visible && !three){
        const destinations=[...row.visible.keys()]
        page=destinations[0]
        jump(page)
      }
      highlight(index)
    }
    status('Parar')
    if(three){
      if(certain && row.visible.get(page)!==0)center(row)
      return
    }
    if(!auto || !pages[page+1] || !certain || !visible)return
    const single=pages[page].columns.length===1
    const column=row.visible.get(page)
    const ready=single ? index===last : column===1 && rows[index+2]?.visible.get(page)!==1
    if(ready){
      advance(row.el)
      page++
    }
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
    discard=-1
    pending=[]
    ignored=[]
    engine.onstart=()=>{
      if(recognizer!==engine)return
      started=true
      status('Ouvindo')
    }
    engine.onresult=event=>{
      if(recognizer!==engine)return
      const now=performance.now()
      if(lastWord && now-lastWord>10000)startPhrase()
      const results=Array.from(event.results).slice(firstResult)
      if(!results.length)return
      pending=[]
      const parts=[recent]
      for(const [i,result] of results.entries()){
        const tokens=result[0].transcript.trim().split(/\s+/)
        // Uma parcial iniciada antes da correção pode voltar inteiramente reescrita.
        if(firstResult+pending.length<=discard){
          if(result.isFinal)firstResult++
          else pending.push(tokens)
          continue
        }
        const old=ignored[i] || []
        let skip=0
        while(skip<old.length && old[skip]===tokens[skip])skip++
        const fresh=tokens.slice(skip).join(' ')
        // O serviço às vezes reenvia o mesmo verso logo após a virada.
        if(fresh===lastFinal && now-finalAt<400){
          if(result.isFinal)firstResult++
          else pending.push(tokens)
          continue
        }
        parts.push(fresh)
        if(!result.isFinal){
          pending.push(tokens)
          continue
        }
        lastFinal=fresh
        finalAt=now
        recent=(recent+' '+fresh).trim().split(/\s+/).slice(-14).join(' ')
        firstResult++
      }
      ignored=ignored.slice(results.length-pending.length,results.length)
      if($('dialog[open]')){startPhrase();return}
      if(!parts.slice(1).some(Boolean))return
      lastWord=now
      const last=results.at(-1)
      track(parts.join(' ').trim(),parts.slice(1).join(' '),last.isFinal,last[0].confidence,now)
    }
    engine.onerror=event=>{
      if(recognizer!==engine)return
      if(event.error==='no-speech'){startPhrase();return}
      fail(local.enabled() && event.error==='service-not-allowed'?'local':event.error)
    }
    engine.onend=()=>{
      if(recognizer!==engine)return
      if(!started)return fail('network')
      timer=setTimeout(()=>{if(recognizer===engine)listen()},400)
    }
    try{engine.start()}catch{fail('audio-capture')}
  }
  const preference='cifras:anticipate'
  try{auto=localStorage.getItem(preference)!=='false'}catch{}
  function activate(){
    button.blur()
    onActive(true)
    setMode(auto)
    listen()
  }
  function toggle(){
    if(recognizer)return stop()
    if(!Recognition || !rows.length)return prompt()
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
