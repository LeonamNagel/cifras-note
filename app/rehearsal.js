import {read,write,songId} from './catalog.js'
import {chordList} from './harmony.js'
import {progression,sectionKind} from './layout.js'

const $=s=>document.querySelector(s)
const pad=i=>String(i+1).padStart(2,'0')
function label(part){
  const first=part.lines.find(l=>/[a-z]{3}/i.test(l))
  const lyric=first?.replace(/\[[^\]]+\]/g,'').trim()
  return lyric || part.chords || ''
}

export function rehearsal({getSong,navigate,repeat,toast}){
  const form=$('#rehearsal'),part=$('#part'),meter=$('#tempo')
  let index=0,loop=null,practice,context,timer,tick
  const key=()=> 'practice:'+songId(getSong())
  const current=()=>getSong().variant+'-'+part.value
  const save=()=>{if(!write(key(),practice))toast('Sem espaço para salvar o ensaio.')}
  function update(i){
    index=i
    const section=getSong().sections[i]
    if(!section)return
    $('#map span').textContent=pad(i)+'  '+section.title
    const markers=$('#markers').children
    for(let n=0;n<markers.length;n++){
      markers[n].classList.toggle('past',n<i)
      markers[n].classList.toggle('now',n===i)
      markers[n].classList.toggle('hard',!!practice.hard[getSong().variant+'-'+n])
    }
  }
  function reset(i=0,keep=false){
    if(!keep){stop();loop=null}
    const song=getSong()
    practice={notes:{},hard:{},chords:[],status:'',...read(key(),{})}
    $('#endLoop').hidden=loop===null
    const list=$('#sectionList'),markers=$('#markers')
    list.replaceChildren()
    markers.replaceChildren()
    part.replaceChildren()
    song.sections.forEach((s,i)=>{
      const text=pad(i)+'  '+s.title
      const btn=document.createElement('button')
      btn.textContent=text
      const sub=document.createElement('small')
      sub.textContent=label(s)
      btn.append(sub)
      btn.onclick=()=>{$('#sections').close();go(i)}
      btn.dataset.kind=sectionKind(s.title)
      list.append(btn)
      const segment=document.createElement('button')
      segment.title=text
      segment.ariaLabel=text
      segment.style.flexGrow=Math.min(8,Math.max(s.lines.length,1))
      segment.onclick=()=>go(i)
      markers.append(segment)
      part.add(new Option(text+' · '+label(s),i))
    })
    update(i)
  }
  function go(i){
    if(loop!==null && loop!==i){loop=null;repeat(null)}
    $('#endLoop').hidden=loop===null
    navigate(i)
  }
  $('#map').onclick=()=>{
    const list=$('#sectionList')
    for(const [i,b] of Array.from(list.children).entries()){
      b.classList.toggle('now',i===index)
      b.classList.toggle('hard',!!practice.hard[getSong().variant+'-'+i])
    }
    $('#sections').showModal()
    list.children[index]?.scrollIntoView({block:'center'})
  }
  function mark(){
    for(const c of document.querySelectorAll('main [data-chord]'))c.classList.toggle('study',practice.chords.includes(c.dataset.chord))
  }
  function study(c){
    const add=!practice.chords.includes(c)
    if(add)practice.chords.push(c)
    else practice.chords=practice.chords.filter(ch=>ch!==c)
    save()
    mark()
    toast(c+(add?' marcado para ensaio':' removido do ensaio'))
    return add
  }
  function change(){
    $('#memo').value=practice.notes[current()] || ''
    $('#difficult').ariaPressed=String(!!practice.hard[current()])
    $('#difficult').textContent=practice.hard[current()]?'Marcado difícil':'Marcar difícil'
    $('#isolate').textContent=loop===Number(part.value)?'Sair da repetição':'Repetir trecho'
    const song=getSong()
    const chords=chordList({...song,sections:[{...song.sections[Number(part.value)],times:1}]})
    const box=$('#changes')
    box.replaceChildren()
    if(chords.length){
      const caption=document.createElement('small')
      caption.textContent='Transições · toque em um acorde'
      box.append(caption)
      box.insertAdjacentHTML('beforeend',progression(chords.join(' ')))
    }
    if(practice.chords.length){
      const title=document.createElement('small')
      title.textContent='Para estudar'
      box.append(title)
      box.insertAdjacentHTML('beforeend',progression(practice.chords.join(' ')))
    }
  }
  $('#practice').onclick=()=>{
    part.value=index
    $('#studyState').value=practice.status
    meter.value=practice.bpm || 90
    $('#bpm').textContent=meter.value+' bpm'
    change()
    form.showModal()
  }
  part.onchange=change
  $('#memo').oninput=e=>{practice.notes[current()]=e.target.value;save()}
  $('#studyState').onchange=e=>{practice.status=e.target.value;save()}
  $('#difficult').onclick=()=>{practice.hard[current()]=!practice.hard[current()];save();change();update(index)}
  function isolate(i){
    form.close()
    loop=i
    $('#endLoop').hidden=i===null
    repeat(i)
    navigate(i ?? index)
  }
  $('#isolate').onclick=()=>isolate(loop===Number(part.value)?null:Number(part.value))
  $('#endLoop').onclick=()=>isolate(null)
  // Uma pausa inicia uma nova contagem. A média suaviza a variação da mão.
  let taps=[]
  $('#bpm').onclick=()=>{
    const now=performance.now()
    if(now-taps.at(-1)>1600)taps=[]
    taps.push(now)
    if(taps.length>5)taps.shift()
    if(taps.length===1){
      $('#bpm').textContent='De novo'
      setTimeout(()=>{
        if(taps.at(-1)===now)$('#bpm').textContent=meter.value+' bpm'
      },1600)
      return
    }
    meter.value=Math.round(60000*(taps.length-1)/(now-taps[0]))
    meter.oninput()
  }
  function stop(){
    clearInterval(timer)
    timer=null
    $('#beat').textContent='Metrônomo'
    $('#stopBeat').hidden=true
  }
  function schedule(){
    while(tick<context.currentTime+.1){
      const sound=context.createOscillator(),gain=context.createGain()
      sound.frequency.value=950
      gain.gain.setValueAtTime(.09,tick)
      gain.gain.exponentialRampToValueAtTime(.0001,tick+.04)
      sound.connect(gain).connect(context.destination)
      sound.start(tick)
      sound.stop(tick+.05)
      tick+=60/Number(meter.value)
    }
  }
  meter.oninput=()=>{
    practice.bpm=Number(meter.value)
    $('#bpm').textContent=meter.value+' bpm'
    $('#stopBeat').textContent='■ '+meter.value
    save()
  }
  $('#beat').onclick=async()=>{
    if(timer)return stop()
    try{
      context??=new AudioContext()
      await context.resume()
      tick=context.currentTime+.03
      schedule()
      timer=setInterval(schedule,40)
      $('#beat').textContent='Parar'
      $('#stopBeat').hidden=false
      meter.oninput()
    }catch{stop();toast('Áudio indisponível neste navegador.')}
  }
  $('#stopBeat').onclick=stop
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
  return {reset,update,mark,study,get loop(){return loop},get index(){return index}}
}
