// Os exercícios do aquecimento de voz, na ordem de fazer. Só dados e contas:
// a tela e os testes usam as mesmas regras.
// `steps` são semitons acima da nota de base. Em `slide` a voz desliza entre
// eles, sem parar em cada nota. `rise` diz quantos semitons a base sobe antes
// de voltar. Com várias em `sing`, a vogal muda a cada rodada. `chord` é o
// acorde que o piano dá antes, maior se não vier nada. Sem `steps`, o exercício é só de respiração, guiado por `cues`:
// o que fazer, por quantos segundos e quanto ar fica no balão (0 a 1).
const major=[0,2,4,5,7,5,4,2,0]
const neck={id:'pescoco',name:'Pescoço e ombros',how:'Sentado ou em pé, com os ombros soltos. Só deixe a cabeça pesar, sem puxar e sem girar para trás.',
  cues:[['Cabeça para a direita, puxe o ar',4,1],['Solte o ar e deixe pesar',6,0],
    ['Cabeça para a esquerda, puxe o ar',4,1],['Solte o ar e deixe pesar',6,0],
    ['Queixo no peito, puxe o ar',4,1],['Solte o ar e relaxe os ombros',6,0]],times:2}
const yawn={id:'bocejo',name:'Bocejo com suspiro',how:'Comece um bocejo e sinta a garganta abrir. Solte o ar num “aah” que escorrega do agudo para o grave.',
  cues:[['Puxe o ar bocejando',4,1],['Suspire descendo, “aah”',5,0]],times:3}
const vu={id:'vu',name:'“Vuuu” soprado',how:'Lábios quase fechados, como quem sopra num cano. Solte um “vuuuu” com bastante ar, numa nota grave e confortável, a que vier.',
  cues:[['Puxe o ar pela barriga',4,1],['Solte num “vuuuuu” comprido',8,0]],times:3}
const ng={id:'ng',name:'“Ng” leve',how:'Segure o som do fim de “sing”, com a língua atrás e a boca solta. Volume de conversa, sentindo vibrar no nariz.',
  sing:'ng',steps:[0,4,7,4,0],beat:.9,rise:5}
const siren={id:'sirene',name:'Sirene',how:'Num “u” macio, escorregue até a nota de cima e volte, sem degraus. Se apertar, cante mais baixinho.',
  sing:'uuu',steps:[0,7,0],beat:2.8,rise:5,slide:true}
const five={id:'cinco',name:'Cinco notas',how:'Suba e desça cinco notas com o queixo solto e a garganta aberta do bocejo. A cada rodada muda a vogal.',
  sing:['ô','á','é','i','u'],steps:major,beat:.75,rise:5}
export const plans={
  quick:{label:'Rápido',list:[yawn,vu,ng,siren,five]},
  full:{label:'Completo',list:[
    neck,yawn,vu,
    {id:'canudo',name:'Canudo ou lábios',how:'Sopre som por um canudo, ou vibre os lábios num “brrr”. Escorregue até a nota de cima e volte.',
      sing:'brrr',steps:[0,7,0],beat:3,rise:5,slide:true},
    ng,
    {id:'nga',name:'Do “ng” ao “á”',how:'Comece no “ng” e abra para “á” enquanto desce. A vibração fica no mesmo lugar quando a boca abre.',
      sing:'ng-á',steps:[7,5,4,2,0],beat:.9,rise:5},
    siren,five,
    {id:'maior',name:'Acorde maior',how:'As três notas do acorde maior, o mais alegre. A cada rodada muda a vogal, e a garganta continua a mesma.',
      sing:['nô','ná','né','ni','nu'],steps:[0,4,7,4,0],beat:.9,rise:5},
    {id:'menor',name:'Acorde menor',how:'Igual ao anterior, só que a nota do meio desce meio tom e o som fica mais triste. Ouça bem essa nota.',
      sing:['mô','má','mé','mi','mu'],steps:[0,3,7,3,0],chord:[0,3,7],beat:.9,rise:5},
    {id:'oitava',name:'Subindo até a oitava',how:'Comece pelo acorde maior e siga de degrau em degrau até a oitava. Deixe a de cima leve, sem empurrar.',
      sing:['nu','nô','ná'],steps:[0,4,7,9,11,12,11,9,7,4,0],beat:.75,rise:2},
    {...yawn,id:'fim',name:'Bocejo para fechar',times:2}
  ]}
}

// A nota mais grave, com o lugar dela no violão.
export const lows=[
  {midi:48,name:'Dó',where:'5ª corda, 3ª casa'},
  {midi:47,name:'Si',where:'5ª corda, 2ª casa'},
  {midi:45,name:'Lá',where:'5ª corda solta'}
]
export const validWarmup=v=>!!v && typeof v==='object' && !Array.isArray(v) && Object.hasOwn(plans,v.plan) && lows.some(l=>l.midi===v.low)

// Sobe de meio em meio tom e volta, para terminar na nota mais grave.
export function bases(exercise,low){
  const up=Array.from({length:exercise.rise+1},(_,i)=>low+i)
  return [...up,...up.slice(0,-1).reverse()]
}
// O que cantar em cada rodada, a partir da 1. Na 0 é só ouvir.
export const syllable=(exercise,round)=>[exercise.sing].flat()[Math.max(0,round-1)%[exercise.sing].flat().length]
// O acorde avisa o tom da rodada e dá tempo de respirar.
export const breath=2
export function notesOf(exercise,base){
  return exercise.steps.map((step,i)=>({midi:base+step,at:breath+i*exercise.beat,long:exercise.beat*(i===exercise.steps.length-1 && !exercise.slide?2:1)}))
}
export function roundTime(exercise){
  if(!exercise.steps)return exercise.cues.reduce((sum,[,long])=>sum+long,0)
  const last=notesOf(exercise,0).at(-1)
  // No deslize, a última nota é só a chegada.
  return exercise.slide?last.at+.4:last.at+last.long
}
// A primeira rodada é só para ouvir.
export const seconds=exercise=>roundTime(exercise)*(exercise.steps?bases(exercise,0).length+1:exercise.times)
export const minutes=plan=>Math.round(plans[plan].list.reduce((sum,e)=>sum+seconds(e),0)/60)
