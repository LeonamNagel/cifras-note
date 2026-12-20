// Pianinho: toca a melodia do verso no tom escolhido e mostra as teclas.
import {fileFor,lineNotes,sounding,keyboard,noteName,isBlack,frequency} from './melodia.js'
import {songId,read,write} from './catalog.js'

const $=s=>document.querySelector(s)
const speeds=[1,.75,.5]

// Som sintetizado, sem baixar amostras: harmônicos que somem um a um.
function strike(ctx,out,midi,at,long){
  const freq=frequency(midi),voices=[]
  const ring=Math.max(.28,long+.12)
  ;[[1,.5],[2,.22],[3,.1],[4,.05],[5,.025]].forEach(([n,level])=>{
    if(freq*n>9000)return
    const osc=ctx.createOscillator(),gain=ctx.createGain()
    osc.frequency.value=freq*n*(1+.0002*n*n)
    gain.gain.setValueAtTime(0,at)
    gain.gain.linearRampToValueAtTime(level,at+.006)
    gain.gain.exponentialRampToValueAtTime(level*.32,at+.5/Math.sqrt(n))
    gain.gain.setTargetAtTime(0,at+ring,.07)
    osc.connect(gain).connect(out)
    osc.start(at)
    osc.stop(at+ring+.6)
    voices.push(osc)
  })
  return voices
}

