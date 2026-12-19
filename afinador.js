import {instruments,detectPitch,createTracker,windowFor} from './afinacao.js'

const $=selector=>document.querySelector(selector)
const problems={
  NotAllowedError:'Microfone bloqueado. Libere o acesso nas permissões do navegador e tente de novo.',
  NotFoundError:'Nenhum microfone encontrado neste aparelho.',
  NotReadableError:'Outro aplicativo está usando o microfone. Feche-o e tente de novo.'
}

// O som é medido aqui mesmo. Nada é gravado nem enviado.
export function setupTuner({pause,resume}){
  const dialog=$('#tuner'),note=$('#tunerNote'),detail=$('#tunerDetail'),hint=$('#tunerHint')
  const dial=$('#tunerDial'),list=$('#tunerStrings'),retry=$('#tunerRetry')
  let kind='violao',locked=null,tracker,stream,context,timer,attempt=0,paused=false
  const strings=()=>instruments[kind].strings

  // Em centésimos de semitom. Perto do alvo, o número vale mais que o ponteiro.
  const offset=cents=>{
    const value=Math.round(cents)
    return value?(value>0?'+':'−')+Math.abs(value):'0'
  }
  // Amplia a região perto do centro, onde a tarraxa pede ajuste fino.
  const place=cents=>50+Math.sign(cents)*Math.min(1,Math.abs(cents)/50)**.6*50
  function say(text){
    // O leitor de tela só deve falar quando a orientação muda.
    if(hint.textContent!==text)hint.textContent=text
  }
  function draw(state){
    const index=state?.index ?? locked
    dialog.classList.toggle('fading',!!state?.fading)
    dialog.dataset.state=!state?'idle':state.tuned?'tuned':state.cents<0?'low':'high'
    note.textContent=index===null?'–':strings()[index][0]
    detail.textContent=index===null?'':strings().length-index+'ª corda'+(state && state.note!==strings()[index][0]?' · ouvindo '+state.note:'')+(state?' · '+offset(state.cents):'')
    dial.style.setProperty('--at',place(state?.cents || 0)+'%')
    for(const [i,button] of [...list.children].entries()){
      button.classList.toggle('now',i===index)
      button.ariaPressed=String(i===locked)
    }
    if(!state)say(locked===null?'Toque uma corda de cada vez':'Toque a corda escolhida')
    else if(state.tuned)say('Afinada')
    else if(Math.abs(state.cents)<=3)say('Quase lá, deixe soar')
    else if(Math.abs(state.cents)<=10)say(state.cents<0?'Falta pouco, aperte devagar':'Falta pouco, solte devagar')
    else say(state.cents<0?'Baixa, aperte a corda':'Alta, solte a corda')
  }
  function choose(name){
    kind=name
    locked=null
    tracker=createTracker(strings())
    for(const button of $('#tunerKind').children)button.ariaPressed=String(button.value===kind)
    list.replaceChildren(...strings().map(([letter],i)=>{
      const button=document.createElement('button')
      const number=strings().length-i+'ª'
      button.innerHTML='<b>'+letter+'</b><small>'+number+'</small>'
      button.ariaLabel='Afinar só a '+number+' corda, '+letter
      button.onclick=()=>{
        locked=locked===i?null:i
        tracker.lock(locked)
        draw()
      }
      return button
    }))
    draw()
  }
  function release(){
    attempt++
    clearInterval(timer)
    stream?.getTracks().forEach(track=>track.stop())
    context?.close().catch(()=>{})
    stream=context=null
    tracker.reset()
  }
  function fail(error){
    release()
    draw()
    say(problems[error?.name] || 'Não foi possível usar o microfone.')
    retry.hidden=false
  }
  async function listen(){
    release()
    const mine=attempt
    retry.hidden=true
    draw()
    try{
      if(!navigator.mediaDevices?.getUserMedia)throw Error('sem microfone')
      // No iPhone, o áudio só inicia se for criado durante o toque.
      const audio=context=new AudioContext()
      audio.resume().catch(()=>{})
      // Os filtros de conversa do aparelho distorcem o som da corda.
      const input=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}})
      if(mine!==attempt){input.getTracks().forEach(track=>track.stop());return}
      stream=input
      input.getAudioTracks()[0].onended=()=>{if(mine===attempt)fail()}
      const analyser=audio.createAnalyser()
      analyser.fftSize=windowFor(audio.sampleRate)
      audio.createMediaStreamSource(input).connect(analyser)
      const samples=new Float32Array(analyser.fftSize)
      timer=setInterval(()=>{
        analyser.getFloatTimeDomainData(samples)
        draw(tracker.push(detectPitch(samples,audio.sampleRate),performance.now()))
      },60)
    }catch(error){if(mine===attempt)fail(error)}
  }

  for(const [name,{label}] of Object.entries(instruments)){
    const button=document.createElement('button')
    button.value=name
    button.textContent=label
    button.onclick=()=>choose(name)
    $('#tunerKind').append(button)
  }
  choose(kind)
  retry.onclick=listen
  $('#openTuner').onclick=()=>{
    $('#openTuner').closest('dialog')?.close()
    paused=pause()
    dialog.showModal()
    listen()
  }
  dialog.addEventListener('close',()=>{
    release()
    if(paused && !document.hidden)resume()
    paused=false
  })
  document.addEventListener('visibilitychange',()=>{
    if(!dialog.open)return
    if(document.hidden)release()
    else listen()
  })
  window.addEventListener('pagehide',release)
}
