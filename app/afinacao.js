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
// Janela em amostras. Quase 0,2 s de som deixa a leitura dos bordões firme.
export const windowFor=rate=>rate>50000?16384:8192

function biquad(input,rate,freq,high){
  const w=2*Math.PI*freq/rate,cos=Math.cos(w),alpha=Math.sin(w)/Math.SQRT2,a0=1+alpha
  const edge=(high?1+cos:1-cos)/2/a0,middle=(high?-2:2)*edge,a1=-2*cos/a0,a2=(1-alpha)/a0
  const out=new Float32Array(input.length)
  let x1=0,x2=0,y1=0,y2=0
  for(let i=0;i<input.length;i++){
    const x=input[i],y=edge*x+middle*x1+edge*x2-a1*y1-a2*y2
    out[i]=y
    x2=x1;x1=x;y2=y1;y1=y
  }
  return out
}
// Tira o zumbido da tomada, o chiado e os harmônicos altos, que nas cordas de
// aço soam um pouco agudos. Depois reduz as amostras, para calcular rápido.
function prepare(samples,rate){
  const clean=biquad(biquad(biquad(samples,rate,72,true),rate,1100),rate,1100)
  const step=Math.max(1,Math.floor(rate/22000)),skip=Math.floor(samples.length*.06)
  const result=new Float32Array(Math.floor((clean.length-skip)/step))
  for(let i=0;i<result.length;i++)result[i]=clean[skip+i*step]
  return [result,rate/step]
}

// Compara o som com ele mesmo atrasado. O primeiro atraso em que os dois quase
// coincidem é o período da corda, mesmo quando o microfone corta o grave.
export function detectPitch(input,inputRate){
  const [samples,rate]=prepare(input,inputRate)
  let power=0
  for(const value of samples)power+=value*value
  if(Math.sqrt(power/samples.length)<.0004)return null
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
  // Palmas, conversa e violões juntos não têm um período claro. O microfone do
  // notebook suja a corda, então a exigência não pode ser alta demais.
  if(best<.82)return null
  const summit=i=>{
    const before=match[i-1],after=match[i+1],bend=before-2*match[i]+after
    return i+(bend?(before-after)/(2*bend):0)
  }
  // Vários períodos seguidos medem melhor que um só.
  const first=summit(peaks.find(i=>match[i]>=best*.93))
  let period=first
  for(let n=2;n*first<longest;n++){
    const next=peaks.find(i=>Math.abs(i-n*period)<=1.5)
    if(!next || match[next]<best*.93)break
    period=summit(next)/n
  }
  return rate/period
}

// Tempo que a última leitura fica na tela depois que o som acaba.
const HOLD=3000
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
      const value=centsBetween(freq,targets[current])
      // Girar a tarraxa move o ponteiro na hora. Parada, a média segura o tremor.
      if(recent.length>2 && recent.slice(-2).every(c=>Math.abs(c-value)<8) && Math.abs(median(recent)-value)>6)recent=recent.slice(-2)
      recent.push(value)
      if(recent.length>9)recent.shift()
    }else if(current!==null && now-heard>HOLD)reset()
    if(current===null || !recent.length)return null
    // Média do miolo: ignora os extremos e não salta entre leituras.
    const sorted=[...recent].sort((a,b)=>a-b),cut=Math.floor(sorted.length/4)
    const middle=sorted.slice(cut,sorted.length-cut)
    const cents=middle.reduce((sum,c)=>sum+c,0)/middle.length
    // Logo após o toque a corda soa aguda e desce. Espere ela assentar, mas
    // aceite o tremor de alguns centésimos que o microfone do notebook traz.
    const settled=recent.length>=5 && middle.at(-1)-middle[0]<12
    // Para confirmar, a corda fica um instante no ponto. Depois há uma folga
    // maior, para a palavra "afinada" não piscar.
    if(Math.abs(cents)>(tuned?9:5)){since=null;tuned=false}
    else if(freq && (settled || tuned)){
      since??=now
      if(now-since>=400)tuned=true
    }
    return {index:current,cents,note,tuned,fading:now-heard>400}
  }
  return {push,reset,lock(index){locked=index;reset()}}
}
