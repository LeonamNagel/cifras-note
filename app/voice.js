import {createMatcher,createRecovery,createForeign,createCrowd,createTwins,createChant,createRefrain} from './match.js'
import {createGuess} from './palpite.js'
import {android,mobile,settled} from './escuta.js'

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

// "Segunda parte - repete dedilhado" é aviso da cifra, ninguém canta.
const part=/^\(?(?:primeira|segunda|terceira|quarta|quinta) parte\s*(?:$|[-:)]|com varia)/i

// Cada coluna deslizante está presente em várias páginas. Indexe cada
// linha uma vez, registrando todas as páginas onde ela pode ser vista.
function indexMusic(pages){
  const rows=[],columns=new Map()
  for(const [page,{columns:visible}] of pages.entries()){
    for(const [columnIndex,column] of visible.entries()){
      if(!columns.has(column)){
        const entries=[]
        let rest=false
        for(const el of column.querySelectorAll('.line')){
          const copy=el.cloneNode(true)
          copy.querySelectorAll('b,[data-chord]').forEach(chord=>chord.remove())
          const text=copy.textContent.replaceAll('\u200b','')
          if(!/\p{L}/u.test(text) || part.test(text.trim()) || /^Parte \d+ de \d+$/i.test(text)){rest=true;continue}
          const row={el,text,rest,visible:new Map()}
          rest=false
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

export function createVoice({advance,jump,setMode,clearCarry,onActive,onLine=()=>{},toast=()=>{},log=()=>{},recording=()=>false,language=()=>'pt-BR',setLanguage=()=>{}}){
  const button=$('#voice'), dialog=$('#voiceDialog'), local=localOptions()
  let recognizer,timer,pages,page,rows=[],cursor=-1,auto=true
  let songKey,discard=-1,lastFinal='',finalAt=0
  let recent='',firstResult=0,pending=[],ignored=[]
  let seekAt=-Infinity,held=new Map(),consumed=null
  let shadow=null,advanced=null,spent=null,tapped=-1,chosen=-1,begun=0
  let heardFrom=0,renewal,failures=0
  let align,recover,foreign,crowd,chant,refrain,sooner,kinds,guess,proposal,lastMove=0,lastWord=0,interval=0
  // A região viva do botão só muda quando o texto muda: reescrever o mesmo
  // texto faz o leitor de tela repetir "Parar" a cada verso.
  function status(text){
    const span=button.querySelector('span'),name=recognizer?'Parar microfone · '+text:'Acompanhar por voz'
    if(span.textContent!==text)span.textContent=text
    button.ariaPressed=String(!!recognizer)
    if(button.ariaLabel!==name){button.ariaLabel=name;button.title=name+' (Shift)'}
  }
  function clear(){
    rows[cursor]?.el.classList.remove('singing')
    rows[cursor]?.el.removeAttribute('aria-current')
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
    if(list===pages && pending.length){
      discard=firstResult+pending.length-1
      seekAt=performance.now()
      held=new Map(pending.map((tokens,i)=>[firstResult+i,tokens.length]))
    }
    consumed=shadow=advanced=spent=null
    clear()
    guess?.reset()
    startPhrase()
    if(pages!==list){
      pages=list
      rows=indexMusic(pages)
      kinds=rows.map(row=>row.el.dataset.kind)
      const lines=rows.map(row=>row.text)
      align=createMatcher(lines)
      recover=createRecovery(lines)
      foreign=createForeign(lines)
      crowd=createCrowd(lines)
      chant=createChant(lines)
      refrain=createRefrain(lines)
      sooner=createTwins(lines)
      guess=createGuess(lines,{breaks:rows.map(row=>row.rest),stall:renew})
    }
    page=index
    describe()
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
  function describe(){
    log('musica',{chave:songKey,pagina:page,antecipar:auto,confirmado:cursor,
      versos:rows.map(row=>[row.el.dataset.anchor,row.text,[...row.visible]])})
  }
  function highlight(index,manual=true){
    clearTimeout(renewal)
    guess.at(index,manual)
    clear()
    cursor=index
    const el=rows[cursor].el
    el.classList.add('singing')
    // O leitor de tela acha o verso atual sem que ele seja anunciado a cada troca.
    el.setAttribute('aria-current','true')
    onLine(el,manual)
  }
  // Da metade da coluna em diante, o trecho seguinte já aparece: quem toca
  // lê adiante e precisa ver o que vem antes de chegar lá.
  function late(index){
    const column=rows[index].visible.get(page)
    const mine=rows.filter(row=>row.visible.get(page)===column)
    return mine.indexOf(rows[index])>=Math.floor(mine.length/2)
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
    if(el)tapped=chosen=target
    log(el?'toque':'voltar',{verso:target,pagina:index})
    if(el && auto && pages[page].columns.length===3)center(rows[target])
    return true
  }
  function stop(){
    clearTimeout(timer)
    clearTimeout(renewal)
    const current=recognizer
    if(current)log('voz desligada')
    recognizer=null
    pending=[]
    startPhrase()
    current?.abort()
    guess?.reset()
    clear()
    onActive(false)
    status('Voz')
    setMode(false)
  }
  function prompt(){
    const reason=!Recognition?'Este navegador não oferece reconhecimento de fala. Abra o app no Google Chrome'+(mobile?' ou, no iPhone, no Safari.':'.'):
      !rows.length?'Esta música não tem versos para acompanhar.':''
    $('#voiceOptions').hidden=$('#startVoice').hidden=!!reason
    $('#voiceError').textContent=reason
    $('#autoTurn').checked=auto
    $('#voiceLang').value=language()
    if(!reason)local.check()
    dialog.showModal()
  }
  function fail(code){
    stop()
    if(code==='service-not-allowed' && mobile)toast('Serviço de voz indisponível. No iPhone, use o Safari e ligue o Ditado nos Ajustes do aparelho.')
    else toast(errors[code] || 'Escuta encerrada. Use o toque ou as setas.')
  }
  // Depois de um salto, continue conferindo o trecho de onde saiu. Se os
  // versos seguintes só fizerem sentido lá, o salto foi engano: volte.
  function returned(fresh,confidence,now){
    if(now-shadow.since>40000 || shadow.index>=cursor){shadow=null;return false}
    const near=align(shadow.index,fresh,{first:0,last:Math.min(shadow.index+4+Math.floor((now-shadow.since)/4000),cursor-1),kinds,confidence})
    const here=align(cursor,fresh,{first:0,last:Math.min(cursor+3,rows.length-1),kinds,confidence})
    if(here?.certain && !near){
      if(here.index>cursor && --shadow.votes<-1)shadow=null
      return false
    }
    if(!near?.certain || near.index===shadow.index)return false
    shadow.index=near.index
    if(here)return false
    shadow.votes=Math.max(shadow.votes,0)+1
    if(shadow.votes<2)return false
    shadow=proposal=null
    lastMove=now
    clearCarry()
    const row=rows[near.index]
    highlight(near.index,false)
    if(auto && pages[page].columns.length===3)center(row)
    else if(!row.visible.has(page)){
      page=[...row.visible.keys()][0]
      jump(page)
    }
    return true
  }
  function track(text,fresh,final,confidence,now,origin){
    let first=rows.findIndex(row=>row.visible.has(page))
    let last=rows.findLastIndex(row=>row.visible.has(page))
    if(first<0)return
    // De longe, a música inteira está em uma página. Vale como visível só o
    // trecho perto do verso atual, para os saltos pedirem a mesma confirmação.
    const flow=pages[page].flow
    if(flow){
      const from=flow()
      const at=cursor>=0?cursor:rows.findIndex(({el})=>el===from || from?.compareDocumentPosition(el)&4)
      first=Math.max(0,at)
      last=Math.min(rows.length-1,first+9)
    }
    const elapsed=now-lastMove
    const rapid=interval>0 && elapsed<interval*.3
    const limit=auto && jump && cursor>=0 ? rows.length-1 : last
    let candidate=align(cursor,text,{first,last:limit,kinds,confidence,rapid})
    // No canto contínuo a parcial pode durar o refrão inteiro. Recupere
    // versos próximos mesmo com ruído no fim, sem autorizar saltos longos.
    if(!final && !candidate && cursor>=0 && (!confidence || confidence>=.45)){
      const lastNear=Math.min(limit,cursor+3)
      // Versos gêmeos adiante empatam no comparador e prendiam a parcial.
      // A busca escolhe o mais próximo, até o limite dos saltos sem confirmação.
      const local=recover(cursor,text,fresh,lastNear) ||
        fresh.trim().split(/\s+/).length>2 && recover(cursor,text,fresh,Math.min(limit,cursor+5))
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
    // A mesma fala não pode avançar dois versos iguais em inglês.
    const spoken=fresh.trim().split(/\s+/)
    const used=consumed?.origin===origin?consumed.count:0
    // O que já levou a este verso não leva também ao próximo, quase igual.
    const counted=Math.max(used,advanced?.origin===origin?advanced.count:0)
    const pronounced=foreign(cursor,spoken.slice(counted).join(' '),limit)
    if(pronounced && (!candidate || candidate.index<=cursor || pronounced.index<=candidate.index || !candidate.certain))candidate=pronounced
    else if(used>=spoken.length && candidate?.index>cursor)return
    if(!candidate || candidate.index===cursor && !candidate.certain){
      // Na fala aberta, cada palavra serve para um único avanço.
      const from=advanced?.origin===origin?advanced.count:0
      candidate=crowd(cursor,spoken.slice(from).join(' '),limit) || candidate
    }
    if(!candidate || candidate.index<=cursor){
      const from=advanced?.origin===origin?advanced.count:0
      const index=guess.arrival(spoken.slice(from).join(' '))
      if(index>=0 && index<=limit)candidate={index,certain:true}
    }
    if(!candidate?.certain || candidate.index<=cursor){
      const from=advanced?.origin===origin?advanced.count:0
      candidate=chant(cursor,spoken.slice(from).join(' '),limit) || candidate
    }
    const past=Math.max(...[advanced,spent].map(mark=>mark?.origin===origin?mark.count:0))
    const near=refrain(cursor,spoken.slice(past).join(' '),limit)
    if(near){
      // Logo depois de chegar a um verso, o som ainda é dele, e não da repetição.
      // Depois de um toque, a primeira vez que ele soa é o próprio verso tocado.
      if(near.same && chosen===cursor){chosen=-1;begun=now}
      if(near.same && now-Math.max(lastMove,begun)<2500)spent={origin,count:spoken.length}
      else if(!candidate || candidate.index<=cursor && !candidate.certain)candidate={index:near.index,certain:true,repeat:true}
    }
    if(shadow && returned(fresh,confidence,now))return
    // Um ruído entre duas pistas não apaga a primeira.
    if(!candidate)return
    // Em coro, quem canta atrasado ou adiantado emenda dois versos e o texto
    // pode lembrar um refrão distante. Se o trecho próximo explica a fala, fique nele.
    if(cursor>=0 && candidate.index>cursor+3){
      const local=align(cursor,fresh,{first,last:Math.min(limit,cursor+3),kinds,confidence,rapid})
      if(local?.certain)candidate=local
      // Quem canta atrasado repete um verso que já passou, e não a cópia
      // dele adiante. Nesse caso, mantenha a posição.
      else if(align(Math.max(0,cursor-4),fresh,{first:0,last:cursor,kinds,confidence})){proposal=null;return}
    }
    const {certain}=candidate
    // No refrão, a repetição já foi conferida pelo tempo.
    const index=candidate.repeat?candidate.index:sooner(cursor,candidate.index,fresh)
    const row=rows[index]
    const visible=flow ? index>=first && index<=last : row.visible.has(page)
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
      advanced={origin,count:spoken.length}
      // Saltos seguidos guardam a primeira origem, que ainda é a última certa.
      if(cursor>=0 && index-cursor>2 && auto && jump && !shadow)shadow={index:cursor,votes:0,since:now}
      if(candidate===pronounced)consumed={origin,count:spoken.length}
      tapped=chosen=-1
      clearCarry()
      if(!visible && !three && !flow){
        const destinations=[...row.visible.keys()]
        page=destinations[0]
        jump(page)
      }
      highlight(index,false)
    }
    status('Parar')
    if(three){
      const column=row.visible.get(page)
      // Da metade do meio em diante, mostre já o próximo trecho no lugar.
      // O verso tocado fica onde está, para a tela não andar duas vezes.
      if(certain && column===1 && index!==tapped && pages[page+1] && late(index)){
        advance(row.el)
        page++
      }else if(certain && column!==0)center(row)
      return
    }
    if(!auto || !pages[page+1] || !certain || !visible)return
    const single=pages[page].columns.length===1
    const column=row.visible.get(page)
    const ready=single ? index===last : column===1 && late(index)
    if(ready){
      advance(row.el)
      page++
    }
  }
  // No canto longo com violão, o Chrome às vezes para de devolver texto ou
  // inventa inglês. Uma escuta nova volta a ouvir. Só troque quando um verso
  // inteiro passou sem confirmação, e nunca no meio de uma fala.
  function renew(){
    clearTimeout(renewal)
    const now=performance.now()
    const wait=Math.max(heardFrom+8000-now,lastWord?lastWord+1500-now:0)
    if(wait>0){renewal=setTimeout(renew,wait);return}
    const previous=recognizer
    // No Android, a escuta já recomeça sozinha a cada fala, e cada recomeço pode apitar.
    if(!previous || android || $('dialog[open]'))return
    recognizer=null
    clearTimeout(timer)
    previous.abort()
    startPhrase()
    listen('surda')
  }
  // No celular, a escuta pode cair por um instante: troca de rede, outro app
  // ou o serviço ainda ocupado com a escuta anterior. Insista antes de desistir.
  function again(engine){
    if(!mobile || failures>=4)return false
    timer=setTimeout(()=>{if(recognizer===engine)listen()},150*2**failures++)
    return true
  }
  function listen(reason){
    let engine
    try{engine=new Recognition()}catch{return fail('audio-capture')}
    recognizer=engine
    heardFrom=performance.now()
    // A contagem de resultados recomeça do zero em cada escuta.
    consumed=advanced=spent=null
    // O pacote local só existe em português.
    engine.lang=local.enabled()?'pt-BR':language()
    log('escuta',{idioma:engine.lang,...(reason?{motivo:reason}:{})})
    if(!reason)status('Iniciando…')
    if(local.enabled()){
      if(!('processLocally' in engine))return fail('local')
      try{engine.processLocally=true}catch{return fail('local')}
      if(!engine.processLocally)return fail('local')
    }
    engine.continuous=true
    engine.interimResults=true
    // As hipóteses alternativas só servem para a gravação.
    if(recording())engine.maxAlternatives=5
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
      const results=(android?settled(event.results):Array.from(event.results)).slice(firstResult)
      if(!results.length)return
      failures=0
      log('fala',{base:firstResult,antes:cursor,resultados:results.map(r=>({final:r.isFinal,
        opcoes:Array.from(r,o=>[o.transcript,Number(o.confidence.toFixed(2))])}))})
      const origin=firstResult
      pending=[]
      const parts=[recent]
      for(const [i,result] of results.entries()){
        const tokens=result[0].transcript.trim().split(/\s+/)
        // Uma parcial iniciada antes da correção pode voltar inteiramente reescrita.
        // Depois da demora normal do serviço, aproveite só as palavras novas.
        // Com ruído contínuo, essa parcial pode durar o resto da música.
        const position=firstResult+pending.length
        const stale=position<=discard
        if(stale && now-seekAt<1500){
          held.set(position,tokens.length)
          if(result.isFinal)firstResult++
          else pending.push(tokens)
          continue
        }
        const old=stale ? [] : ignored[i] || []
        let skip=stale ? held.get(position) || 0 : 0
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
      track(parts.join(' ').trim(),parts.slice(1).join(' '),last.isFinal,last[0].confidence,now,origin)
      const heard=parts.slice(1).join(' ')
      guess.hear(parts.join(' ').trim(),advanced?.origin===origin?heard.trim().split(/\s+/).slice(advanced.count).join(' '):heard)
      log('posicao',{verso:cursor,pagina:page})
    }
    engine.onerror=event=>{
      if(recognizer!==engine)return
      log('erro',{codigo:event.error})
      if(event.error==='no-speech'){startPhrase();return}
      // O aviso de fim chega logo depois e tenta de novo.
      if(mobile && failures<4 && ['aborted','network'].includes(event.error))return
      fail(local.enabled() && event.error==='service-not-allowed'?'local':event.error)
    }
    engine.onend=()=>{
      if(recognizer!==engine)return
      const brief=performance.now()-heardFrom<1000
      if(!started || mobile && brief){
        if(!again(engine))fail('network')
        return
      }
      // O Android pode encerrar sem confirmar o que ouviu. A próxima fala continua dali.
      if(android && pending.length)recent=[recent,...pending.flat()].join(' ').trim().split(/\s+/).slice(-14).join(' ')
      timer=setTimeout(()=>{if(recognizer===engine)listen()},mobile?120:400)
    }
    try{engine.start()}catch{if(!again(engine))fail('audio-capture')}
  }
  const preference='cifras:anticipate'
  try{auto=localStorage.getItem(preference)!=='false'}catch{}
  function activate(){
    if(!button.matches(':focus-visible'))button.blur()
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
  // Quem só foi conferir a voz e desistiu volta a ser ouvido.
  let resume=false
  dialog.addEventListener('close',()=>{
    if(resume && !recognizer)activate()
    resume=false
  })
  $('#voiceSettings').onclick=()=>{
    resume=!!recognizer
    stop()
    $('#voiceSettings').closest('dialog')?.close()
    prompt()
  }
  $('#cancelVoice').onclick=()=>dialog.close()
  $('#startVoice').onclick=()=>{
    auto=$('#autoTurn').checked
    if($('#voiceLang').value!==language())setLanguage($('#voiceLang').value)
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
  // A gravação começa com a posição atual e uma escuta nova.
  function begin(){
    describe()
    if(!recognizer)return toggle()
    const previous=recognizer
    recognizer=null
    clearTimeout(timer)
    previous.abort()
    listen()
  }
  return {stop,follow,seek,begin}
}
