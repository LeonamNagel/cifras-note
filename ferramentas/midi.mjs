// Leitor de MIDI e KAR: notas com tempo em segundos, letra e canal da voz.
export function readMidi(buf){
  let p=buf.indexOf('MThd',0,'latin1')
  if(p<0)throw Error('não é um arquivo MIDI')
  const tracks=buf.readUInt16BE(p+10),division=buf.readUInt16BE(p+12)
  if(!division || division&0x8000)throw Error('divisão de tempo não suportada')
  p+=8+buf.readUInt32BE(p+4)
  const raw=[],texts=[],names={},tempos=[{tick:0,us:500000}]
  for(let track=0;track<tracks && p<buf.length-8;track++){
    if(buf.toString('latin1',p,p+4)!=='MTrk'){
      p=buf.indexOf('MTrk',p,'latin1')
      if(p<0)break
    }
    const end=Math.min(buf.length,p+8+buf.readUInt32BE(p+4))
    let i=p+8,tick=0,status=0
    const open=new Map()
    const varlen=()=>{
      let v=0,b
      do{b=buf[i++];v=v*128+(b&127)}while(b&128 && i<end)
      return v
    }
    while(i<end){
      tick+=varlen()
      let b=buf[i]
      if(b&128){i++;if(b<0xf0)status=b}
      else b=status
      if(b===0xff){
        const type=buf[i++],size=varlen(),data=buf.subarray(i,i+size)
        i+=size
        if(type===0x51 && size===3)tempos.push({tick,us:data.readUIntBE(0,3)})
        if(type===3)names[track]=((names[track]||'')+' '+data.toString('latin1')).trim()
        if(type===5 || type===1)texts.push({tick,group:type+':'+track,text:data.toString('latin1')})
        continue
      }
      if(b>=0xf0){i+=varlen();continue}
      const kind=b>>4,channel=b&15
      if(kind===8 || kind===9){
        const midi=buf[i++],velocity=buf[i++],key=channel*128+midi
        const held=open.get(key)
        if(held){raw.push({...held,off:tick});open.delete(key)}
        if(kind===9 && velocity)open.set(key,{tick,midi,channel,voice:track+':'+channel})
      }else i+=kind===12 || kind===13?1:2
    }
    p=end
  }
  tempos.sort((a,b)=>a.tick-b.tick)
  let seconds=0,last=tempos[0]
  for(const t of tempos){
    seconds+=(t.tick-last.tick)/division*last.us/1e6
    t.at=seconds
    last=t
  }
  const time=tick=>{
    const t=tempos.findLast(t=>t.tick<=tick)
    return t.at+(tick-t.tick)/division*t.us/1e6
  }
  const notes=raw.filter(n=>n.off>n.tick).sort((a,b)=>a.tick-b.tick || a.midi-b.midi)
    .map(n=>({...n,at:time(n.tick),end:time(n.off)}))
  const groups=Object.values(Object.groupBy(texts.filter(t=>!t.text.startsWith('@')),t=>t.group))
  const words=groups.sort((a,b)=>b.length-a.length)[0] || []
  // Poucos textos são créditos, não letra sincronizada.
  const syllables=words.length<40?[]:words.map(w=>({...w,at:time(w.tick)}))
  return {notes,syllables,division,names}
}

// A voz é o canal com uma nota em cada sílaba e quase nada fora delas.
export function voiceOf({notes,syllables,division}){
  const sung=syllables.filter(s=>/[\p{L}\d]/u.test(s.text))
  let best=null
  for(const [voice,list] of Object.entries(Object.groupBy(notes.filter(n=>n.channel!==9),n=>n.voice))){
    const starts=[...new Set(list.map(n=>n.tick))]
    const hits=sung.filter(s=>starts.some(t=>Math.abs(t-s.tick)<=division/8)).length
    const middle=list.map(n=>n.midi).sort((a,b)=>a-b)[list.length>>1]
    const recall=hits/sung.length,precision=Math.min(1,hits/starts.length)
    // O canal pode trazer também um solo, ou juntar duas sílabas em uma nota.
    // Nesses casos só vale se ele soar uma nota por vez.
    const loose=recall>=.95 && precision>=.42 || recall>=.6 && precision>=.9
    if(middle<45 || !(recall>=.9 && precision>=.6) && !(loose && single(list,division).length>=list.length*.8))continue
    // Se o baixo acompanha todas as sílabas, o empate fica com o canal mais agudo.
    const value=recall*precision+middle/500
    if(!best || value>best.value)best={voice,recall,precision,value,list}
  }
  if(!best)return null
  return {...best,line:single(best.list,division),others:notes.filter(n=>n.channel!==9 && n.voice!==best.voice)}
}

// Uma nota por vez: na mesma entrada vale a mais aguda.
function single(list,division){
  const line=[]
  for(const n of list){
    const prev=line.at(-1)
    if(prev && n.tick-prev.tick<division/32)line[line.length-1]={...n,at:prev.at,tick:prev.tick}
    else line.push({...n})
  }
  line.forEach((n,i)=>{if(line[i+1])n.end=Math.min(n.end,line[i+1].at)})
  return line
}

// Sem letra no arquivo, os canais que podem ser a voz: uma nota por vez, na
// altura de quem canta. O nome da trilha ajuda quando existe.
const sungName=/melod|vo[cz]a?[li]?|vocal|voz|voice|sing|cant[oa]|lead ?v|tema|karao/i
const otherName=/bass|baixo|guit|viol[aã]o|piano|string|drum|bater|back|coro|choir|chorus|harm|solo/i
export function voicesOf({notes,division,names={}}){
  // Notas muito graves são efeitos de teclado, não baixo.
  const pitched=notes.filter(n=>n.channel!==9 && n.midi>=24),found=[]
  for(const [voice,list] of Object.entries(Object.groupBy(pitched,n=>n.voice))){
    const line=single(list,division)
    const middle=list.map(n=>n.midi).sort((a,b)=>a-b)[list.length>>1]
    const name=names[voice.split(':')[0]] || ''
    const alone=line.length/list.length
    // Uma segunda voz cantando junto pode dividir o canal com a principal.
    if(line.length<60 || middle<48 || middle>84 || alone<.4)continue
    const labelled=sungName.test(name) && !/back|coro|harm/i.test(name)?1:otherName.test(name)?-1:0
    found.push({voice,name,line,labelled,alone,others:pitched.filter(n=>n.voice!==voice)})
  }
  return found.sort((a,b)=>b.labelled-a.labelled || b.alone-a.alone)
}