export function setupPiano({getSong,getLines,reveal,resize,toast,pause,resume}){
  const panel=$('#piano'),button=$('#pianoOpen'),keys=$('#pianoKeys'),words=$('#pianoWords')
  let ready=null,melody=null,loading=0,line=null,notes=[]
  let ctx,voices=[],timers=[],playing=false,resumeVoice=false
  let speed=1,repeat=false,octave=0
  const opened=()=>!panel.hidden

  async function available(){
    ready??=fetch('./melodias/indice.json',{cache:'no-cache'}).then(r=>r.ok?r.json():[]).catch(()=>[])
    return ready
  }
  const texts=()=>getLines().map(textOf)
  // Só a letra conta, sem os nomes dos acordes.
  function textOf(el){
    const copy=el.cloneNode(true)
    copy.querySelectorAll('[data-chord]').forEach(c=>c.remove())
    return copy.textContent
  }
  function stop(){
    for(const t of timers)clearTimeout(t)
    for(const v of voices)try{v.stop()}catch{}
    timers=[];voices=[];playing=false
    panel.querySelectorAll('.lit').forEach(el=>el.classList.remove('lit'))
    $('#pianoPlay').textContent='Tocar'
  }
  function light(note,on){
    keys.querySelector('[data-midi="'+note.midi+'"]')?.classList.toggle('lit',on)
    const word=words.children[notes.indexOf(note)]
    word?.classList.toggle('lit',on)
    if(on && word)words.scrollLeft=word.offsetLeft-words.clientWidth/2+word.offsetWidth/2
  }
  async function sound(list,rate=1,loop=false){
    stop()
    ctx??=new AudioContext()
    if(ctx.state!=='running')await ctx.resume()
    if(!list.length)return
    const out=ctx.createDynamicsCompressor()
    out.connect(ctx.destination)
    const zero=ctx.currentTime+.06,base=list[0].at
    for(const n of list){
      const at=(n.at-base)/rate,long=n.long/rate
      voices.push(...strike(ctx,out,n.midi,zero+at,long))
      timers.push(setTimeout(()=>light(n,true),60+at*1000))
      timers.push(setTimeout(()=>light(n,false),60+(at+long*.92)*1000))
    }
    const last=list.at(-1)
    timers.push(setTimeout(()=>loop && repeat?play():stop(),60+(last.at-base+last.long)/rate*1000+(loop && repeat?700:250)))
  }
  function play(){
    if(!notes.length)return
    sound(notes,speed,true).then(()=>{playing=true;$('#pianoPlay').textContent='Parar'})
  }
  function draw(){
    keys.replaceChildren()
    words.replaceChildren()
    const note=$('#pianoEmpty')
    note.hidden=notes.length>0
    for(const b of panel.querySelectorAll('[data-needs]'))b.disabled=!notes.length
    if(!notes.length){
      note.textContent=line?'Este verso está sem melodia. Toque em outro.':'Toque em um verso para ouvir a melodia.'
      return
    }
    const {low,high}=keyboard(notes)
    const white=[]
    for(let m=low;m<=high;m++)if(!isBlack(m))white.push(m)
    const used=new Set(notes.map(n=>n.midi)),width=100/white.length
    for(let m=low;m<=high;m++){
      const key=document.createElement('button')
      key.dataset.midi=m
      key.ariaLabel=noteName(m)
      key.className=isBlack(m)?'black':'white'
      if(isBlack(m)){
        key.style.left=(white.indexOf(m-1)+1)*width-width*.31+'%'
        key.style.width=width*.62+'%'
      }else{
        key.style.left=white.indexOf(m)*width+'%'
        key.style.width=width+'%'
      }
      if(used.has(m))key.classList.add('used')
      if(used.has(m) && !isBlack(m))key.textContent=noteName(m)
      if(m===notes[0].midi)key.classList.add('first')
      key.onclick=()=>sound([{at:0,long:.5,midi:m}])
      keys.append(key)
    }
    for(const n of notes){
      const word=document.createElement('button')
      const name=document.createElement('small')
      name.textContent=noteName(n.midi)
      word.append(n.text.trim() || '~',name)
      if(/\s$/.test(n.text))word.classList.add('end')
      word.onclick=()=>sound([n])
      words.append(word)
    }
    words.scrollLeft=0
  }
  function refresh(){
    const all=texts(),index=line?getLines().indexOf(line):-1
    const found=melody && index>=0?lineNotes(melody,all,index):null
    notes=found?sounding(found,melody,getSong(),octave):[]
    getLines().forEach(el=>el.classList.toggle('tuned',opened() && el===line))
    $('#pianoOctave').textContent=octave?(octave>0?'+':'−')+Math.abs(octave)+' oitava':'Oitava'
    $('#pianoTone').textContent='Tom '+(getSong().key || '')
    draw()
  }
  function choose(el){
    stop()
    line=el
    refresh()
    play()
  }
  function step(by){
    const all=getLines(),list=texts()
    for(let i=all.indexOf(line)+by;i>=0 && i<all.length;i+=by)
      if(lineNotes(melody,list,i)){reveal(all[i]);choose(all[i]);return}
  }
  function toggle(open){
    stop()
    panel.hidden=!open
    button.ariaPressed=String(open)
    document.body.classList.toggle('keys',open)
    if(open)resumeVoice=pause()
    else{
      line=null
      getLines().forEach(el=>el.classList.remove('tuned'))
      if(resumeVoice)resume()
      resumeVoice=false
    }
    resize()
    if(open)refresh()
  }
  // Ao trocar de música ou de tom, o verso continua o mesmo se ainda existir.
  async function load(){
    const song=getSong(),turn=++loading
    stop()
    const slug=song.id?null:song.slug
    const list=slug?await available():[]
    if(turn!==loading)return
    const has=!!slug && list.includes(slug.replaceAll('/','--'))
    button.hidden=!has
    if(!has){
      melody=null
      if(opened())toggle(false)
      return
    }
    if(melody?.slug!==slug){
      melody=null;line=null
      octave=read('piano:'+songId(song),0)
      if(!Number.isInteger(octave) || Math.abs(octave)>2)octave=0
      const data=await fetch(fileFor(slug)).then(r=>r.ok?r.json():null).catch(()=>null)
      if(turn!==loading)return
      if(!data?.lines){button.hidden=true;if(opened())toggle(false);return}
      melody={...data,slug}
    }
    if(opened())refresh()
  }
  // As linhas são refeitas a cada paginação. Reencontre a mesma pela âncora.
  function redraw(){
    if(!opened())return
    const old=line?.dataset.anchor
    line=old?getLines().find(el=>el.dataset.anchor===old) || null:null
    if(!line && playing)stop()
    if(playing)getLines().forEach(el=>el.classList.toggle('tuned',el===line))
    else refresh()
  }
  button.onclick=()=>{button.blur();toggle(!opened())}
  $('#pianoClose').onclick=()=>toggle(false)
  $('#pianoBack').onclick=()=>step(-1)
  $('#pianoNext').onclick=()=>step(1)
  $('#pianoPlay').onclick=()=>playing?stop():play()
  $('#pianoFirst').onclick=()=>sound([{...notes[0],long:1.4}])
  $('#pianoSpeed').onclick=()=>{
    speed=speeds[(speeds.indexOf(speed)+1)%speeds.length]
    $('#pianoSpeed').textContent=speed===1?'Normal':Math.round(speed*100)+'%'
    $('#pianoSpeed').ariaLabel='Velocidade '+(speed===1?'normal':Math.round(speed*100)+'%')
    if(playing)play()
  }
  $('#pianoRepeat').onclick=()=>{
    repeat=!repeat
    $('#pianoRepeat').ariaPressed=String(repeat)
  }
  const shift=by=>{
    const next=Math.max(-2,Math.min(2,octave+by))
    if(next===octave)return
    octave=next
    if(!write('piano:'+songId(getSong()),octave))toast('Sem espaço para salvar a oitava.')
    stop()
    refresh()
  }
  $('#pianoDown').onclick=()=>shift(-1)
  $('#pianoUp').onclick=()=>shift(1)
  return {load,redraw,choose,opened}
}
