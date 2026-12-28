// Aquecimento de voz: um exercício por vez, com o pianinho dando as notas.
import {plans,lows,validWarmup,bases,notesOf,roundTime,minutes,seconds,syllable} from './exercicios.js'
import {noteName,isBlack,frequency} from './melodia.js'
import {loadBank,room,strike,hold} from './piano.js'
import {read,write} from './catalog.js'

const $=s=>document.querySelector(s)

export function setupWarmup({pause,resume}){
  const dialog=$('#warmup'),start=$('#warmStart'),exercise=$('#warmExercise'),keys=$('#warmKeys'),status=$('#warmStatus'),again=$('#warmPlay'),air=$('#warmAir'),balloon=air.firstElementChild,count=air.lastElementChild
  const kept=read('warmup',null)
  let {plan,low}=validWarmup(kept)?kept:{plan:'quick',low:48}
  let at=0,ctx,out,voices=[],timers=[],turn=0,playing=false,paused=false
  const list=()=>plans[plan].list

  function stop(){
    turn++
    timers.forEach(clearTimeout)
    voices.forEach(v=>{try{v.stop()}catch{}})
    timers=[];voices=[];playing=false
    balloon.getAnimations().forEach(a=>a.cancel())
    count.textContent=''
    again.textContent='Repetir'
    keys.querySelectorAll('.lit').forEach(el=>el.classList.remove('lit'))
  }
  const later=(time,go)=>timers.push(setTimeout(go,Math.max(0,time*1000)))
  const say=(text,small='')=>{status.firstElementChild.textContent=text;status.lastElementChild.textContent=small}
  function done(){
    stop()
    const last=at===list().length-1
    say(last?'Voz aquecida':'Pronto',last?'':'A seguir: '+list()[at+1].name)
    $('#warmNext').focus()
  }
  // A voz desliza: um tom só, que escorrega de uma nota à outra.
  function glide(notes,zero){
    const from=zero+notes[0].at,end=zero+notes.at(-1).at
    const {node,gain}=hold(ctx,out.lead,notes[0].midi,from,end,2.4)
    node.frequency.setValueAtTime(frequency(notes[0].midi),from)
    for(const n of notes.slice(1))node.frequency.exponentialRampToValueAtTime(frequency(n.midi),zero+n.at)
    gain.gain.setTargetAtTime(0,end,.09)
    node.start(from)
    node.stop(end+.8)
    return {stop(){
      const now=ctx.currentTime
      gain.gain.cancelScheduledValues(now)
      gain.gain.setTargetAtTime(0,now,.02)
      node.stop(now+.15)
    }}
  }
  function light(midi,from,long){
    const key=keys.querySelector('[data-midi="'+midi+'"]')
    later(from,()=>key?.classList.add('lit'))
    later(from+long*.92,()=>key?.classList.remove('lit'))
  }
  function round(item,rounds,i,zero,buffers){
    if(i===rounds.length)return done()
    // O que já soou não precisa mais ser parado.
    timers=[]
    voices=[]
    const base=rounds[i],notes=notesOf(item,base),wait=zero-ctx.currentTime
    say(i?'Cante junto: “'+syllable(item,i)+'”':'Primeiro, só ouça',noteName(base)+(i?' · '+i+' de '+(rounds.length-1):''))
    mark(notes)
    for(const step of item.chord || [0,4,7])voices.push(...strike(ctx,out.back,buffers,base+step,zero,.8,.45))
    if(item.slide)voices.push(glide(notes,zero))
    for(const n of notes){
      if(!item.slide)voices.push(...strike(ctx,out.lead,buffers,n.midi,zero+n.at,n.long,1,true))
      light(n.midi,wait+n.at,item.slide?.4:n.long)
    }
    const next=zero+roundTime(item)
    later(next-ctx.currentTime-.05,()=>round(item,rounds,i+1,next,buffers))
  }
  // Enche e esvazia no tempo da respiração, com os segundos que faltam.
  const size=full=>'scale('+(.3+.7*full)+')'
  function blow(from,to,long){
    balloon.getAnimations().forEach(a=>a.cancel())
    balloon.animate({transform:[size(from),size(to)]},{duration:long*1000,easing:'ease-in-out',fill:'forwards'})
    count.textContent=long
    for(let s=1;s<long;s++)later(s,()=>{count.textContent=long-s})
  }
  function breathe(item,i=0){
    if(i===item.cues.length*item.times)return done()
    const [text,long,full]=item.cues[i%item.cues.length]
    say(text,Math.floor(i/item.cues.length)+1+' de '+item.times)
    blow(i?item.cues.at((i-1)%item.cues.length)[2]:0,full,long)
    later(long,()=>breathe(item,i+1))
  }
  async function play(){
    stop()
    const mine=turn,item=list()[at]
    playing=true
    again.textContent='Parar'
    if(!item.steps)return breathe(item)
    say('Preparando o piano…')
    // No iPhone, o áudio só inicia se for criado durante o toque.
    ctx??=new AudioContext()
    out??=room(ctx)
    const bank=loadBank(ctx)
    if(ctx.state!=='running')await ctx.resume()
    const buffers=await Promise.race([bank,new Promise(r=>setTimeout(r,2500))])
    if(mine!==turn)return
    const [first,...rest]=bases(item,low)
    round(item,[first,first,...rest],0,ctx.currentTime+.1,buffers)
  }
  function mark(notes){
    const used=new Set(notes.map(n=>n.midi))
    for(const key of keys.children)key.classList.toggle('used',used.has(+key.dataset.midi))
  }
  // O teclado cobre o exercício inteiro, para as teclas não andarem de lugar.
  function board(item){
    keys.replaceChildren()
    keys.hidden=!item.steps
    air.hidden=!!item.steps
    if(!item.steps)return
    let from=low,to=Math.max(low+item.rise+Math.max(...item.steps),low+17)
    if(isBlack(from))from--
    if(isBlack(to))to++
    const white=[]
    for(let m=from;m<=to;m++)if(!isBlack(m))white.push(m)
    const width=100/white.length
    for(let m=from;m<=to;m++){
      const key=document.createElement('span')
      key.dataset.midi=m
      key.className=isBlack(m)?'black':'white'
      key.style.left=(isBlack(m)?(white.indexOf(m-1)+1)*width-width*.31:white.indexOf(m)*width)+'%'
      key.style.width=width*(isBlack(m)?.62:1)+'%'
      if(!isBlack(m))key.textContent=noteName(m)
      keys.append(key)
    }
    mark(notesOf(item,low))
  }
  function show(index){
    at=index
    const item=list()[at]
    start.hidden=true
    exercise.hidden=false
    $('#warmStep').textContent=(at+1)+' de '+list().length
    $('#warmName').textContent=item.name
    $('#warmHow').textContent=item.how
    $('#warmNext').textContent=at===list().length-1?'Terminar':'Próximo'
    board(item)
    play()
  }
  function menu(){
    stop()
    start.hidden=false
    exercise.hidden=true
    for(const b of $('#warmPlan').children)b.ariaPressed=String(b.value===plan)
    for(const b of $('#warmLow').children)b.ariaPressed=String(+b.value===low)
    const {name,where}=lows.find(l=>l.midi===low)
    $('#warmTip').textContent='No violão, '+name+' é a '+where+'. A base sobe de meio em meio tom e volta até ela. Ardeu ou doeu, pare.'
    $('#warmList').replaceChildren(...list().map((item,i)=>{
      const li=document.createElement('li'),button=document.createElement('button'),time=document.createElement('small')
      const long=seconds(item)
      time.textContent=long<55?Math.round(long/10)*10+' s':(long/60).toFixed(1).replace('.',',').replace(',0','')+' min'
      button.append(i+1+'. '+item.name,time)
      button.onclick=()=>show(i)
      li.append(button)
      return li
    }))
  }
  const choose=change=>{
    ({plan,low}={plan,low,...change})
    write('warmup',{plan,low})
    menu()
  }
  const option=(value,text,go)=>{
    const button=document.createElement('button')
    button.value=value
    button.textContent=text
    button.onclick=go
    return button
  }
  $('#warmPlan').append(...Object.keys(plans).map(key=>option(key,plans[key].label+' · '+minutes(key)+' min',()=>choose({plan:key}))))
  $('#warmLow').append(...lows.map(({midi,name})=>option(midi,name,()=>choose({low:midi}))))
  $('#warmGo').onclick=()=>show(0)
  again.onclick=()=>{
    if(!playing)return play()
    stop()
    say('Parado')
  }
  $('#warmBack').onclick=()=>at?show(at-1):menu()
  $('#warmAll').onclick=menu
  $('#warmNext').onclick=()=>at<list().length-1?show(at+1):dialog.close()
  $('#openWarmup').onclick=()=>{
    $('#openWarmup').closest('dialog')?.close()
    paused=pause()
    menu()
    dialog.showModal()
  }
  dialog.addEventListener('close',()=>{
    stop()
    if(paused && !document.hidden)resume()
    paused=false
  })
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden || !playing)return
    stop()
    say('Parado')
  })
}
