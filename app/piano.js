// Pianinho: toca a melodia do verso no tom escolhido e mostra as teclas.
import {fileFor,lineNotes,stride,sounding,keyboard,noteName,isBlack,frequency,harmonyOf,voicing} from './melodia.js'
import {songId,read,write} from './catalog.js'

const $=s=>document.querySelector(s)
const speeds=[1,.75,.5]

// Piano de verdade: amostras do Salamander Grand Piano, uma a cada três
// semitons, de Lá 1 a Dó 7. As notas do meio saem da vizinha mais próxima.
const roots=[]
for(let m=33;m<=96;m+=3)roots.push(m)
const sampleFile=midi=>'./app/piano/'+{9:'A',0:'C',3:'Ds',6:'Fs'}[midi%12]+(Math.floor(midi/12)-1)+'.mp3'
let bank=null
export function loadBank(ctx){
  bank??=Promise.all(roots.map(midi=>fetch(sampleFile(midi)).then(r=>r.ok?r.arrayBuffer():Promise.reject())
    .then(data=>ctx.decodeAudioData(data)).then(buffer=>(buffer.root=midi,buffer)).catch(()=>null)))
    .then(list=>list.filter(Boolean))
  return bank
}
// Enquanto as amostras não chegam, um som de reserva: harmônicos de piano
// num só oscilador, com o brilho caindo depois do ataque.
function synth(ctx,out,midi,at,end,volume){
  const freq=frequency(midi),osc=ctx.createOscillator(),tone=ctx.createBiquadFilter(),gain=ctx.createGain()
  const levels=[0,1,.5,.28,.16,.1,.06,.035,.02]
  osc.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(levels.length),Float32Array.from(levels)))
  osc.frequency.value=freq
  tone.type='lowpass'
  tone.frequency.setValueAtTime(Math.min(12000,freq*9),at)
  tone.frequency.exponentialRampToValueAtTime(Math.min(8000,freq*2.5),at+.7)
  gain.gain.setValueAtTime(0,at)
  gain.gain.linearRampToValueAtTime(.32*volume,at+.005)
  gain.gain.setTargetAtTime(.1*volume,at+.005,.5)
  gain.gain.setValueAtTime(.1*volume,end)
  osc.connect(tone).connect(gain).connect(out)
  return {node:osc,gain}
}
// O piano marca bem o começo da nota, mas logo some. Para aprender a melodia,
// um tom suave e limpo, quase só a fundamental, segura a nota até o fim,
// como a voz faz. Sem vibrato, para a altura ficar clara.
export function hold(ctx,out,midi,at,end,volume){
  const freq=frequency(midi),osc=ctx.createOscillator(),tone=ctx.createBiquadFilter(),gain=ctx.createGain()
  const levels=[0,1,.3,.1,.04]
  osc.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(levels.length),Float32Array.from(levels)))
  osc.frequency.value=freq
  tone.type='lowpass'
  tone.frequency.value=Math.min(6000,freq*4)
  gain.gain.setValueAtTime(0,at)
  gain.gain.linearRampToValueAtTime(.11*volume,at+.06)
  gain.gain.setValueAtTime(.11*volume,end)
  osc.connect(tone).connect(gain).connect(out)
  return {node:osc,gain}
}
export function strike(ctx,out,buffers,midi,at,long,volume=1,sing=false){
  // Solta a tecla no fim da nota, com o abafador.
  const end=at+Math.max(.25,long+.08)
  const buffer=buffers?.reduce((a,b)=>Math.abs(b.root-midi)<Math.abs(a.root-midi)?b:a,buffers[0])
  const voices=[]
  if(buffer){
    const node=ctx.createBufferSource(),gain=ctx.createGain()
    node.buffer=buffer
    node.playbackRate.value=2**((midi-buffer.root)/12)
    gain.gain.value=volume
    gain.gain.setValueAtTime(volume,end)
    node.connect(gain).connect(out)
    voices.push({node,gain})
  }else voices.push(synth(ctx,out,midi,at,end,volume))
  if(sing)voices.push(hold(ctx,out,midi,at,end,volume))
  for(const voice of voices){
    voice.gain.gain.setTargetAtTime(0,end,.09)
    voice.node.start(at)
    voice.node.stop(end+.8)
  }
  return voices.map(voice=>({stop(){
    // Parar no meio abafa rápido, sem estalo.
    const now=ctx.currentTime
    voice.gain.gain.cancelScheduledValues(now)
    voice.gain.gain.setTargetAtTime(0,now,.02)
    voice.node.stop(now+.15)
  }}))
}
// Uma sala pequena: um eco curto, feito de ruído que se apaga. A melodia
// passa quase seca, à frente, e os acordes ficam mais ao fundo.
export function room(ctx){
  const lead=ctx.createGain(),back=ctx.createGain(),squeeze=ctx.createDynamicsCompressor(),hall=ctx.createConvolver()
  const near=ctx.createGain(),far=ctx.createGain()
  const size=Math.round(ctx.sampleRate*1.6),impulse=ctx.createBuffer(2,size,ctx.sampleRate)
  for(let c=0;c<2;c++){
    const data=impulse.getChannelData(c)
    for(let i=0;i<size;i++)data[i]=(Math.random()*2-1)*(1-i/size)**3.2
  }
  hall.buffer=impulse
  lead.gain.value=1.7
  back.gain.value=1.3
  near.gain.value=.05
  far.gain.value=.18
  squeeze.threshold.value=-14
  squeeze.ratio.value=4
  squeeze.connect(ctx.destination)
  hall.connect(squeeze)
  lead.connect(squeeze)
  lead.connect(near).connect(hall)
  back.connect(squeeze)
  back.connect(far).connect(hall)
  return {lead,back}
}

