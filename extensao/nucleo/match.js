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

export const common=new Set('eu ce me te que amor meu minha vida nao gente pra seu sua uma com por mas sem como tao ela ele voce'.split(' '))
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
      // Um pedaço que cabe em vários versos vale para o próximo, na ordem da letra.
      const next=hit.index===cursor+1 && hit.exact>=3 && hit.distinct>=3 && hit.exact===phrase.split(' ').length &&
        words(phrase).some(word=>!search.map[cursor].words.includes(word))
      return {index:hit.index,certain:hit.score>=.7 || hit.whole || next}
    }
    return null
  }
}

// Inglês cantado com sotaque brasileiro. O reconhecedor em português devolve
// o som com outra grafia, como "tu gueda" para together. Compare pronúncias
// aproximadas, só nos próximos versos que tenham palavras em inglês.
const english=new Map(Object.entries({
  the:'de',you:'iu',your:'ior',and:'end',are:'ar',is:'is',my:'mai',by:'bai',bye:'bai',hi:'rai',
  one:'uan',all:'ol',every:'evri',everything:'evritin',together:'tugeder',love:'lov',come:'kam',
  gonna:'gona',wanna:'uana',really:'rili',give:'giv',up:'ap',power:'pauer',music:'miusik',
  people:'pipou',boy:'boi',yeah:'ie',hello:'relou',good:'gud',say:'sei',high:'rai',her:'rer',
  gone:'gon',done:'dan',cause:'kos',because:'bikos',tune:'tiun',be:'bi',he:'ri',she:'xi',we:'ui',
  what:'uat',have:'rev',some:'sam',fun:'fan',now:'nau',with:'uid',that:'det',this:'dis',they:'dei',
  i:'ai',know:'nou',want:'uant',dont:'dont',baby:'beibi',world:'uord',heart:'rart',girl:'guerl',
  life:'laif',time:'taim',more:'mor',will:'uil',get:'guet',let:'let',on:'on',hey:'rei',got:'got',
  of:'of',to:'tu',in:'in',it:'it',for:'for',fire:'faier',whoa:'uou',wow:'uau',reggae:'regue',legalize:'ligalais'
}))
// Estas grafias também existem em português e não identificam o idioma.
const shared=new Set('i of in it on to for come some fire done gone tune dont'.split(' '))
const foreignWord=word=>english.has(word) && !shared.has(word) ||
  /w|th|sh|ck|ght|(?<!o)oo(?![ou])|ee(?!n)|[^aeiou]y|ay|ey/.test(word)
