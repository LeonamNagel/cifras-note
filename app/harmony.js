import {isChord} from './parser.js'

const sharp='C C# D D# E F F# G G# A A# B'.split(' ')
const flat='C Db D Eb E F Gb G Ab A Bb B'.split(' ')
const mod=n=>((n%12)+12)%12
function pitch(note){
  return mod(sharp.indexOf(note[0]) + (/[#♯]/.test(note[1])?1:/[b♭]/.test(note[1])?-1:0))
}

export function transpose(chord,semitones,flats=false){
  if(!chord || !mod(semitones) || !isChord(chord))return chord
  const names=flats?flat:sharp
  return chord.replace(/(^|\/)([A-G][#b♯♭]?)/g,(_,prefix,note)=>prefix+names[mod(pitch(note)+semitones)])
}

const inline=/\[([^\]]+)\]/g
const sequence=line=>line.trim().split(/\s+/).every(isChord)
const tokens=line=>line?.trim().split(/\s+/).filter(isChord) || []

export function chordList(song){
  const all=[]
  for(const section of song.sections || []){
    const part=tokens(section.chords || song.loop)
    for(const line of section.lines){
      if(sequence(line))part.push(...tokens(line))
      else for(const [,chord] of line.matchAll(inline))if(isChord(chord))part.push(chord)
    }
    const count=Math.min(100,Number(section.times)||1)
    for(let i=0;i<count;i++)for(const name of part)all.push(name)
  }
  return all
}

const bounded=(n,min,max,fallback)=>Number.isInteger(n)&&n>=min&&n<=max?n:fallback
const preferFlat=key=>/^(?:F|Dm|Gm|Cm|Fm|[A-G][b♭]m?)$/.test(key)
function transposeKey(key,shift){
  const target=transpose(key,shift)
  return /^(?:A#|D#|G#|A#m)$/.test(target)?transpose(key,shift,true):target
}

export function arrange(song,options={}){
  const shift=bounded(options?.shift,-11,11,0)
  const original=bounded(song.capo,0,9,0)
  const capo=bounded(options?.capo,0,9,original)
  const key=transposeKey(song.key,shift)
  const distance=shift+original-capo
  const base=song.shape || transpose(song.key,-original,preferFlat(song.key))
  const shape=transposeKey(base,distance)
  // Quando a fonte especifica uma forma diferente, preserve a diferença
  // entre afinação, capotraste e tonalidade da gravação.
  const tuningOffset=base&&song.key?mod(pitch(song.key)-pitch(base)-original+6)-6:0
  const move=c=>transpose(c,distance,preferFlat(shape))
  const progression=s=>s?.replace(/\S+/g,move)
  const note=s=>s?.replace(/[^\s,.;:]+/g,move)
  const sections=!mod(distance)?song.sections:song.sections.map(s=>({
    ...s,chords:progression(s.chords),note:s.sourceNote?s.note:note(s.note),exception:note(s.exception),
    lines:s.lines.map(l=>sequence(l)?progression(l):l.replace(inline,(_,c)=>'['+move(c)+']'))
  }))
  const grips=song.grips && Object.fromEntries(Object.entries(song.grips)
    .map(([c,grip])=>{
      const path=c.split('>').map(move)
      return [path.join('>'),slide(path.at(-1),grip,distance)]
    }).filter(([,grip])=>grip))
  return {...song,sections,loop:progression(song.loop),shift,key,shape,capo,tuningOffset,grips}
}

// Convenção de cifra popular brasileira. 9 isolado adiciona a nona,
// enquanto 7(9) inclui também a sétima menor. Cada fórmula especifica
// todas as classes de altura, inclusive a quinta (exceto quando alterada).
const formulas=new Map()
function define(symbols,...steps){
  for(const symbol of symbols.split(' '))formulas.set(symbol,[0,...steps])
}
define('',4,7)
define('m min',3,7)
define('5',7)
define('5+ aug + (5+)',4,8)
define('aug6 5+(6)',4,8,9)
define('2 sus2',2,7)
define('2(7)',2,7,10)
define('2(7M) 7M(2)',2,7,11)
define('4 sus sus4',5,7)
define('4(9)',2,5,7)
define('4(6)',5,7,9)
define('6 13',4,7,9)
define('(b13)',4,7,8)
define('6(11+)',4,6,7,9)
define('m6 m13',3,7,9)
define('m6-',3,7,8)
define('7',4,7,10)
define('m7',3,7,10)
define('7M 7+ maj7 Δ',4,7,11)
define('m7M m(7M) m7+ mMaj7 m(maj7)',3,7,11)
define('4/7 4(7) 7(4) 7/4 7sus4 74 7sus',5,7,10)
define('7(4/9) 4(7/9)',2,5,7,10)
define('7(11+)',4,6,7,10)
define('7/5-',4,6,10)
define('7(5+) 7(#5) 7/5+',4,8,10)
define('7M(5+)',4,8,11)
define('m5+',3,8)
define('7(9+) 7(#9)',3,4,7,10)
define('7(9-) 7(b9) 7/9- 7/9b',1,4,7,10)
define('7(11)',4,5,7,10)
define('7(9/11)',2,4,5,7,10)
define('7(13) 7/13',4,7,9,10)
define('7(9/13)',2,4,7,9,10)
define('7(9-/13-)',1,4,7,8,10)
define('7(4/13)',5,7,9,10)
define('7(13-) 7(b13)',4,7,8,10)
define('m7(6) m7(13)',3,7,9,10)
define('5(6/9)',2,7,9)
define('5(7)',7,10)
define('5(7M)',7,11)
define('5(7M/9) 5(7M/9',2,7,11)
define('5(9)',2,7)
define('9 add9',2,4,7)
define('m9 madd9',2,3,7)
define('7(9) 7/9 7(2)',2,4,7,10)
define('m7(9) m7/9',2,3,7,10)
define('7M(9) 7+/9 7+(9) maj9 M7/9',2,4,7,11)
define('m7M(9) m7+(9)',2,3,7,11)
define('6(9) 6/9',2,4,7,9)
define('6(9-)',1,4,7,9)
define('4(6/9)',2,5,7,9)
define('9-',1,4,7)
define('m9-',1,3,7)
define('m9(11)',2,3,5,7)
define('5+(9/11) 5+/9/4',2,4,5,8)
define('11 add11',4,5,7)
define('m11 madd11 m4',3,5,7)
define('m7(11) m7/11 m7/4',3,5,7,10)
define('m6-(11)',3,5,7,8)
define('m(13-)',3,7,8)
// A nona aumentada soa igual à terça menor.
define('m7(9+)',3,7,10)
define('9(11)',2,4,5,7)
define('9(11+) 4+(9)',2,4,6,7)
define('11+',4,6,7)
define('7M(11+) 4+(7M)',4,6,7,11)
define('7M(6) 7M(13)',4,7,9,11)
define('11(13)',4,5,7,9)
define('6(4)',4,5,7,9)
define('6(9/11)',2,4,5,7,9)
define('5+(9)',2,4,8)
define('5(11)',5,7)
define('5(7/11)',5,7,10)
define('5-',4,6)
define('5-(9/13)',2,4,6,9)
define('° º dim dim7',3,6,9)
define('°(9) º(9)',2,3,6,9)
define('ø m7(5-) m7(b5) m7b5 m5-/7 m7/5-',3,6,10)

export function tones(chord){
  const parts=chord.match(/^([A-G][b#♭♯]?)(.*?)(?:\/([A-G][b#♭♯]?))?$/)
  if(!parts)return null
  const [,root,quality,low]=parts
  const steps=formulas.get(quality)
  if(!steps)return null
  const notes=new Set(steps.map(n=>mod(pitch(root)+n)))
  const bass=pitch(low||root)
  notes.add(bass)
  // Em acordes de cinco notas ou mais, o violonista costuma omitir a quinta
  // justa. Na nona com sétima maior, a terça também pode sair (xx0220), pois
  // a sétima maior já sugere o caráter. Baixo, sétima e tensões permanecem.
  const optional=[]
  if(steps.length>=5){
    if(steps.includes(7))optional.push({note:mod(pitch(root)+7),label:'5ª'})
    if([2,4,11].every(n=>steps.includes(n)))optional.push({note:mod(pitch(root)+4),label:'3ª'})
  }
  return {notes,bass,root:pitch(root),optional:optional.filter(o=>o.note!==bass)}
}

// Cordas da 6ª à 1ª. Os números das casas são relativos ao capotraste.
const strings=[40,45,50,55,59,64]
const known=new Map()
const basic={
  C:'x32010',D:'xx0232',E:'022100',G:'320003',A:'x02220',B:'x24442',F:'133211',
  Am:'x02210',Dm:'xx0231',Em:'022000',Bm:'x24432',A7:'x02020',D7:'xx0212',
  G7:'320001',E7:'020100',B7:'x21202',C7:'x32310',Am7:'x02010',Em7:'020000',
  Dm7:'xx0211',A7M:'x02120',D7M:'xx0222',C7M:'x32000',F7M:'xx3210',
  'D/F#':'2x0232','C/E':'032010','G/B':'x20003',G9:'320203',C9:'x32033',
  // Nestas nonas, a mão mais usada deixa a terça de fora. A tela avisa.
  D9:'xx0230',A9:'x02200',E9:'024100',F9:'xx3213',Am9:'x02410','D9(11)':'x54030',
  D5:'xx023x',A6:'x02222',G4:'330013',C4:'x33011',Eb7M:'xx1333',
  'E/G#':'422100','C/G':'332010','F/A':'x03211','A/C#':'x42220',
  'D7M(9)':'xx0220','D7(4)':'xx0213',D11:'x5403x','D6(9)':'x54200','D#º':'xx1212',
  E7M:'021100','B7(4/9)':'x22222','Am7(9)':'5x5500',C6:'x32210'
}
// Formas que andam pelo braço, com o baixo na 6ª ou na 5ª corda.
const movables={
  G5:'355xxx',Gm7:'3x333x',G7M:'3x443x',G6:'3x243x',Gm6:'3x233x','G7(13)':'3x345x','G7M(11+)':'3x442x',
  'Gm7(5-)':'3x332x','Gº':'3x232x','G7(4)':'3x353x','G7(4/9)':'3x321x','A7(9)':'5x542x','E/G#':'4x245x',
  C5:'x355xx','C7(9)':'x3233x','C7(9-)':'x3232x','C7(9+)':'x3234x','Cm7(9)':'x3133x','Cm7(5-)':'x3434x',
  'Cº':'x3424x','C/E':'x7555x','C7M(9)':'x3243x','C6(9)':'x3223x',C9:'x35533'
}
// O acorde é reconhecido pelas notas e pelo baixo: C7M, C7+ e Cmaj7 são um só.
const identity=({notes,bass})=>[...notes].sort((a,b)=>a-b)+'/'+bass
const usual=new Map()
function teach(chord,frets,score){
  const key=identity(tones(chord)),pattern=frets.map(f=>f<0?'x':f).join('')
  const list=usual.get(key) || usual.set(key,new Map()).get(key)
  if(!(list.get(pattern)?.score<=score))list.set(pattern,{frets,score})
}
const readFrets=text=>[...text].map(c=>c==='x'?-1:Number(c))
for(const [chord,text] of Object.entries(basic))teach(chord,readFrets(text),0)
for(const [chord,text] of Object.entries(movables)){
  const frets=readFrets(text),low=Math.min(...frets.filter(f=>f>=0))
  for(let by=-low;by<12-low;by++){
    const moved=frets.map(f=>f<0?f:f+by)
    // Daí para cima, quase sempre há outra forma mais perto.
    if(Math.max(...moved)>9)break
    teach(transpose(chord,by),moved,3+Math.min(...moved.filter(f=>f>0))*.32)
  }
}

function fingersFor(frets){
  const fingers=Array(6).fill(0)
  const pressed=frets.filter(f=>f>0).sort((a,b)=>a-b)
  const first=pressed[0]||0
  const last=pressed.at(-1)||0
  const from=frets.indexOf(first),to=frets.lastIndexOf(first)
  // Uma pestana não pode atravessar uma corda aberta ou abafada.
  const canBar=first>0&&to>from&&frets.slice(from,to+1).every(f=>f>=first)
  const barre=canBar&&(pressed.length>4 || to-from>=3 || (pressed.length===4&&first>1&&pressed.filter(f=>f===first).length>2))?
    {from,to,fret:first}:null
  let finger=0
  if(barre){
    finger=1
    frets.forEach((f,i)=>{if(f===first)fingers[i]=1})
  }
  for(let fret=first;fret<=last;fret++){
    for(let i=0;i<6;i++){
      if(fret>0&&frets[i]===fret&&!fingers[i])fingers[i]=++finger
    }
  }
  if(finger>4)return null
  if(frets.join() === '-1,-1,0,2,3,2')fingers.splice(3,3,1,3,2)
  const inner=frets.slice(frets.findIndex(f=>f>=0),frets.findLastIndex(f=>f>=0)+1)
  const score=(last-first===4?6:0)+first*.35 + (last-first)*1.2 + finger*.65 + (barre?2.4:0) +
    inner.filter(f=>f<0).length*3 + frets.filter(f=>f<0).length*.9 +
    // Só as três agudas soa magro, e corda solta com a mão lá no alto soa solta demais.
    (frets.slice(0,3).every(f=>f<0)?4:0) + (last>4&&inner.includes(0)?3:0)
  return {frets:[...frets],fingers,barre,score,first}
}

// As notas do acorde que o desenho não toca, como a tela as chama.
function lacking(chord,frets){
  const sounding=new Set(frets.flatMap((f,i)=>f<0?[]:[mod(strings[i]+f)])),root=pitch(chord)
  return [...tones(chord).notes].filter(n=>!sounding.has(n))
    .map(n=>({3:'3ª',4:'3ª',7:'5ª'})[mod(n-root)] || '?').join(' e a ')
}

// Leve um desenho da própria música para outro tom. Fora do braço, ou quando
// uma corda solta vira casa longe das outras, vale a forma automática.
function slide(chord,{frets,fingers},distance){
  const moved=frets.map(f=>f<0?f:f+distance)
  const pressed=moved.filter(f=>f>0)
  if(!pressed.length || moved.some((f,i)=>f<0 && frets[i]>=0) || Math.max(...pressed)>10)return null
  let shape={frets:moved,fingers,barre:null}
  if(moved.some((f,i)=>!f!==!frets[i])){
    if(Math.max(...pressed)-Math.min(...pressed)>2)return null
    shape=fingersFor(moved)
    if(!shape)return null
  }else{
    const from=fingers.indexOf(1),to=fingers.lastIndexOf(1)
    if(to>from)shape.barre={from,to,fret:moved[from]}
  }
  const first=Math.min(...pressed),omitted=lacking(chord,moved)
  return {...shape,first,score:3+first*.32,...omitted && {omitted}}
}

// Os desenhos da própria música vêm antes dos automáticos. O que só vale logo
// depois de outro acorde fica em 'anterior>acorde' e vem antes de todos.
export function positions(chord,song,before){
  const own=[song?.grips?.[before+'>'+chord],song?.grips?.[chord]].filter(Boolean),list=automatic(chord)
  return own.length?[...own,...list.filter(s=>!own.some(o=>o.frets.join()===s.frets.join()))]:list
}
// O desenho que apareceria com o capo em outra casa.
function shapeAt(song,chord,delta){
  const name=transpose(chord,delta),own=song.grips?.[chord]
  return own && slide(name,own,delta) || automatic(name)[0]
}

// Enumere somente cordas permitidas, com baixo exato e até cinco casas
// consecutivas. Nunca descarte uma tensão para obter uma forma mais fácil.
// Só as notas opcionais de tones() podem faltar, uma por vez e com aviso.
function automatic(chord){
  if(known.has(chord))return known.get(chord)
  const spec=tones(chord)
  if(!spec)return []
  const taught=usual.get(identity(spec)) || new Map()
  const complete=voicings(taught,spec.notes,spec.bass)
  const reduced=spec.optional.flatMap(({note,label})=>{
    const notes=new Set([...spec.notes].filter(n=>n!==note))
    // Entre formas de esforço parecido, prefira a que soa completa.
    return voicings(new Map(),notes,spec.bass).map(s=>({...s,omitted:label,score:s.score+1.5}))
  }).filter(s=>complete.every(c=>s.score<c.score))
  // Formas usuais sem uma das notas. Só valem quando dá para dizer qual falta.
  const short=[...taught.values()].flatMap(({frets,score})=>{
    const omitted=lacking(chord,frets),shape=omitted && !omitted.includes('?') && fingersFor(frets)
    return shape?[{...shape,score,omitted}]:[]
  })
  const same=(a,b)=>a.frets.join()===b.frets.join()
  const options=[...complete,...short,...reduced.filter(s=>!short.some(t=>same(s,t)))].sort((a,b)=>a.score-b.score)
  const result=[]
  for(const shape of options){
    if(!result.some(p=>Math.abs(p.first-shape.first)<2))result.push(shape)
    if(result.length===3)break
  }
  for(const shape of options)if(result.length<3&&!result.includes(shape))result.push(shape)
  // Mantenha sempre ao menos uma posição com todas as notas.
  if(complete.length && result.every(s=>s.omitted))
    result[result.length-1]=complete.reduce((a,b)=>b.score<a.score?b:a)
  known.set(chord,result)
  return result
}

function voicings(taught,notes,bass){
  const mask=[...notes].reduce((bits,n)=>bits|(1<<n),0)
  const frets=[]
  // Com seis classes de altura, todas as cordas são obrigatórias. Algumas
  // transposições só têm uma segunda digitação acima da 15ª casa.
  const limit=notes.size===6 ? 18 : 15
  const choices=strings.map(open=>{
    const frets=[]
    for(let fret=0;fret<=limit;fret++)if(notes.has(mod(open+fret)))frets.push(fret)
    return frets
  })
  const options=[]
  function search(i,seen,low,high,lowest,missing){
    if(missing>6-i)return
    if(i===6){
      if(seen!==mask || frets.filter(f=>f>=0).length<3)return
      const shape=fingersFor(frets)
      if(!shape)return
      const pattern=frets.map(n=>n<0?'x':n).join('')
      const movable=frets.map(n=>n<0?'x':n-shape.first).join('')
      if(movable==='022000'&&shape.barre)shape.fingers.splice(1,2,3,4)
      const lesson=taught.get(pattern)
      if(lesson)shape.score=lesson.score
      else if(shape.first && ['022100','022000','020100','020000','x02220','x02210','x02020','x02010','x02120'].includes(movable))shape.score=3+shape.first*.32
      options.push(shape)
      return
    }
    frets[i]=-1
    search(i+1,seen,low,high,lowest,missing)
    for(const fret of choices[i]){
      const note=mod(strings[i]+fret)
      if(!seen&&note!==bass)continue
      const height=strings[i]+fret
      if(height<lowest)continue
      const min=fret?Math.min(low,fret):low
      const max=Math.max(high,fret)
      if(max-min>4)continue
      frets[i]=fret
      const bit=1<<note
      search(i+1,seen|bit,min,max,seen?lowest:height,(seen&bit)?missing:missing-1)
    }
  }
  search(0,0,Infinity,0,0,notes.size)
  return options
}

// Compare as mesmas mudanças de acorde em cada casa, sem alterar o som.
// Se faltar um desenho, não afirme que a alternativa é mais fácil.
export function suggestions(song){
  const chords=[...new Set(chordList(song))]
  if(!chords.length)return []
  const candidates=[]
  for(let capo=0;capo<=Math.max(7,song.capo);capo++){
    const delta=song.capo-capo
    const shapes=chords.map(c=>shapeAt(song,c,delta))
    if(shapes.some(s=>!s))continue
    const bars=shapes.filter(s=>s.barre).length
    const effort=shapes.reduce((sum,s)=>sum+s.score,0)+bars*2
    candidates.push({capo,bars,effort,shape:transposeKey(song.shape,delta)})
  }
  const current=candidates.find(s=>s.capo===song.capo)
  if(!current)return []
  return candidates.filter(s=>s.effort<current.effort && s.bars<=current.bars)
    .sort((a,b)=>a.bars-b.bars || a.effort-b.effort || a.capo-b.capo).slice(0,2)
}

// Capo fácil: a casa que tira mais pestanas sem mudar o tom, até a 5ª.
// Da 1ª à 5ª casa, as formas de C, A, G, E e D já alcançam qualquer tom.
// Sem pestana para tirar, ou sem o desenho de algum acorde, fica como está.
export function easyCapo(song){
  const chords=[...new Set(chordList(song))]
  if(!chords.length || song.specialTuning)return song.capo
  const options=[]
  for(const capo of new Set([song.capo,0,1,2,3,4,5])){
    const shapes=chords.map(c=>shapeAt(song,c,song.capo-capo))
    if(shapes.some(s=>!s))continue
    const bars=shapes.filter(s=>s.barre).length
    options.push({capo,bars,cost:bars*4+shapes.reduce((sum,s)=>sum+s.score,0)+capo*.5})
  }
  const current=options.find(o=>o.capo===song.capo)
  if(!current)return song.capo
  return options.filter(o=>o.bars<current.bars && o.cost<current.cost)
    .reduce((best,o)=>o.cost<best.cost?o:best,current).capo
}