export function setupPiano({getSong,getRows,getPosition,reveal,tune,resize,toast,pause,resume}){
  const panel=$('#piano'),button=$('#pianoOpen'),keys=$('#pianoKeys'),words=$('#pianoWords')
  let ready=null,melody=null,loading=0,line=null,notes=[],chords=[]
  let ctx,out,voices=[],timers=[],playing=false,resumeVoice=false
  let speed=1,repeat=false,octave=0,started=0,phrase=0
  let mode=read('pianoMode','melody')
  if(!['melody','both','harmony'].includes(mode))mode='melody'
  const opened=()=>!panel.hidden
  // Melodia corrida: a voz inteira em frases, sem saber qual verso é qual.
  // Toca do começo ao fim, só a melodia, no tom da cifra.
  const whole=()=>!!melody?.phrases && !melody.lines
  const playMode=()=>whole()?'melody':mode
  // O som nasce no primeiro clique, e as amostras já começam a carregar.
  function wake(){
    ctx??=new AudioContext()
    out??=room(ctx)
    loadBank(ctx)
  }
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
    if(playMode()!=='harmony')key(note.midi)?.classList.toggle('lit',on)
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
    const turn=++started
    wake()
    if(ctx.state!=='running')await ctx.resume()
    // Na primeira vez, espere as amostras um pouco. Sem elas, vai o som de reserva.
    const buffers=await Promise.race([loadBank(ctx),new Promise(r=>setTimeout(r,2500))])
    if(turn!==started)return
    const all=[...list,...back],base=Math.min(...all.map(n=>n.at)),zero=ctx.currentTime+.06
    const sung=Math.max(...list.map(n=>n.at+n.long)),following=verse && !repeat?ahead(1):null
    // Com outro verso na sequência, os acordes que sobram cabem até ele.
    const end=following?base+gapTo(following,sung-base):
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
      if(!verse || playMode()!=='harmony')voices.push(...strike(ctx,out.lead,buffers,n.midi,at,n.long/rate,1,true))
    }
    for(const c of back){
      const at=plan(c,lightChord),volume=mode==='both'?.24:.5
      ;[c.keys.bass,...c.keys.notes].forEach((midi,i)=>voices.push(...strike(ctx,out.back,buffers,midi,at+i*.012,c.long/rate,i?volume:volume*1.15)))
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
    if(notes.length)sound(notes,playMode()==='melody'?[]:chords,speed,chained?'next':true)
  }
  // Espera até o começo do trecho seguinte, como em stride.
  function gapTo(following,long){
    if(following.phrase===undefined)return stride(melody,texts(),getLines().indexOf(line),getLines().indexOf(following),long)
    const gap=melody.phrases[following.phrase].at-melody.phrases[phrase].at
    return gap>=long-.15?Math.min(gap,long+2.5):long+.35
  }
  // Sem pausa nem repetição, a música segue verso a verso até o fim.
  function advance(el){
    stop(true)
    if(el.phrase!==undefined){
      phrase=el.phrase
      playing=true
      refresh()
      return play(true)
    }
    line=el
    playing=true
    reveal(el)
    refresh()
    play(true)
  }
  function ahead(by){
    if(whole())return melody.phrases[phrase+by]?{phrase:phrase+by}:undefined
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
      note.textContent=whole()?'Esta melodia está vazia.':line?'Este verso está sem melodia. Toque em outro.':'Toque em um verso para ouvir a melodia.'
      return
    }
    const sung=playMode()==='harmony'?[]:notes,held=playMode()==='melody'?[]:chords.flatMap(c=>c.keys.notes.map(midi=>({midi})))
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
      name.textContent=playMode()==='harmony'?'':noteName(n.midi)
      word.append(n.text.trim() || (whole()?'':'~'),name)
      if(/\s$/.test(n.text))word.classList.add('end')
      word.onclick=()=>sound([n])
      words.append(word)
    }
    words.scrollLeft=0
  }
  function refresh(){
    const all=texts(),index=line?getLines().indexOf(line):-1
    const found=whole()?melody.phrases[phrase]?.notes:melody && index>=0?lineNotes(melody,all,index):null
    notes=found?sounding(found,melody,getSong(),octave):[]
    getLines().forEach(el=>el.classList.toggle('tuned',opened() && el===line))
    $('#pianoOctave').textContent=octave?(octave>0?'+':'−')+Math.abs(octave)+(Math.abs(octave)===1?' oitava':' oitavas'):'Oitava'
    const {key:tone,shift}=getSong()
    $('#pianoTone').textContent='Tom '+(tone || '')+(shift?' ('+(shift>0?'+':'−')+Math.abs(shift)+')':'')
    chords=notes.length && !whole()?harmony():[]
    for(const b of $('#pianoMode').children)b.ariaPressed=String(b.value===mode)
    // Sem verso, não há acordes para tocar junto.
    $('#pianoMode').hidden=whole()
    draw()
  }
  function choose(el){
    stop()
    if(!whole())line=el
    refresh()
    play()
  }
  function step(by){
    const el=ahead(by)
    if(!el)return
    if(el.phrase!==undefined){
      stop()
      phrase=el.phrase
      refresh()
      return play()
    }
    reveal(el)
    choose(el)
  }
  function toggle(open){
    stop()
    panel.hidden=!open
    button.ariaPressed=String(open)
    document.body.classList.toggle('keys',open)
    if(open){resumeVoice=pause();wake()}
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
    if(whole()){
      line=null
      refresh()
      toast('Melodia corrida: a voz do começo ao fim, sem seguir os versos.')
      return
    }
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
      melody=null;line=null;phrase=0
      octave=read('piano:'+songId(song),0)
      if(!Number.isInteger(octave) || Math.abs(octave)>2)octave=0
      const data=await fetch(fileFor(slug)).then(r=>r.ok?r.json():null).catch(()=>null)
      if(turn!==loading)return
      if(!data?.lines && !data?.phrases){button.hidden=true;if(opened())toggle(false);return}
      melody={...data,slug}
    }
    if(opened())refresh()
  }
  // As linhas são refeitas a cada paginação. Reencontre a mesma pela âncora.
  function redraw(){
    if(!opened())return
    if(whole()){if(!playing)refresh();return}
    const old=line?.dataset.anchor
    line=old?getLines().find(el=>el.dataset.anchor===old) || null:null
    if(!line && playing)stop()
    if(playing)getLines().forEach(el=>el.classList.toggle('tuned',el===line))
    else refresh()
  }
  button.onclick=()=>{
    if(!button.matches(':focus-visible'))button.blur()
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
    if(!opened() || !line && !whole())return
    refresh()
    if(line)reveal(line)
    if(again)play()
  }
  $('#pianoFlat').onclick=()=>retune(-1)
  $('#pianoSharp').onclick=()=>retune(1)
  $('#pianoDown').onclick=()=>shift(-1)
  $('#pianoUp').onclick=()=>shift(1)
  return {load,redraw,choose,opened}
}
