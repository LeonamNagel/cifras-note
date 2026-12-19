// Cálculo do afinador, sem tela nem microfone, para poder testar.
export const instruments={
  violao:{label:'Violão',strings:[['E',2],['A',2],['D',3],['G',3],['B',3],['E',4]]},
  ukulele:{label:'Ukulele',strings:[['G',4],['C',4],['E',4],['A',4]]}
}
const names=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B']
const midi=freq=>69+12*Math.log2(freq/440)
export const frequency=([name,octave])=>440*2**((names.indexOf(name)+12*(octave+1)-69)/12)
export const noteName=freq=>names[((Math.round(midi(freq))%12)+12)%12]
export const centsBetween=(freq,target)=>1200*Math.log2(freq/target)

const LOWEST=62, HIGHEST=700
// Compara o som com ele mesmo atrasado. O primeiro atraso em que os dois quase
// coincidem é o período da corda, mesmo quando o microfone corta o grave.
export function detectPitch(samples,rate){
  let power=0
  for(const value of samples)power+=value*value
  if(Math.sqrt(power/samples.length)<.002)return null
  const longest=Math.ceil(rate/LOWEST), shortest=Math.floor(rate/HIGHEST)
  const size=samples.length-longest-1
  if(size<longest)return null
  const match=new Float32Array(longest+2)
  let base=0,moved=0
  for(let i=0;i<size;i++)base+=samples[i]*samples[i]
  moved=base
  for(let lag=1;lag<match.length;lag++){
    moved+=samples[size+lag-1]**2-samples[lag-1]**2
    let sum=0
    for(let i=0;i<size;i++)sum+=samples[i]*samples[i+lag]
    match[lag]=2*sum/(base+moved || 1)
  }
  const peaks=[]
  let lag=1
  while(lag<match.length && match[lag]>0)lag++
  for(;lag<=longest;lag++){
    if(lag>=shortest && match[lag]>0 && match[lag]>match[lag-1] && match[lag]>=match[lag+1])peaks.push(lag)
  }
  const best=Math.max(0,...peaks.map(i=>match[i]))
  // Palmas, conversa e violões juntos não têm um período claro.
  if(best<.88)return null
  const chosen=peaks.find(i=>match[i]>=best*.93)
  const before=match[chosen-1],peak=match[chosen],after=match[chosen+1]
  const bend=before-2*peak+after
  return rate/(chosen+(bend?(before-after)/(2*bend):0))
}

const median=list=>[...list].sort((a,b)=>a-b)[Math.floor(list.length/2)]
// Transforma leituras soltas em uma indicação estável. Sem corda escolhida,
// usa a mais próxima do som.
export function createTracker(strings){
  const targets=strings.map(frequency)
  let locked=null,current=null,candidate=null,recent=[],heard=0,since=null,tuned=false,note=''
  function reset(){
    current=candidate=since=null
    recent=[]
    tuned=false
  }
  function push(freq,now){
    if(freq){
      const distances=targets.map(target=>Math.abs(centsBetween(freq,target)))
      const index=locked ?? distances.indexOf(Math.min(...distances))
      // Longe de todas as cordas, é voz ou outro som.
      if(distances[index]>(locked===null?350:900))freq=null
      else if(index!==current && candidate!==index){
        // Uma leitura isolada em outra corda não troca a indicação.
        candidate=index
        freq=null
      }else{
        if(index!==current){reset();current=index}
        candidate=null
      }
    }
    if(freq){
      heard=now
      note=noteName(freq)
      recent.push(centsBetween(freq,targets[current]))
      if(recent.length>5)recent.shift()
    }else if(current!==null && now-heard>1500)reset()
    if(current===null || !recent.length)return null
    const cents=median(recent)
    // Para confirmar, a corda fica um instante no ponto. Depois há uma folga
    // maior, para a palavra "afinada" não piscar.
    if(Math.abs(cents)>(tuned?9:5)){since=null;tuned=false}
    else if(freq){
      since??=now
      if(now-since>=400)tuned=true
    }
    return {index:current,cents,note,tuned}
  }
  return {push,reset,lock(index){locked=index;reset()}}
}
