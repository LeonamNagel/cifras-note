// Toca a batida sugerida, com som de violão e o acorde da cifra, e acende
// cada seta na hora. Os dados vêm de batidas/indice.json.
import {strokes,rhythms,clip,timing,count,strings,sweep} from './batida.js'
import {frequency} from './melodia.js'
import {chordList} from './harmony.js'

const $=s=>document.querySelector(s)

let index={},ready=null
export function loadIndex(){
  return ready??=fetch('./batidas/indice.json',{cache:'no-cache'}).then(r=>r.ok?r.json():{}).catch(()=>({}))
    .then(data=>index=data && typeof data==='object'?data:{})
}
export const videoOf=song=>clip(index,song)

// Corda de náilon: soma de harmônicos que se apagam um a um, o agudo antes do
// grave. Dispensa baixar gravações.
const plucked=new Map()
function pluck(ctx,midi){
  if(plucked.has(midi))return plucked.get(midi)
  const rate=ctx.sampleRate,total=Math.round(rate*2.4),wave=new Float64Array(total)
  const buffer=ctx.createBuffer(1,total,rate),out=buffer.getChannelData(0)
  for(let h=1;h<=14;h++){
    // Corda de verdade tem os harmônicos um pouco mais agudos que a conta exata.
    const pitch=frequency(midi)*h*Math.sqrt(1+.00012*h*h)
    if(pitch>9000)break
    const power=Math.sin(Math.PI*h*.21)/h**1.15,life=(1.9-Math.min(1.1,(midi-40)*.03))/(1+.38*(h-1))
    // Cada ponto da onda sai dos dois anteriores, bem mais rápido que um seno por ponto.
    const turn=2*Math.PI*pitch/rate,keep=Math.exp(-3/rate/life),one=2*keep*Math.cos(turn),two=keep*keep
    const end=Math.min(total,Math.round(rate*life*3))
    let before=0,now=power*keep*Math.sin(turn)
    for(let i=1;i<end;i++){
      wave[i]+=now
      const next=one*now-two*before
      before=now
      now=next
    }
  }
  let peak=0
  for(let i=0;i<total;i++)peak=Math.max(peak,Math.abs(wave[i]*=Math.min(1,i/60)))
  for(let i=0;i<total;i++)out[i]=wave[i]/(peak || 1)
  plucked.set(midi,buffer)
  return buffer
}
// O corpo do violão: poucas ressonâncias graves e curtas.
export function body(ctx){
  const rate=ctx.sampleRate,size=Math.round(rate*.16),wood=ctx.createBuffer(1,size,rate),echo=wood.getChannelData(0)
  echo[0]=1
  for(const [pitch,power,life] of [[102,.05,.05],[204,.045,.035],[290,.02,.03],[410,.018,.02],[640,.012,.012]])
    for(let i=0;i<size;i++)echo[i]+=power*Math.sin(2*Math.PI*pitch*i/rate)*Math.exp(-i/rate/life)
  const gain=ctx.createGain(),box=ctx.createConvolver(),squeeze=ctx.createDynamicsCompressor(),room=ctx.createGain()
  // As ressonâncias somam muito volume.
  gain.gain.value=.047
  box.normalize=false
  box.buffer=wood
  squeeze.threshold.value=-12
  // Folga para os gestos fortes não estourarem.
  room.gain.value=.68
  gain.connect(box).connect(squeeze).connect(room).connect(ctx.destination)
  return gain
}
// Um gesto da mão. Cada corda nova cala a que ainda soava nela.
export function strum(ctx,out,notes,letter,at,ringing){
  const stroke=strokes[letter]
  if(letter==='.')return
  const list=sweep(notes,stroke),gap=stroke.forte?.007:.011
  list.forEach(({midi,string},i)=>{
    const when=at+i*gap,node=ctx.createBufferSource(),gain=ctx.createGain(),tone=ctx.createBiquadFilter()
    const volume=(stroke.forte?1:stroke.sobe?.55:.72)*(stroke.abafa==='toda'?.8:1)*(1-i*.03)
    node.buffer=pluck(ctx,midi)
    tone.type='lowpass'
    tone.frequency.value=stroke.abafa==='toda'?900:stroke.abafa?1400:stroke.sobe?3600:3000
    gain.gain.setValueAtTime(volume,when)
    if(stroke.abafa)gain.gain.setTargetAtTime(0,when+.008,stroke.abafa==='toda'?.018:.075)
    node.connect(tone).connect(gain).connect(out)
    node.start(when)
    if(stroke.abafa)node.stop(when+(stroke.abafa==='toda'?.15:.6))
    ringing[string]?.quiet(when)
    ringing[string]={quiet(time){
      gain.gain.cancelScheduledValues(time)
      gain.gain.setTargetAtTime(0,time,.012)
      node.stop(time+.1)
    }}
  })
  // A mão que abafa cala também as cordas que não tocou.
  if(stroke.abafa==='toda')ringing.forEach((v,s)=>{if(v && !list.some(n=>n.string===s)){v.quiet(at);ringing[s]=null}})
}

const arrow=stroke=>{
  const low=stroke.cordas==='graves',high=stroke.cordas==='agudas'
  // Como na tablatura, as graves ficam embaixo.
  const top=low?20:4,end=high?22:38,tip=stroke.sobe?top:end,back=stroke.sobe?6:-6
  if(stroke.abafa==='toda')return '<path d="M7 15l12 12M19 15L7 27"/>'
  return '<path d="M13 '+top+'V'+end+'M'+(13-6)+' '+(tip+back)+'L13 '+tip+'L'+(13+6)+' '+(tip+back)+'"'+(stroke.abafa?' stroke-dasharray="4 4"':'')+'/>'
}

