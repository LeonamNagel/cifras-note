// Batidas sugeridas e vídeos de cada música, num arquivo só. Aqui ficam as
// funções puras. Quem toca é batidas.js.
import {positions} from './harmony.js'
import {voicing} from './melodia.js'

// Cada passo da batida é uma letra. `cordas` diz quais soam, da grave à aguda.
export const strokes={
  '.':{nome:'Pausa'},
  d:{nome:'Para baixo',sobe:false},
  u:{nome:'Para cima',sobe:true},
  D:{nome:'Para baixo, mais forte',sobe:false,forte:true},
  U:{nome:'Para cima, mais forte',sobe:true,forte:true},
  b:{nome:'Para baixo, só nas graves',sobe:false,cordas:'graves'},
  B:{nome:'Para cima, só nas graves',sobe:true,cordas:'graves'},
  a:{nome:'Para baixo, só nas agudas',sobe:false,cordas:'agudas'},
  A:{nome:'Para cima, só nas agudas',sobe:true,cordas:'agudas'},
  m:{nome:'Para baixo, meio abafada',sobe:false,abafa:'meio'},
  M:{nome:'Para cima, meio abafada',sobe:true,abafa:'meio'},
  H:{nome:'Para baixo, só nas agudas, mais forte',sobe:false,cordas:'agudas',forte:true},
  p:{nome:'Para baixo, graves abafadas com a palma',sobe:false,cordas:'graves',abafa:'meio'},
  P:{nome:'Para baixo, graves abafadas com a palma, mais forte',sobe:false,cordas:'graves',abafa:'meio',forte:true},
  x:{nome:'Abafada',sobe:false,abafa:'toda'},
}

export const fileName=song=>song.slug.replaceAll('/','--')+(!song.variant || ['main','guide'].includes(song.variant)?'':'--'+song.variant)

// A batida da versão aberta. Sem ela, a da outra versão da mesma música serve.
export function rhythms(index,song){
  if(song.id || !song.slug)return []
  const name=song.slug.replaceAll('/','--'),own=index[fileName(song)]?.b
  if(own?.length)return own
  const other=[name,name+'--simplificada',...Object.keys(index).filter(k=>k.startsWith(name+'--'))].find(k=>index[k]?.b?.length)
  return other?index[other].b:[]
}
export function clip(index,song){
  if(song.id || !song.slug)return null
  return index[fileName(song)]?.v || index[song.slug.replaceAll('/','--')]?.v || null
}

// Quando soa cada passo, em segundos, a partir do começo da volta.
export function timing({bpm,tempos,passos},at=bpm){
  const step=60/at*tempos/passos.length
  return {step,long:step*passos.length}
}
// O número do tempo, ou "e" na metade dele, como quem conta em voz alta.
export function count({tempos,passos},i){
  const per=passos.length/tempos,inside=i%per
  return inside===0?String(i/per+1):inside*2===per?'e':''
}

const open=[40,45,50,55,59,64]
// As notas de cada corda no desenho que a cifra mostra, no som real.
export function strings(chord,song){
  const shape=positions(chord,song)[0],up=(song.capo || 0)+(song.tuningOffset || 0)
  if(shape)return shape.frets.map((fret,i)=>fret<0?null:open[i]+fret+up)
  const keys=voicing(chord,song)
  return keys?[null,keys.bass,...keys.notes].slice(0,6):[]
}
// Quais cordas o gesto alcança, na ordem em que a mão passa por elas.
export function sweep(notes,stroke){
  const sounding=notes.map((midi,string)=>({midi,string})).filter(n=>n.midi!=null)
  const list=stroke.cordas==='graves'?sounding.slice(0,3):
    // A mão que sobe pega as agudas e quase não chega aos bordões.
    stroke.cordas==='agudas'?sounding.slice(-3):stroke.sobe && !stroke.forte?sounding.slice(-4):sounding
  return stroke.sobe?list.reverse():list
}
