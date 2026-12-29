import {karaokes} from './karaokes.js'

// Vídeos conferidos: tocam fora do YouTube, e o tom foi medido contra a cifra.
// `desvio` diz quantos semitons o vídeo precisa andar para bater com uma
// versão que não está no tom dele.
export const videos={
  'armandinho/desenho-de-deus':{id:'3Ff9Fam7_u4'},
  'armandinho/rosa-norte':{id:'GbvKUjTugz4',desvio:{main:1}},
  'bob-marley/three-little-birds':{id:'HNBCVM4KbUM'},
  'cidade-negra/girassol':{id:'Kt1MpsQ-jiA'},
  'king-ben-e/stand-by-me':{id:'einn_UJgGGM'},
  'natiruts/liberdade-pra-dentro-da-cabeca':{id:'xGpk-k-TK4s'},
  'oasis/wonderwall':{id:'6hzrDeceEKc',desvio:{simplificada:-2}},
  'ponto-de-equilibrio/mais-amor':{id:'UJQy5pvunVc'},
  'raul-seixas/maluco-beleza':{id:'OTFN-zCSLY4'},
  'skank/vou-deixar':{id:'j9tAJ3ZyLMY'},
  // Gravação do disco no lugar do clipe ao vivo. O tom não foi medido.
  'titas/marvin':{id:'G4Ph3mZgNmQ',conferir:true},
  'tim-maia/azul-da-cor-do-mar':{id:'A9kTV-wpiWk'},
}

// O canal do karaokê toca no tom que quis: quem confere é o ouvido. O desvio de
// uma versão da cifra em outro tom vale também para ele.
export function karaokeFor(slug,variant,chosen){
  if(validVideo(chosen))return {id:chosen.id,desvio:chosen.desvio || 0}
  const id=karaokes[slug]?.id
  return id?{id,desvio:videos[slug]?.desvio?.[variant] || 0,conferir:true}:null
}
// KaraFun e Sing King não deixam o vídeo tocar em outro site.
export const awayFor=slug=>karaokes[slug]?.fora?{id:karaokes[slug].fora,canal:karaokes[slug].canal}:null

export const validVideo=v=>!!v && typeof v==='object' && !Array.isArray(v) && /^[\w-]{11}$/.test(v.id) &&
  (v.desvio===undefined || Number.isInteger(v.desvio) && Math.abs(v.desvio)<=11)

export function videoId(text){
  text=String(text).trim()
  if(/^[\w-]{11}$/.test(text))return text
  let url
  try{url=new URL(/^https?:/i.test(text)?text:'https://'+text)}catch{return null}
  const host=url.hostname.replace(/^(www|m|music)\./,'')
  const id=host==='youtu.be'?url.pathname.slice(1).split('/')[0]:
    host!=='youtube.com'?null:url.searchParams.get('v') || url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1]
  return /^[\w-]{11}$/.test(id || '')?id:null
}

// O que a pessoa escolheu vale mais que a lista.
export function videoFor(slug,variant,chosen,clip){
  if(validVideo(chosen))return {id:chosen.id,desvio:chosen.desvio || 0}
  const known=videos[slug]
  if(known)return {id:known.id,desvio:known.desvio?.[variant] || 0,...(known.conferir && {conferir:true})}
  // O clipe que o Cifra Club liga à música: toca aqui, mas o tom não foi medido.
  return clip?{id:clip,desvio:0,conferir:true}:null
}

// Acima de meia oitava, o caminho contrário chega às mesmas notas e estraga
// menos a voz.
export function semitones(shift,desvio){
  const n=((shift || 0)+desvio)%12
  return n>6?n-12:n<-6?n+12:n
}

export const searchUrl=(song,karaoke)=>'https://www.youtube.com/results?search_query='+encodeURIComponent([karaoke && 'karaoke',song.artist,song.name].filter(Boolean).join(' '))
