// Melodias da voz, guardadas por verso em melodias/. Só funções puras:
// o app e a ferramenta de importação usam as mesmas regras.
import {isChord} from './parser.js'
import {tones,transpose} from './harmony.js'

export const fileFor=slug=>'./melodias/'+slug.replaceAll('/','--')+'.json'

// O texto do verso é a chave. Assim a mesma melodia serve às várias versões
// da cifra, mesmo quando as seções têm outra divisão.
export const plain=text=>text.replace(/\[[^\]]+\]/g,'').normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g,'')

const names='Dó Dó♯ Ré Ré♯ Mi Fá Fá♯ Sol Sol♯ Lá Lá♯ Si'.split(' ')
export const noteName=midi=>names[((midi%12)+12)%12]
export const isBlack=midi=>[1,3,6,8,10].includes(((midi%12)+12)%12)
export const frequency=midi=>440*2**((midi-69)/12)

// Um verso pode se repetir com outra melodia. Conte a ocorrência na cifra.
// Se ela tiver mais repetições que o arquivo, use a última.
function pick(table,texts,index){
  const key=plain(texts[index])
  const takes=key?table?.[key]:null
  if(!takes?.length)return null
  const before=texts.slice(0,index).filter(t=>plain(t)===key).length
  return takes[Math.min(before,takes.length-1)]
}
export const lineNotes=(melody,texts,index)=>pick(melody.lines,texts,index)

// Quanto esperar do começo de um verso ao começo do seguinte. Vale o tempo
// da gravação, com a pausa limitada para um solo não virar silêncio longo.
// Se os versos não forem vizinhos na gravação, emende com um respiro.
export function stride(melody,texts,index,next,long){
  const gap=pick(melody.starts,texts,next)-pick(melody.starts,texts,index)
  return gap>=long-.15?Math.min(gap,long+2.5):long+.35
}

// Notas reais, já no tom escolhido. O capo não entra na conta: ele muda a
// mão, não o som. Cada nota é [início, duração, altura, sílaba].
export function sounding(notes,melody,song,octave=0){
  const move=(melody.shift[song.variant] ?? melody.shift.main ?? 0)+(song.shift||0)+octave*12
  return notes.map(([at,long,midi,text])=>({at,long,midi:midi+move,text}))
}

// O teclado cobre as notas do verso, começa em tecla branca e tem ao menos
// uma oitava e meia, para não mudar de tamanho a cada verso curto.
export function keyboard(notes,least=19){
  let low=Math.min(...notes.map(n=>n.midi)),high=Math.max(...notes.map(n=>n.midi))
  while(high-low<least){low--;if(high-low<least)high++}
  while(isBlack(low))low--
  while(isBlack(high))high++
  return {low,high}
}

// Os acordes de um verso, pela posição na letra sem acentos nem espaços.
export function chordsOf(line){
  const list=[]
  let at=0
  for(const part of line.split(/(\[[^\]]+\])/)){
    if(/^\[/.test(part) && isChord(part.slice(1,-1)))list.push({at,chord:part.slice(1,-1)})
    else at+=plain(part).length
  }
  return list
}

// Cada acorde entra na sílaba em que a cifra o marca. Antes do primeiro vale
// o que vinha soando. Os que sobram depois da letra entram um por segundo.
export function harmonyOf(line,notes,before=null){
  const marks=chordsOf(line),size=plain(line).length,end=notes.at(-1).at+notes.at(-1).long
  const starts=[]
  let letters=0
  for(const n of notes){
    const length=plain(n.text).length
    if(length)starts.push({from:letters,to:letters+=length,at:n.at})
  }
  const scale=size && letters?letters/size:1
  let spare=0
  const list=marks.map(({at,chord},index)=>{
    if(at>=size || !starts.length)return {at:end+spare++,chord,index}
    const place=at*scale
    return {at:(starts.find(s=>place<s.to-.01) || starts.at(-1)).at,chord,index}
  })
  if(before && !(list[0]?.at<=notes[0].at))list.unshift({at:notes[0].at,chord:before,index:-1})
  // Dois acordes na mesma sílaba dividem o espaço até o próximo.
  for(let i=0;i<list.length;){
    let j=i+1
    while(j<list.length && list[j].at<=list[i].at)j++
    const until=list[j]?.at ?? Math.max(end,list[i].at+1),step=(until-list[i].at)/(j-i),base=list[i].at
    for(let k=i;k<j;k++){list[k].at=base+(k-i)*step;list[k].long=step}
    i=j
  }
  return list
}

// O acorde no piano: o baixo à esquerda e as notas juntas, abaixo da voz.
// A cifra mostra a forma da mão, então some o capo para achar o som real.
export function voicing(chord,song){
  const spec=tones(transpose(chord,(song.capo||0)+(song.tuningOffset||0)))
  if(!spec)return null
  return {bass:40+(spec.bass+8)%12,notes:[...spec.notes].map(n=>52+(n+8)%12).sort((a,b)=>a-b)}
}