const raw=text=>text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/['’]/g,'').match(/[a-z0-9]+/g) || []
function pronounce(word){
  if(english.has(word))return english.get(word)
  if(!foreignWord(word))return word.replace(/^h/,'')
  return word.replace(/ight/g,'ait').replace(/igh/g,'ai').replace(/th/g,'d').replace(/ck/g,'k')
    .replace(/sh/g,'x').replace(/^wh|w/g,'u').replace(/ee|ea/g,'i').replace(/oo/g,'u').replace(/[ae]y/g,'ei')
    .replace(/^h/,'r').replace(/y/g,'i').replace(/a([^aeiou])e$/,'ei$1').replace(/i([^aeiou])e$/,'ai$1')
}
// Junte pares que o sotaque e o reconhecedor confundem, como t e d.
function phonemes(tokens){
  return tokens.map(pronounce).join('').replace(/ch|sh/g,'x').replace(/lh/g,'li').replace(/nh/g,'ni').replace(/ph/g,'f')
    .replace(/qu/g,'k').replace(/gu(?=[ei])/g,'k').replace(/c(?=[ei])/g,'s').replace(/[cgq]/g,'k').replace(/z|ss/g,'s')
    .replace(/rr/g,'r').replace(/h/g,'').replace(/d/g,'t').replace(/b/g,'p').replace(/v/g,'f').replace(/j/g,'x')
    .replace(/m/g,'n').replace(/w/g,'u').replace(/y/g,'i').replace(/(.)\1+/g,'$1')
}
const vowel=c=>/[aeiou]/.test(c)
const cost=c=>vowel(c)?.4:c==='r'?.5:1
const weigh=text=>[...text].reduce((sum,c)=>sum+cost(c),0)
function resemblance(a,b){
  let row=[0]
  for(const c of b)row.push(row.at(-1)+cost(c))
  for(const x of a){
    const next=[row[0]+cost(x)]
    for(let j=1;j<=b.length;j++){
      const y=b[j-1]
      const change=x===y?0:vowel(x) && vowel(y)?.2:Math.max(cost(x),cost(y))+.2
      next.push(Math.min(row[j-1]+change,row[j]+cost(x),next[j-1]+cost(y)))
    }
    row=next
  }
  return 1-row.at(-1)/Math.max(weigh(a),weigh(b),1)
}
export function createForeign(lines){
  const rows=lines.map(line=>{
    const tokens=raw(line)
    if(tokens.filter(foreignWord).length<tokens.length/3)return null
    const sound=phonemes(tokens)
    return weigh(sound)>=2.4?{sound,size:tokens.length}:null
  })
  return (cursor,text,last=lines.length-1)=>{
    const heard=raw(text)
    let best=null
    for(let index=cursor+1;cursor>=0 && index<=Math.min(cursor+2,last);index++){
      const row=rows[index]
      if(!row)continue
      for(let n=1;n<=Math.min(heard.length,row.size+4);n++){
        const score=resemblance(row.sound,phonemes(heard.slice(-n)))
        if(score>=.7 && (!best || score>best.score+.05))best={index,score,certain:score>=.78}
      }
    }
    return best
  }
}

// Em coro, as palavras de duas vozes chegam entrelaçadas e o alinhamento em
// ordem falha. Conte quantas palavras de cada um dos próximos versos foram
// ouvidas, exigindo ao menos uma que não exista no verso atual.
export function createCrowd(lines){
  const rows=lines.map(line=>[...new Set(words(line))].filter(word=>word.length>2))
  return (cursor,text,last=lines.length-1)=>{
    if(cursor<0)return null
    const heard=words(text).slice(-10)
    let best=null
    for(let index=cursor+1;index<=Math.min(cursor+3,last);index++){
      const row=rows[index]
      const hits=row.filter(word=>heard.some(token=>token===word || similar(word,token)))
      const coverage=hits.length/Math.max(row.length,1)
      if(hits.length<2 || coverage<.6 || hits.every(word=>rows[cursor].includes(word)))continue
      if(!best || coverage>best.coverage+.1)best={index,coverage,certain:coverage>=.75}
    }
    return best
  }
}

// Um trecho repetido pode voltar com uma palavra trocada, como "Try and make" e
// "Try to make". Uma palavra não basta para pular até a repetição. Se o verso
// atual, ou o próximo, vem depois do mesmo verso e é quase igual, fique nele.
// Só uma palavra que ele não tem, como "por" em "minha, minha, por um dia", libera.
export function createTwins(lines){
  const rows=lines.map(words)
  return (cursor,index,text)=>{
    const heard=words(text)
    for(const near of [cursor,cursor+1]){
      if(near<1 || index<=near+1 || rows[near-1].join(' ')!==rows[index-1].join(' '))continue
      const shared=rows[index].filter(word=>rows[near].includes(word)).length
      const own=rows[index].some(word=>word.length>2 && !rows[near].includes(word) && heard.includes(word))
      if(!own && shared>=Math.max(rows[near].length,rows[index].length)*.6)return near
    }
    return index
  }
}

// "Alalalom" e "ô ô ô" quase nunca viram texto no reconhecedor. Não prenda a
// posição neles: duas palavras do começo do próximo verso com letra já bastam.
const chanted=/^(?!el[ae]$)(?:[aeo]*(?:l+[aeo]+)+[mh]*|l+a+i+a*|h*[aeou]+h*|[hy]e+[iy]+|ye+a+h*|(?:na+){2,}|(?:tchu+)+)$/
// "Allalauê", "larará", "laiê" e "lauê": o mesmo canto em outras grafias.
const lala=/^(?:[aeo]*(?:l+a+[aeiou]*){2,}[mh]*|(?=.*l)(?:[lr]+a+[aeiou]*){3,}h*|la+[iu]+e+h*)$/
const sung=word=>chanted.test(word) || lala.test(word)
export const isChant=line=>{
  const tokens=raw(line)
  return tokens.join('').length>2 && tokens.every(sung)
}
export function createChant(lines){
  const chants=lines.map(isChant),rows=lines.map(words)
  return (cursor,text,last=lines.length-1)=>{
    if(cursor<0)return null
    const heard=words(text)
    let next=cursor+1
    while(next<=last && chants[next])next++
    if(next<=last && (chants[cursor] || next>cursor+1)){
      const row=rows[next]
      for(let n=Math.min(row.length,heard.length);n>1;n--){
        const start=row.slice(0,n)
        if(start.join(' ')===heard.slice(-n).join(' ') && start.some(word=>word.length>3 && !common.has(word)))
          return {index:next,certain:true}
      }
    }
    // Se algo parecido foi ouvido, o verso já é esse.
    const tail=raw(text).slice(-2)
    if(!chants[cursor] && cursor<last && chants[cursor+1] && (
        lala.test(tail.at(-1) || '') && tail.at(-1).length>4 || tail.length===2 && tail.every(word=>word.length>2 && sung(word))))
      return {index:cursor+1,certain:true}
    return null
  }
}

// Num refrão que se repete, o reconhecedor às vezes devolve só algo de som
// parecido: "linda essa é do céu" no lugar de "eu dizia: ainda é cedo". Ali
// dentro, o som aproximado basta para ir à próxima repetição. Fora, não.
export function createRefrain(lines){
  // O "e" ou o "ah" do começo muda de uma repetição para a outra, e quase nunca
  // chega ao texto.
  const spoken=lines.map(line=>{
    const all=raw(line)
    return all.slice(Math.max(0,all.findIndex(word=>!/^(?:e|a|o|ai|[aeo]h)$/.test(word))))
  })
  const keys=spoken.map(tokens=>tokens.join(' '))
  const again=keys.map((key,i)=>!!key && keys.some((other,j)=>j!==i && Math.abs(j-i)<=4 && other===key))
  const block=again.map((yes,i)=>{
    let from=i,to=i
    while(again[from-1])from--
    while(again[to+1])to++
    return yes && to-from>=2
  })
  const rows=lines.map((line,i)=>{
    const tokens=spoken[i],sound=phonemes(tokens)
    // Uma palavra só, repetida, não tem som que a distinga.
    return block[i] && new Set(tokens).size>2 && weigh(sound)>=4?{sound,size:tokens.length}:null
  })
  return (cursor,text,last=lines.length-1)=>{
    if(cursor<0 || !block[cursor] && !block[cursor+1])return null
    const heard=raw(text)
    let best=null
    for(let index=cursor+1;index<=Math.min(cursor+3,last) && block[index];index++){
      const row=rows[index]
      if(!row)continue
      for(let n=2;n<=Math.min(heard.length,row.size+3);n++){
        const score=resemblance(row.sound,phonemes(heard.slice(-n)))
        if(score>=.5 && (!best || score>best.score+.05))best={index,score,same:keys[index]===keys[cursor]}
      }
    }
    return best
  }
}