export function setupStrum({getSong,resize,pause,resume,toast}){
  const panel=$('#strum'),button=$('#strumOpen'),steps=$('#strumSteps'),names=$('#strumName'),chords=$('#strumChord')
  let list=[],current=0,bpm=0,ctx,out,ringing=[],timer=null,frame=0,queue=[],step=0,next=0,resumeVoice=false,slug=null
  const opened=()=>!panel.hidden
  const rhythm=()=>list[current]
  const playing=()=>timer!==null

  function stop(){
    clearInterval(timer)
    cancelAnimationFrame(frame)
    timer=null
    queue=[]
    if(ctx)for(const v of ringing)v?.quiet(ctx.currentTime)
    ringing=[]
    steps.querySelector('.lit')?.classList.remove('lit')
    $('#strumPlay').textContent='Tocar'
  }
  function ahead(){
    // O próximo gesto entra na fila pouco antes, com a hora exata do áudio.
    const notes=strings(chords.value,getSong())
    while(next<ctx.currentTime+.14){
      strum(ctx,out,notes,rhythm().passos[step],next,ringing)
      queue.push({step,at:next})
      next+=timing(rhythm(),bpm).step
      step=(step+1)%rhythm().passos.length
    }
  }
  function light(){
    let now=null
    while(queue[0]?.at<=ctx.currentTime)now=queue.shift()
    if(now){
      steps.querySelector('.lit')?.classList.remove('lit')
      const cell=steps.children[now.step]
      cell.classList.add('lit')
      if(steps.scrollWidth>steps.clientWidth)steps.scrollLeft=cell.offsetLeft-steps.clientWidth/2
    }
    frame=requestAnimationFrame(light)
  }
  let turn=0
  async function play(){
    const mine=++turn
    try{
      ctx??=new AudioContext()
      out??=body(ctx)
      if(ctx.state!=='running')await ctx.resume()
    }catch{return toast('Áudio indisponível neste navegador.')}
    if(mine!==turn || playing() || !opened())return
    // As cordas são geradas antes de começar, para a primeira volta não atrasar.
    for(const midi of strings(chords.value,getSong()))if(midi!=null)pluck(ctx,midi)
    step=0
    next=ctx.currentTime+.08
    ahead()
    timer=setInterval(ahead,30)
    light()
    $('#strumPlay').textContent='Parar'
  }
  function pace(value){
    bpm=Math.max(30,Math.min(240,value))
    $('#strumBpm').textContent=bpm+' bpm'
  }
  function draw(){
    const one=rhythm()
    names.replaceChildren(...list.map((r,i)=>new Option(r.nome,i)))
    names.value=current
    names.disabled=list.length<2
    steps.replaceChildren(...[...one.passos].map((letter,i)=>{
      const cell=document.createElement('li'),stroke=strokes[letter],label=count(one,i)
      cell.innerHTML='<svg viewBox="0 0 26 42" aria-hidden="true">'+(letter==='.'?'':arrow(stroke))+'</svg>'
      if(stroke.forte)cell.classList.add('strong')
      if(label && label!=='e')cell.classList.add('beat')
      const number=document.createElement('small')
      number.textContent=label || '·'
      cell.append(number)
      cell.title=stroke.nome
      cell.ariaLabel=(label && label!=='e'?'Tempo '+label+': ':'')+stroke.nome
      return cell
    }))
    const used=new Set(one.passos),notes=[
      /[bBpP]/.test(one.passos) && 'Seta embaixo: só as cordas graves.',
      /[aAH]/.test(one.passos) && 'Seta em cima: só as agudas.',
      /[mMpP]/.test(one.passos) && 'Tracejada: meio abafada.',
      used.has('x') && '×: abafada.',
      /[DUHP]/.test(one.passos) && 'Grossa: mais forte.']
    $('#strumLegend').textContent=notes.filter(Boolean).join(' ') || 'A mão segue as setas. Os números são os tempos.'
    pace(one.bpm)
  }
  function fill(){
    const song=getSong(),all=[...new Set(chordList(song))].filter(c=>strings(c,song).some(n=>n!=null)),old=chords.value
    chords.replaceChildren(...all.map(c=>new Option(c)))
    if(all.includes(old))chords.value=old
    return all.length>0
  }
  function toggle(open){
    if(open===opened())return
    turn++
    stop()
    panel.hidden=!open
    button.ariaPressed=String(open)
    document.body.classList.toggle('strumming',open)
    if(open)resumeVoice=pause()
    else{
      const again=resumeVoice
      resumeVoice=false
      if(again)resume()
    }
    resize()
  }
  function load(){
    const song=getSong(),found=rhythms(index,song)
    const same=slug===(song.id || song.slug) && found===list
    slug=song.id || song.slug
    const has=found.length>0 && fill()
    button.hidden=!has
    if(!has){list=[];return toggle(false)}
    if(same)return
    stop()
    // Como o piano, a batida fecha quando a música muda.
    list=found
    current=0
    draw()
  }
  button.onclick=()=>{
    if(!button.matches(':focus-visible'))button.blur()
    if(!list.length)return toast('Esta música não tem batida sugerida.')
    toggle(!opened())
  }
  $('#strumClose').onclick=()=>toggle(false)
  $('#strumPlay').onclick=()=>{
    if(playing())stop()
    else play()
  }
  names.onchange=()=>{
    const again=playing()
    stop()
    current=Number(names.value)
    draw()
    if(again)play()
  }
  $('#strumSlow').onclick=()=>pace(bpm-5)
  $('#strumFast').onclick=()=>pace(bpm+5)
  $('#strumBpm').onclick=()=>pace(rhythm().bpm)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
  return {opened,close:()=>toggle(false),load}
}
