// Pianinho: toca a melodia do verso no tom escolhido e mostra as teclas.
import {fileFor,lineNotes,stride,sounding,keyboard,noteName,isBlack,frequency,harmonyOf,voicing} from './melodia.js'
import {songId,read,write} from './catalog.js'

const $=s=>document.querySelector(s)
const speeds=[1,.75,.5]

// Som sintetizado, sem baixar amostras: harmônicos que somem um a um.
function strike(ctx,out,midi,at,long,volume=1){
  const freq=frequency(midi),voices=[]
  const ring=Math.max(.28,long+.12)
  ;[[1,.5],[2,.22],[3,.1],[4,.05],[5,.025]].forEach(([n,level])=>{
    if(freq*n>9000)return
    const osc=ctx.createOscillator(),gain=ctx.createGain()
    osc.frequency.value=freq*n*(1+.0002*n*n)
    gain.gain.setValueAtTime(0,at)
    gain.gain.linearRampToValueAtTime(level*volume,at+.006)
    gain.gain.exponentialRampToValueAtTime(level*volume*.32,at+.5/Math.sqrt(n))
    gain.gain.setTargetAtTime(0,at+ring,.07)
    osc.connect(gain).connect(out)
    osc.start(at)
    osc.stop(at+ring+.6)
    voices.push(osc)
  })
  return voices
}

