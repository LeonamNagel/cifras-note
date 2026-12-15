// Normalização restrita a variações frequentes no canto em português.
const variants=new Map(Object.entries({
  para:'pra', estava:'tava', estou:'to', esta:'ta', voce:'ce', tambem:'tbm',
  porque:'pq', estamos:'tamos', estao:'tao'
}))
function words(text) {
  const tokens=text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'')
    .replace(/([aeiou])\1+/g,'$1').match(/[a-z0-9]+/g) || []
  return tokens.filter((t,i)=>!(t.length===1 && tokens[i-1]?.endsWith(t)))
    .map(token=>variants.get(token) || token)
}

function similar(a,b){
  if(Math.min(a.length,b.length)<5 || Math.abs(a.length-b.length)>1)return false
  let i=0
  while(i<a.length && a[i]===b[i])i++
  return a.slice(i+Number(a.length>=b.length))===b.slice(i+Number(b.length>=a.length))
}

// As palavras curtas contribuem pouco. O alinhamento local pode começar
// no meio de uma frase e desconta inserções, trocas e palavras omitidas.
function evidence(lines,heard){
  let prev=new Float32Array(heard.length+1), row=prev.slice()
  let prior='',before=''
  return lines.map(line=>{
    let best=0
    for(const word of line){
      for(let j=1;j<=heard.length;j++){
        const token=heard[j-1]
        const weight=word===token ? (word.length<3?1:3) : similar(word,token)?1.5:-2
        const aligned=prev[j-1]+weight
        row[j]=Math.max(0,aligned,prev[j]-2,row[j-1]-2)
        // Uma conversa após o verso não pode ser explicada pelo verso anterior.
        if(j===heard.length && weight>0){
          const nearEnd=heard.slice(-3,-1).some(t=>t===prior || t===before || similar(t,prior))
          if(nearEnd)best=Math.max(best,aligned)
        }
      }
      before=prior
      prior=word
      const used=prev
      prev=row
      row=used
    }
    return best
  })
}

// O índice é preparado uma vez por paginação. Não armazena transcrições.
export function createMatcher(lines){
  const lyrics=lines.map(words)
  return (cursor,transcript,{first=0,last=lines.length-1,sections=[],kinds=[],confidence=0,rapid=false}={})=>{
    const heard=words(transcript).slice(-14)
    if(heard.length<2 || new Set(heard).size<2 || heard.join('').length<7)return null
    const start=cursor<0 ? first : cursor
    const scores=evidence(lyrics,heard)
    let best=null, runner=-Infinity
    for(let i=0;i<=last;i++){
      const delta=i-start
      const repeat=delta<0
      // Só recue para uma seção já cantada com evidência forte.
      if(repeat && (cursor<0 || sections[i]==null ||
        (sections[i]!==sections[cursor] && kinds[i]!=='chorus')))continue
      if(i<first && !repeat)continue
      const nearby=!repeat && delta<=2
      const score=scores[i]
      if(score < (repeat?10:nearby?6:8))continue
      const rank=score-(repeat?2:0)-Math.min(Math.abs(delta)*.45,4)
      if(best && rank<=best.rank){
        runner=Math.max(runner,rank)
        continue
      }
      if(best)runner=best.rank
      best={index:i,rank,score,nearby,repeat}
    }
    if(!best)return null
    const {index,score,nearby,repeat,rank}=best
    const margin=rank-runner
    // Uma ocorrência distante empatada não deve deslocar o leitor.
    if((!nearby && margin<1) || (repeat && margin<2))return null
    const weak=confidence>0 && confidence<.45
    if(weak && score<10)return null
    const certain=!weak && score>=8 && (nearby || score>=10) &&
      (!rapid || nearby) && (!repeat || score>=10)
    return {index,certain,repeat}
  }
}

export function match(lines,cursor,transcript){
  return createMatcher(lines)(cursor,transcript)?.index ?? -1
}
