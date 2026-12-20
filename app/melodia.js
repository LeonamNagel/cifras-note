// Melodias da voz, guardadas por verso em melodias/. Só funções puras:
// o app e a ferramenta de importação usam as mesmas regras.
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
export function lineNotes(melody,texts,index){
  const key=plain(texts[index])
  const takes=key?melody.lines[key]:null
  if(!takes?.length)return null
  const before=texts.slice(0,index).filter(t=>plain(t)===key).length
  return takes[Math.min(before,takes.length-1)]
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
