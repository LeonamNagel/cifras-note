// Normalização restrita a variações frequentes no canto em português.
const variants=new Map(Object.entries({
  para:'pra', estava:'tava', estou:'to', esta:'ta', voce:'ce', tambem:'tbm',
  porque:'pq', estamos:'tamos', estao:'tao'
}))
function tokenize(text){
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'')
    .replace(/([aeiou])\1+/g,'$1').match(/[a-z0-9]+/g) || []
}
function legacyWords(text){
  const tokens=tokenize(text)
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
function evidence(lines,heard,echo){
  let prev=new Float32Array(heard.length+1), row=prev.slice()
  let prior='',before=''
  return lines.map((line,index)=>{
    // O navegador pode fundir uma resposta curta com o fim do verso anterior.
    // Preserve os dois caminhos até o próximo verso, sem simular palavras.
    const withoutEcho=index===echo ? prev.slice() : null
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
    if(withoutEcho)for(let j=1;j<=heard.length;j++)prev[j]=Math.max(prev[j],withoutEcho[j])
    return best
  })
}

// O índice é preparado uma vez por paginação. Não armazena transcrições.
export function createMatcher(lines){
  const lyrics=lines.map(legacyWords)
  const keys=lyrics.map(line=>line.join(' '))
  const echoes=lyrics.map((line,i)=>{
    const previous=lyrics[i-1]
    return previous && line.length>0 && line.length<=3 && previous.length>line.length &&
      line.every((word,j)=>word===previous[previous.length-line.length+j])
  })
  return (cursor,transcript,{first=0,last=lines.length-1,kinds=[],confidence=0,rapid=false}={})=>{
    const heard=legacyWords(transcript).slice(-14)
    if(heard.length<2 || new Set(heard).size<2 || heard.join('').length<7)return null
    const start=cursor<0 ? first : cursor
    // Enquanto o verso anterior ainda puder participar das 14 palavras,
    // mantenha a alternativa também nas próximas linhas do refrão.
    let echo=-1
    for(let i=Math.min(cursor+1,lyrics.length-1),n=0;i>0 && n<heard.length;i--){
      if(echoes[i]){echo=i;break}
      n+=lyrics[i].length
    }
    const scores=evidence(lyrics,heard,echo)
    // O clique e as setas redefinem o cursor. A voz só procura dali em diante.
    let best=null, runner=-Infinity
    for(let i=Math.max(start,first);i<=last;i++){
      const delta=i-start
      const nearby=delta<=2
      const score=scores[i]
      if(score < (nearby?6:8))continue
      const rank=score-Math.min(delta*.45,4)
      // Quando o mesmo refrão cabe em vários pontos, a próxima ocorrência
      // não deve empatar com a última só porque ambas ficaram distantes.
      if(best && kinds[i]==='chorus' && kinds[best.index]==='chorus' &&
          keys[i]===keys[best.index] && score<=best.score)continue
      if(best && rank<=best.rank){
        runner=Math.max(runner,rank)
        continue
      }
      if(best)runner=best.rank
      best={index:i,rank,score,nearby}
    }
    if(!best)return null
    const {index,score,nearby,rank}=best
    if(!nearby && rank-runner<1)return null
    const weak=confidence>0 && confidence<.45
    if(weak && score<10)return null
    const certain=!weak && score>=8 && (nearby || score>=10) &&
      (!rapid || nearby)
    return {index,certain}
  }
}

export function match(lines,cursor,transcript){
  return createMatcher(lines)(cursor,transcript)?.index ?? -1
}

// O comparador acima é a linha de base. A busca abaixo separa evidência
// textual de decisões de movimento e não depende da paginação.
export function words(text){
  return tokenize(text).map(token=>token==='vamos'?'vamo':variants.get(token) || token)
}

const common=new Set('eu ce me te que amor meu minha vida nao gente pra seu sua uma com por mas sem como tao ela ele voce'.split(' '))
function sound(word){
  return word.replace(/ch/g,'x').replace(/ss|c(?=[ei])|z/g,'s').replace(/g(?=[ei])/g,'j')
    .replace(/ou$/,'o').replace(/ndo$/,'no').replace(/([aei])r$/,'$1')
}

// Frequência por verso e por seção. A mesma frase pode apontar a
// várias posições, mesmo quando a seção não tem título de refrão.
function songMap(lines,sections){
  const groups=new Map(),frequency=new Map(),regions=new Map(),pairs=new Map()
  const map=lines.map((line,index)=>{
    const tokens=words(line),key=tokens.join(' '),section=sections[index] ?? index
    if(!groups.has(key))groups.set(key,[])
    const repeats=groups.get(key)
    repeats.push(index)
    for(const word of new Set(tokens)){
      frequency.set(word,(frequency.get(word) || 0)+1)
      if(!regions.has(word))regions.set(word,new Set())
      regions.get(word).add(section)
    }
    const phrases=tokens.map((word,i)=>i?tokens[i-1]+' '+word:'')
    for(const pair of new Set(phrases))pairs.set(pair,(pairs.get(pair) || 0)+1)
    return {index,section,words:tokens,repeats,phrases}
  })
  for(const row of map){
    row.tokens=row.words.map((word,i)=>{
      const count=frequency.get(word)
      const generic=word.length<=2 || common.has(word)
      const local=regions.get(word).size===1
      const weight=generic ? .32 : .72+.55/Math.sqrt(count)+(local ? .13 : 0)
      return {word,sound:sound(word),weight,unique:!generic && count===1,
        pair:i && pairs.get(row.phrases[i])===1}
    })
    delete row.phrases
  }
  return map
}

// Alinhamento local ponderado. Cada célula indica a melhor forma de
// chegar àquele par de palavras. A última palavra ouvida precisa casar:
// não ressuscite uma frase antiga quando a escuta termina em conversa.
function alignLine(row,heard,phonetic,grid,trace){
  const width=heard.length+1
  const {tokens}=row
  let end=0,best=0
  for(let i=0;i<tokens.length;i++){
    const {word,sound,weight,pair}=tokens[i]
    for(let j=1;j<width;j++){
      const at=(i+1)*width+j,diag=at-width-1,token=heard[j-1]
      const exact=word===token
      const fuzzy=!exact && (similar(word,token) ||
        (word.length>=4 && token.length>=3 && sound===phonetic[j-1]) ||
        (j===width-1 && token.length>=4 && word.startsWith(token)))
      let value=0,step=0
      if(exact || fuzzy){
        value=grid[diag]+(exact?weight:weight*.62)
        if(pair && trace[diag]===1)value+=.2
        step=exact?1:2
      }else if(i && token.length>word.length && tokens[i-1].word+word===token){
        value=grid[diag-width]+(weight+tokens[i-1].weight)*.86
        step=3
      }else if(j>1 && word.length>token.length && heard[j-2]+token===word){
        value=grid[diag-1]+weight*.9
        step=4
      }else if(i && j>1 && word===heard[j-2] && tokens[i-1].word===token){
        value=grid[diag-width-1]+(weight+tokens[i-1].weight)*.78
        step=5
      }
      if(step && j===width-1 && value>best){
        best=value
        end=i+1
      }
      // Omissão ou improviso. Nenhum deles confirma o fim da frase.
      if(j<width-1){
        if(grid[at-width]-.56>value && trace[at-width]!==6){value=grid[at-width]-.56;step=6}
        if(grid[at-1]-.56>value && trace[at-1]!==7){value=grid[at-1]-.56;step=7}
      }
      grid[at]=value
      trace[at]=step
    }
  }
  if(!end)return null
  let i=end,j=width-1,hits=0,exact=0,unique=0
  const seen=new Set()
  while(i && j){
    const step=trace[i*width+j]
    if(!step)break
    if(step===6){i--;continue}
    if(step===7){j--;continue}
    const count=step===3 || step===5?2:1
    if(step===1)exact++
    for(let k=0;k<count;k++){
      const token=tokens[--i]
      if(step===1 && token.unique && !seen.has(token.word))unique++
      seen.add(token.word)
      hits++
    }
    j-=step===4 || step===5?2:1
  }
  const distinct=seen.size
  // Escala heurística, não uma probabilidade. Repetir a mesma palavra
  // não pode dar a força de uma sequência de palavras diferentes.
  const whole=exact===tokens.length && exact===heard.length-j
  const floor=whole && !j ? .60+.04*Math.min(3,distinct-2) : 0
  const score=Math.min(distinct===1 || heard.length-j===1 ? .46 : .97,
    Math.max(floor,1-Math.exp(-best*.53)))
  return {index:row.index,score,hits,distinct,exact,unique,progress:end,length:tokens.length,start:j,whole}
}

export function createSearch(lines,sections=[]){
  const map=songMap(lines,sections)
  const cells=21*(map.reduce((max,row)=>Math.max(max,row.words.length),0)+1)
  const grid=new Float32Array(cells),trace=new Uint8Array(cells)
  function search(transcript,cursor=-1,first=0,last=map.length-1){
    const heard=words(transcript).slice(-20)
    if(!heard.length)return []
    grid.fill(0)
    trace.fill(0)
    const phonetic=heard.map(sound)
    const candidates=[]
    for(let i=first;i<=last;i++){
      const row=map[i]
      const hit=alignLine(row,heard,phonetic,grid,trace)
      if(!hit)continue
      // O contexto separa refrões iguais sem contar o verso anterior
      // como se fossem mais palavras cantadas no verso atual.
      let context=0
      for(let k=row.index-1,j=hit.start-1;k>=0 && j>=0 && context<8;k--){
        const previous=map[k].words
        for(let i=previous.length-1;i>=0 && j>=0 && context<8;i--){
          if(previous[i]!==heard[j]){j=-1;break}
          context++
          j--
        }
      }
      const delta=row.index-cursor
      const nearby=cursor<0 ? 0 : delta===0 ? .05 : delta===1 ? .045 : delta===2 ? .02 : 0
      const rank=hit.score*.8+nearby+.1*Math.min(context/4,1)+(hit.whole ? .05 : 0)
      candidates.push({...hit,rank,context})
    }
    candidates.sort((a,b)=>b.rank-a.rank || Math.abs(a.index-cursor)-Math.abs(b.index-cursor))
    return candidates.slice(0,5)
  }
  search.map=map
  return search
}

// Só tenta recuperar depois de uma posição conhecida. Uma palavra solta
// ou um trecho que já terminou antes do evento atual não basta.
export function createRecovery(lines){
  const search=createSearch(lines)
  return (cursor,text,fresh,last=lines.length-1)=>{
    if(cursor<0 || cursor>=last)return null
    const chunk=words(fresh)
    const tokens=(chunk.length>=2 ? chunk : words(text)).slice(-12)
    const extra=Math.min(2,chunk.length-1)
    for(let cut=0;cut<=extra;cut++){
      const phrase=tokens.slice(0,tokens.length-cut).join(' ')
      const hits=search(phrase,cursor,cursor,Math.min(cursor+24,last))
      const hit=hits.find(h=>h.distinct>=2 && h.exact>=1 && h.score>=.56)
      if(!hit || hit.index===cursor)continue
      const distance=hit.index-cursor
      if(distance>5 && !hit.whole && hit.score<.7)continue
      if(distance>2 && !hit.whole && hit.exact<2 && !hit.unique)continue
      if(cut && !hit.whole && hit.score<.66)continue
      return {index:hit.index,certain:hit.score>=.7 || hit.whole}
    }
    return null
  }
}