export function setupPiano({getSong,getRows,getPosition,reveal,tune,resize,toast,pause,resume}){
  const panel=$('#piano'),button=$('#pianoOpen'),keys=$('#pianoKeys'),words=$('#pianoWords')
  let ready=null,melody=null,loading=0,line=null,notes=[],chords=[]
  let ctx,voices=[],timers=[],playing=false,resumeVoice=false
  let speed=1,repeat=false,octave=0,started=0
  let mode=read('pianoMode','melody')
  if(!['melody','both','harmony'].includes(mode))mode='melody'
  const opened=()=>!panel.hidden
  const getLines=()=>getRows().filter(el=>el.matches('.line'))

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
  function harmony(){
    const copy=line.cloneNode(true),rows=getRows()
    copy.querySelectorAll('[data-chord]').forEach(c=>c.replaceWith('['+c.dataset.chord+']'))
    const past=rows.slice(0,rows.indexOf(line)).flatMap(el=>[...el.querySelectorAll('[data-chord]')]).at(-1)
    return harmonyOf(copy.textContent,notes,past?.dataset.chord)
      .map(c=>({...c,keys:voicing(c.chord,getSong())})).filter(c=>c.keys)
  }
  // Na emenda de versos, a última nota termina de soar sozinha.
  function stop(ringing=false){
    for(const t of timers)clearTimeout(t)
    if(!ringing)for(const v of voices)try{v.stop()}catch{}
    timers=[];voices=[];playing=false;started++
    keys.querySelectorAll('.chord').forEach(el=>el.classList.remove('chord'))
    for(const root of [panel,line])root?.querySelectorAll('.lit').forEach(el=>el.classList.remove('lit'))
    $('#pianoPlay').textContent='Tocar'
  }
  const key=midi=>keys.querySelector('[data-midi="'+midi+'"]')
  function light(note,on){
    if(mode!=='harmony')key(note.midi)?.classList.toggle('lit',on)
    const word=words.children[notes.indexOf(note)]
    word?.classList.toggle('lit',on)
    if(on && word)words.scrollLeft=word.offsetLeft-words.clientWidth/2+word.offsetWidth/2
  }
  // O acorde acende também na cifra, para a mão do violão acompanhar.
  function lightChord(chord,on){
    for(const midi of chord.keys.notes)key(midi)?.classList.toggle('chord',on)
    line?.querySelectorAll('[data-chord]')[chord.index]?.classList.toggle('lit',on)
  }
  // Com verse, toca o verso. Sem ele, é só uma nota tocada à mão.
  async function sound(list,back=[],rate=1,verse=false){
    stop(verse==='next')
    verse=!!verse
    playing=verse
    if(verse)$('#pianoPlay').textContent='Parar'
    ctx??=new AudioContext()
    const turn=++started
    if(ctx.state!=='running')await ctx.resume()
    if(turn!==started)return
    const out=ctx.createDynamicsCompressor()
    out.connect(ctx.destination)
    const all=[...list,...back],base=Math.min(...all.map(n=>n.at)),zero=ctx.currentTime+.06
    const sung=Math.max(...list.map(n=>n.at+n.long)),following=verse && !repeat?ahead(1):null
    // Com outro verso na sequência, os acordes que sobram cabem até ele.
    const end=following?base+stride(melody,texts(),getLines().indexOf(line),getLines().indexOf(following),sung-base):
      Math.max(...all.map(n=>n.at+n.long))
    back=back.filter(c=>c.at<end-.1).map(c=>({...c,long:Math.min(c.long,end-c.at)}))
    const plan=(n,show)=>{
      const at=(n.at-base)/rate
      timers.push(setTimeout(()=>show(n,true),60+at*1000))
      timers.push(setTimeout(()=>show(n,false),60+(at+n.long/rate*.92)*1000))
      return zero+at
    }
    for(const n of list){
      const at=plan(n,light)
      if(!verse || mode!=='harmony')voices.push(...strike(ctx,out,n.midi,at,n.long/rate))
    }
    for(const c of back){
      const at=plan(c,lightChord),volume=mode==='both'?.3:.5
      ;[c.keys.bass,...c.keys.notes].forEach((midi,i)=>voices.push(...strike(ctx,out,midi,at+i*.012,c.long/rate,volume)))
    }
    const wait=(end-base)/rate*1000
    timers.push(setTimeout(()=>{
      if(verse && repeat)return play()
      const next=verse && ahead(1)
      if(next)advance(next)
      else stop()
    },wait+(following?0:repeat?760:310)))
  }
  function play(chained=false){
    if(notes.length)sound(notes,mode==='melody'?[]:chords,speed,chained?'next':true)
  }
  // Sem pausa nem repetição, a música segue verso a verso até o fim.
  function advance(el){
    stop(true)
    line=el
    playing=true
    reveal(el)
    refresh()
    play(true)
  }
  function ahead(by){
    const all=getLines(),list=texts()
    for(let i=all.indexOf(line)+by;i>=0 && i<all.length;i+=by)if(lineNotes(melody,list,i))return all[i]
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
    const sung=mode==='harmony'?[]:notes,held=mode==='melody'?[]:chords.flatMap(c=>c.keys.notes.map(midi=>({midi})))
    const {low,high}=keyboard(sung.length || held.length?[...sung,...held]:notes)
    const white=[]
    for(let m=low;m<=high;m++)if(!isBlack(m))white.push(m)
    const used=new Set(sung.map(n=>n.midi)),width=100/white.length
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
      if(m===sung[0]?.midi)key.classList.add('first')
      key.onclick=()=>sound([{at:0,long:.5,midi:m}])
      keys.append(key)
    }
    for(const n of notes){
      const word=document.createElement('button')
      const name=document.createElement('small')
      // Só harmonia não entrega a nota, para a pessoa achar de ouvido.
      name.textContent=mode==='harmony'?'':noteName(n.midi)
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
    const {key:tone,shift}=getSong()
    $('#pianoTone').textContent='Tom '+(tone || '')+(shift?' ('+(shift>0?'+':'−')+Math.abs(shift)+')':'')
    chords=notes.length?harmony():[]
    for(const b of $('#pianoMode').children)b.ariaPressed=String(b.value===mode)
    draw()
  }
  function choose(el){
    stop()
    line=el
    refresh()
    play()
  }
  function step(by){
    const el=ahead(by)
    if(!el)return
    reveal(el)
    choose(el)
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
    if(!open)return
    // Já abra com um verso pronto: o atual ou o primeiro adiante com melodia.
    const all=getLines(),list=texts()
    const here=Math.max(0,all.findIndex(el=>el.dataset.anchor===getPosition()))
    const has=(_,i)=>lineNotes(melody,list,i)
    line=all.find((el,i)=>i>=here && has(el,i)) || all.find(has) || null
    refresh()
    if(line)reveal(line)
  }
  // Ao trocar de música ou de tom, o verso continua o mesmo se ainda existir.
  async function load(){
    const song=getSong(),turn=++loading
    stop()
    const slug=song.id?null:song.slug
    // O piano só aparece quando pedido: trocar de música fecha.
    if(opened() && melody?.slug!==slug)toggle(false)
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
  button.onclick=()=>{
    button.blur()
    // O atalho P chega aqui mesmo com o botão escondido.
    if(!melody)return toast('Esta música ainda não tem melodia no piano.')
    toggle(!opened())
  }
  $('#pianoClose').onclick=()=>toggle(false)
  $('#pianoBack').onclick=()=>step(-1)
  $('#pianoNext').onclick=()=>step(1)
  $('#pianoPlay').onclick=()=>playing?stop():play()
  $('#pianoMode').onclick=e=>{
    const next=e.target.closest('button')?.value
    if(!next || next===mode)return
    const again=playing
    stop()
    mode=next
    write('pianoMode',mode)
    refresh()
    if(again)play()
  }
  $('#pianoMore').onclick=()=>{
    const extra=$('#pianoExtra')
    extra.hidden=!extra.hidden
    $('#pianoMore').ariaExpanded=String(!extra.hidden)
    resize()
  }
  $('#pianoSpeed').onclick=()=>{
    speed=speeds[(speeds.indexOf(speed)+1)%speeds.length]
    $('#pianoSpeed').textContent='Velocidade '+speed*100+'%'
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
  // O mesmo ajuste do botão Tom, com o Capo fácil e o tom salvo por versão.
  // Se o verso estava tocando, recomeça no tom novo.
  async function retune(by){
    const again=playing
    tune(by)
    await new Promise(r=>setTimeout(r))
    if(!opened() || !line)return
    refresh()
    reveal(line)
    if(again)play()
  }
  $('#pianoFlat').onclick=()=>retune(-1)
  $('#pianoSharp').onclick=()=>retune(1)
  $('#pianoDown').onclick=()=>shift(-1)
  $('#pianoUp').onclick=()=>shift(1)
  return {load,redraw,choose,opened}
}
