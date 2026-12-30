import {karaokes} from './karaokes.js'

// Vídeos escolhidos: tocam fora do YouTube. O tom foi medido contra a cifra,
// menos nos que levam `conferir`.
// Prefira a gravação de estúdio: ao vivo, a plateia canta junto e estraga a
// troca de tom.
// `desvio` diz quantos semitons o vídeo precisa andar para bater com uma
// versão que não está no tom dele.
export const videos={
  'alceu-valenca/girassol':{id:'jqiDFIwvshI',conferir:true},
  'alceu-valenca/taxi-lunar':{id:'YwipzO99gVQ',conferir:true},
  'arctic-monkeys/do-i-wanna-know':{id:'bpOSxM0rNPM',conferir:true},
  'armandinho/desenho-de-deus':{id:'Wq02WZzpoPI',conferir:true},
  'armandinho/outra-vida':{id:'hC-0RxO_NUg',conferir:true},
  'armandinho/pela-cor-do-teu-olho':{id:'9faY0VuOI3g',conferir:true},
  'armandinho/rosa-norte':{id:'aARohiId07c',conferir:true},
  'armandinho/sol-loiro':{id:'J34fJWYwALU',conferir:true},
  'armandinho/starfix':{id:'CyRhsFa_LbA',conferir:true},
  'armandinho/toca-uma-reguera-ai':{id:'Y_u2DFI03a4',conferir:true},
  'armandinho/ursinho-de-dormir':{id:'YnqqTzis3EA',conferir:true},
  'biquini-cavadao/vento-ventania':{id:'gmqc99hI-K8',conferir:true},
  'bob-marley/no-woman-no-cry':{id:'TfNymCvydHc',conferir:true},
  'bob-marley/three-little-birds':{id:'HNBCVM4KbUM'},
  'cassia-eller/1o-de-julho':{id:'-z9sup_eDZo',conferir:true},
  'cassia-eller/ect':{id:'dF-G4w_hIj4',conferir:true},
  'cassia-eller/gatas-extraordinarias':{id:'lyn3VgKeA5I',conferir:true},
  'cassia-eller/malandragem':{id:'TlGZai-wge4',conferir:true},
  'cassia-eller/por-enquanto':{id:'4HkRcDWgDpc',conferir:true},
  'cazuza/o-nosso-amor-gente-inventa':{id:'DYPbhPY2WAg',conferir:true},
  'cazuza/todo-amor-que-houver-nessa-vida':{id:'L9GgTDDSuFI',conferir:true},
  'cidadao-quem/girassois':{id:'LdJkVqrCbIA',conferir:true},
  'cidade-negra/girassol':{id:'Kt1MpsQ-jiA'},
  'cpm-22/nao-sei-viver-sem-ter-voce':{id:'iQhVPNY7S9k',conferir:true},
  'cpm-22/tarde-de-outubro':{id:'YsnMBgJjHZ4',conferir:true},
  'creed/with-arms-wide-open':{id:'2ZCGONODd6M',conferir:true},
  'elba-ramalho/ai-que-saudade-de-oce':{id:'XggONZJm0-A',conferir:true},
  'engenheiros-do-hawaii/a-revolta-dos-dandis':{id:'NGCqpz2YGyM',conferir:true},
  'engenheiros-do-hawaii/eu-que-nao-amo-voce':{id:'i5znXM--EzQ',conferir:true},
  'engenheiros-do-hawaii/parabolica':{id:'rHCdl8Vkrtk',conferir:true},
  'engenheiros-do-hawaii/refrao-de-bolero':{id:'NDzH1lb1rcE',conferir:true},
  'falamansa/xote-dos-milagres':{id:'chwyjJbcs1Y',conferir:true},
  'foo-fighters/my-hero':{id:'EqWRaAF6_WY',conferir:true},
  'gabriel-pensador/2345meia78':{id:'a5xrd1t0ARg',conferir:true},
  'gilberto-gil/a-paz':{id:'hSQhU3pmluE',conferir:true},
  'kid-abelha/lagrimas-chuva':{id:'D0amILnqiOI',conferir:true},
  'king-ben-e/stand-by-me':{id:'einn_UJgGGM'},
  'led-zeppelin/immigrant-song':{id:'P3Y8OWkiUts',conferir:true},
  'legiao-urbana/faroeste-caboclo':{id:'g80YcUJPIoA',conferir:true},
  'legiao-urbana/giz':{id:'CbFNwokMbG8',conferir:true},
  'legiao-urbana/indios':{id:'6bqM9kT9f0E',conferir:true},
  'legiao-urbana/o-teatro-dos-vampiros':{id:'CpP62L3hKmM',conferir:true},
  'leoni/os-outros':{id:'4v6b3J7VkWo',conferir:true},
  'lobao/me-chama':{id:'pVjOjwmyGJs',conferir:true},
  'lobao/radio-bla':{id:'L1Tm37WMFYw',conferir:true},
  'los-hermanos/a-outra':{id:'V799GRTH7sQ',conferir:true},
  'los-hermanos/adeus-voce':{id:'HcAZJ6Bv2C4',conferir:true},
  'los-hermanos/o-vencedor':{id:'9mXBTKKXCQU'},
  'lulu-santos/certas-coisas':{id:'zmDOuaCJQYw',conferir:true},
  'lulu-santos/como-uma-onda':{id:'T3Bs8RAeb3Y',conferir:true},
  'lulu-santos/o-ultimo-romantico':{id:'lSIhdVyoOpc',conferir:true},
  'lulu-santos/tempos-modernos':{id:'WPS8Ore0gIY',conferir:true},
  'maneva/lembrancas':{id:'pqSNktrPc88',conferir:true},
  'maneva/o-destino-nao-quis':{id:'sut3-1icNU0',conferir:true},
  'maneva/saudades-do-tempo':{id:'hpOWZVu7sKY',conferir:true},
  'mutantes/2001':{id:'ma-VfT3G8A0',conferir:true},
  'mutantes/ando-meio-desligado':{id:'ZNDbwixfGwI',conferir:true},
  'mutantes/panis-et-circenses':{id:'ETqMNQw-a9M',conferir:true},
  'nando-reis/all-star':{id:'twzf9qxbHxY',conferir:true},
  'nando-reis/espatodea':{id:'m700ozX3JyA',conferir:true},
  'nando-reis/n':{id:'ACwUTsL1_UA',conferir:true},
  'nando-reis/o-segundo-sol':{id:'ucjevvWYm0U',conferir:true},
  'nando-reis/relicario':{id:'zxT2BZgCSrQ',conferir:true},
  'nando-reis/resposta':{id:'VLBXZNVqftc',conferir:true},
  'natiruts/liberdade-pra-dentro-da-cabeca':{id:'dtKwplO8Gvc',conferir:true},
  'nenhum-de-nos/o-astronauta-de-marmore':{id:'auAGPN_keDs',conferir:true},
  'nirvana/all-apologies':{id:'tLVVhfJqohU',conferir:true},
  'nirvana/polly':{id:'Fb7J7fsK0MM',conferir:true},
  'o-rappa/o-que-sobrou-do-ceu':{id:'kab3hBdmVoo',conferir:true},
  'oasis/wonderwall':{id:'6hzrDeceEKc',desvio:{simplificada:-2}},
  'os-paralamas-do-sucesso/alagados':{id:'rc3ek-aAfB0',conferir:true},
  'os-paralamas-do-sucesso/caleidoscopio':{id:'ymepEdVhp5I',conferir:true},
  'os-paralamas-do-sucesso/cuide-bem-do-seu-amor':{id:'kbXRNZPf1U4',conferir:true},
  'os-paralamas-do-sucesso/lourinha-bombril':{id:'V8GmO4qF3eg',conferir:true},
  'os-paralamas-do-sucesso/meu-erro':{id:'j_2wguCL_10',conferir:true},
  'os-paralamas-do-sucesso/oculos':{id:'FT0gmyO2ul0',conferir:true},
  'os-paralamas-do-sucesso/quase-um-segundo':{id:'fe8Bm9f1p6Y',conferir:true},
  'os-paralamas-do-sucesso/uma-brasileira':{id:'ekCTbAXHDaM',conferir:true},
  'pearl-jam/alive':{id:'DWPeat2kgNU',conferir:true},
  'pearl-jam/better-man':{id:'nDK-wsdEhNE',conferir:true},
  'pearl-jam/black':{id:'qgaRVvAKoqQ',conferir:true},
  'pink-floyd/brain-damage':{id:'QFdkM40KOhE',conferir:true},
  'pink-floyd/breathe':{id:'jcz0YxYl6Ac',conferir:true},
  'pink-floyd/comfortably-numb':{id:'7f3EGjRxxNI',conferir:true},
  'pink-floyd/coming-back-to-life':{id:'2sHZ4ny_SxU',conferir:true},
  'pink-floyd/echoes':{id:'OcDiOUQBFd4',conferir:true},
  'pink-floyd/eclipse':{id:'7-mFsGm1uvQ',conferir:true},
  'pink-floyd/hey-you':{id:'pPrte-OhUh4',conferir:true},
  'pink-floyd/mother':{id:'o7MlC_Qrmmc',conferir:true},
  'pink-floyd/pigs-on-the-wing':{id:'WZUKJ90i6Tw',conferir:true},
  'pink-floyd/time':{id:'Qr0-7Ds79zo',conferir:true},
  'pink-floyd/us-and-them':{id:'HoLhKJuGhK0',conferir:true},
  'pink-floyd/wish-you-were-here':{id:'K6qj09OHvjw',conferir:true},
  'planta-e-raiz/com-certeza':{id:'C46V1TzCF4g',conferir:true},
  'ponto-de-equilibrio/mais-amor':{id:'UJQy5pvunVc'},
  'ponto-de-equilibrio/novo-dia':{id:'kQRHBoq3Xp4',conferir:true},
  'pouca-vogal/pouca-vogal':{id:'nf-7QS7pcQg',conferir:true},
  'queen/love-of-my-life':{id:'_IL77qFKgRw',conferir:true},
  'raca-negra/e-tarde-demais':{id:'mZK0m7jMlZA',conferir:true},
  'raca-negra/quando-te-encontrei':{id:'LPrYMrtNRWQ',conferir:true},
  'raca-negra/vida-cigana':{id:'8Yo4rojQmEo',conferir:true},
  'raimundos/palhas-do-coqueiro':{id:'074_TM9v8Hg',conferir:true},
  'raimundos/puteiro-em-joao-pessoa':{id:'mrjrtpreNHU',conferir:true},
  'raimundos/selim':{id:'H2zQVPpLv5E',conferir:true},
  'raul-seixas/maluco-beleza':{id:'OTFN-zCSLY4'},
  'rita-lee/agora-so-falta-voce':{id:'JJhKbpjfXnQ',conferir:true},
  'rita-lee/banho-de-espuma':{id:'HieqZ6M4Jzc',conferir:true},
  'rita-lee/minha-vida-in-my-life':{id:'4InSuadZzIU',conferir:true},
  'seu-jorge/amiga-da-minha-mulher':{id:'BwGZKIx5FN8',conferir:true},
  'seu-jorge/burguesinha':{id:'bWSn9jL1g7I',conferir:true},
  'seu-jorge/carolina':{id:'EN-pSa4c0Fk',conferir:true},
  'seu-jorge/felicidade':{id:'XQJOQcpsrTw',conferir:true},
  'seu-jorge/mina-do-condominio':{id:'uWWMtgPwtOg',conferir:true},
  'seu-jorge/mina-feia':{id:'i1uuzlLTZng',conferir:true},
  'seu-jorge/pretinha':{id:'KbJcoKUfpcU',conferir:true},
  'seu-jorge/sao-gonca':{id:'KbJcoKUfpcU',conferir:true},
  'seu-jorge/seu-olhar':{id:'_Tm7LxsPwWI',conferir:true},
  'seu-jorge/tive-razao':{id:'FanRuQSiKgE',conferir:true},
  'skank/tao-seu':{id:'d8ya4EZdgWg',conferir:true},
  'skank/vou-deixar':{id:'j9tAJ3ZyLMY'},
  'so-pra-contrariar/domingo':{id:'kXDgcjBxlTo',conferir:true},
  'so-pra-contrariar/que-se-chama-amor':{id:'hT4J252ISfY',conferir:true},
  'the-beatles/dont-let-me-down':{id:'EyHKuyGsu4U',conferir:true},
  'the-beatles/hey-jude':{id:'mQER0A0ej0M',conferir:true},
  'the-eagles/hotel-california':{id:'dLl4PZtxia8',conferir:true},
  'tim-maia/azul-da-cor-do-mar':{id:'A9kTV-wpiWk'},
  'tim-maia/um-dia-de-domingo':{id:'1VyQ7SRn0cU',conferir:true},
  'titas/enquanto-houver-sol':{id:'3POrNGHfBsc',conferir:true},
  'titas/flores':{id:'5I-KA6A0KmQ',conferir:true},
  // Gravação do disco no lugar do clipe ao vivo. O tom não foi medido.
  'titas/marvin':{id:'G4Ph3mZgNmQ',conferir:true},
  'tribalistas/vilarejo':{id:'WibtVWwW-EA',conferir:true},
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
