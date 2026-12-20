// Encaixa os versos da cifra em uma melodia sem letra sincronizada.
// Cada verso procura um trecho com tantas notas quantas sílabas, separado por
// pausas, em que a harmonia do arquivo bate com os acordes escritos no verso.
import {plain,chordsOf} from '../app/melodia.js'
import {tones,transpose} from '../app/harmony.js'
const mod=n=>((n%12)+12)%12
// Calibrados contra músicas cuja letra sincronizada dá o gabarito.
export const usual={chord:2.2,gap:.75,size:1.9,same:1.1,leave:.58,idle:.009}
// Outras regulagens plausíveis. Um verso só é confiável se elas concordam.
const others=[{chord:1.2},{chord:3.6},{gap:.4},{gap:1.2},{size:1.1},{size:3},{leave:.2},{same:.3,leave:1.2}]

// Em português as vogais vizinhas se juntam entre palavras; em inglês o "e"
// do fim costuma ser mudo.
export function syllables(text,english=false){
  const words=text.replace(/\[[^\]]+\]/g,'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
    .replace(/['’]/g,'').match(/[a-z]+/g) || []
  if(english)return words.reduce((sum,w)=>{
    const short=w.length>3?w.replace(/([^aeioul])e(s?)$/,'$1$2').replace(/([^aeioutd])ed$/,'$1d'):w
    return sum+Math.max(1,short.match(/[aeiouy]+/g)?.length || 0)
  },0)
  return words.map(w=>w.replace(/qu(?=[ei])/g,'k').replace(/gu(?=[ei])/g,'g')).join(' ')
    .replace(/([aeiou]) +h?(?=[aeiou])/g,'$1').match(/[aeiouy]+/g)?.length || words.length
}
export const isEnglish=rows=>{
  const words=rows.join(' ').toLowerCase().match(/[a-z']+/g) || []
  return words.filter(w=>/^(the|you|and|to|is|it|of|my|in|i'm|your)$/.test(w)).length>words.length*.1
}

// Quanto cada acorde da cifra combina com o que o arquivo toca em cada instante.
function harmonyAt(others,times,names){
  const sorted=others.slice().sort((a,b)=>a.at-b.at)
  const specs=names.map(tones)
  return times.map(at=>{
    const now=[]
    for(const n of sorted){
      if(n.at>at+.12)break
      if(n.end>at+.12 || n.at>at-.25)now.push(n)
    }
    const weight=Array(12).fill(0)
    let low=null
    for(const n of now){weight[mod(n.midi)]++;if(!low || n.midi<low.midi)low=n}
    const total=weight.reduce((a,b)=>a+b,0)
    return specs.map(spec=>Array.from({length:12},(_,s)=>{
      if(!spec || !total)return .4
      let inside=0
      for(let k=0;k<12;k++)if(weight[k] && spec.notes.has(mod(k+s)))inside+=weight[k]
      return inside/total*.6+(mod(low.midi+s)===spec.bass?.4:0)
    }))
  })
}

// Descobre o tom do arquivo seguindo a sequência de acordes da cifra do começo
// ao fim, com direito a repetir, pular e voltar. Contra 280 arquivos de tom
// conhecido, acertou 276. Não prova que a música é a mesma: muitas têm
// sequências parecidas.
export function toneOf({line,others},rows,offset=0){
  const step=.5,names=[]
  for(const row of rows)for(const {chord} of chordsOf(row)){
    const name=transpose(chord,offset)
    if(name!==names.at(-1))names.push(name)
  }
  const kinds=[...new Set(names)]
  if(names.length<8 || kinds.length<3 || !others.length)return null
  const end=others.concat(line).reduce((v,n)=>Math.max(v,n.end),0)
  const N=Math.min(900,Math.ceil(end/step))
  const heard=Array.from({length:N},()=>Array(12).fill(0)),low=Array(N).fill(null)
  for(const n of others)for(let i=Math.floor(n.at/step);i<=Math.min(N-1,Math.floor(n.end/step));i++){
    const size=Math.min(n.end,(i+1)*step)-Math.max(n.at,i*step)
    if(size<=.03)continue
    heard[i][mod(n.midi)]+=size
    if(size>.15 && (low[i]===null || n.midi<low[i]))low[i]=n.midi
  }
  const order=names.map(n=>kinds.indexOf(n)),specs=kinds.map(tones)
  const sums=heard.map(h=>h.reduce((a,b)=>a+b,0))
  const list=Array.from({length:12},(_,s)=>{
    let path=order.map(()=>0)
    for(let i=0;i<N;i++){
      const fits=specs.map(spec=>{
        if(!spec || !sums[i])return .35
        let inside=0
        for(const t of spec.notes)inside+=heard[i][mod(t-s)]
        return inside/sums[i]*.6+(low[i]!==null && mod(low[i]+s)===spec.bass?.4:0)
      })
      const back=Math.max(...path)-1.5
      path=path.map((v,k)=>Math.max(v,k?path[k-1]-.12:-Infinity,k>1?path[k-2]-.5:-Infinity,back)+fits[order[k]])
    }
    return {s,value:Math.max(...path)/N}
  }).sort((a,b)=>b.value-a.value)
  const [first,second]=list
  return {tom:first.s>6?first.s-12:first.s,value:first.value,margin:first.value-second.value}
}

// rows: versos na ordem em que são cantados. Devolve, para cada verso, o trecho
// de notas [first,last] e a nota do encaixe no melhor dos doze tons.
export function fit({line,others:band},rows,offset=0,tom=null){
  const english=isEnglish(rows)
  const texts=rows.map(row=>({key:plain(row),count:Math.max(1,syllables(row,english)),chords:chordsOf(row)}))
  let last=null
  for(const t of texts){
    t.use=t.chords.length?t.chords.map(c=>({at:c.at/Math.max(1,t.key.length),name:transpose(c.chord,offset)})):last?[{at:0,name:last}]:[]
    if(t.use.length)last=t.use.at(-1).name
  }
  const names=[...new Set(texts.flatMap(t=>t.use.map(u=>u.name)))]
  if(!names.length || line.length<rows.length)return null
  const heat=harmonyAt(band,line.map(n=>n.at),names)
  const N=line.length
  const gap=i=>i<=0 || i>=N?1.2:Math.min(1.2,Math.max(0,line[i].at-line[i-1].end)+(line[i].at-line[i-1].at)*.3)
  // O começo da voz pode vir depois de uma introdução no mesmo canal.
  const lead=j=>j?-.2-Math.min(j,60)*.01:0
  function walk(s,models,weights=usual){
    let best=Array.from({length:N+1},(_,j)=>lead(j))
    const back=[]
    for(const t of texts){
      const next=best.map(v=>v-1.2),from=Array(N+1).fill(null)
      const low=Math.max(1,Math.floor(t.count*.6)),high=Math.ceil(t.count*1.5)+1
      const model=models?.[t.key]
      for(let a=0;a<N;a++){
        const open=gap(a)
        for(let size=low;size<=high && a+size<=N;size++){
          const b=a+size
          if(size>1 && line[b-1].at-line[a].at>12)break
          let match=0
          for(const u of t.use)match+=heat[Math.min(b-1,a+Math.round(u.at*size))][u.index][s]
          match=t.use.length?match/t.use.length:.4
          const off=Math.abs(size-t.count)/Math.max(3,t.count)
          let value=best[a]+(match-.4)*weights.chord+open*weights.gap+gap(b)*weights.gap-off*weights.size
          if(model && value+weights.same>next[b])value+=likeness(model,tune.slice(a,b))*weights.same
          if(value>next[b]){next[b]=value;from[b]={a,match}}
        }
      }
      // Notas que sobram entre dois versos são solo ou improviso. Pagam
      // para começar e quase nada para continuar.
      let idle=-Infinity,since=0
      for(let j=1;j<=N;j++){
        if(next[j-1]-weights.leave>idle-weights.idle && !from[j-1]?.skip){idle=next[j-1]-weights.leave;since=j-1}
        else idle-=weights.idle
        if(idle>next[j]){next[j]=idle;from[j]={skip:since}}
      }
      back.push(from)
      best=next
    }
    let j=0
    for(let k=1;k<=N;k++)if(best[k]+lead(N-k)>best[j]+lead(N-j))j=k
    const spots=Array(texts.length).fill(null),value=best[j]
    for(let i=texts.length-1;i>=0;i--){
      while(back[i][j]?.skip!==undefined)j=back[i][j].skip
      const f=back[i][j]
      if(!f)continue
      spots[i]={first:f.a,last:j-1,match:f.match}
      j=f.a
    }
    return {s,value,spots}
  }
  const tune=line.map(n=>mod(n.midi))
  for(const t of texts)for(const u of t.use)u.index=names.indexOf(u.name)
  const results=(tom===null?[...Array(12).keys()]:[mod(tom)]).map(s=>walk(s))
  results.sort((a,b)=>b.value-a.value)
  const second=results[1]
  let first=results[0]
  // Segunda passada: cada verso repetido procura a melodia que ele teve na
  // ocorrência mais parecida com as outras.
  const models={}
  for(const [key,group] of Object.entries(Object.groupBy(first.spots.map((p,i)=>p && {key:texts[i].key,notes:tune.slice(p.first,p.last+1)}).filter(Boolean),x=>x.key))){
    if(group.length<2)continue
    const fame=group.map(g=>group.reduce((v,o)=>v+likeness(g.notes,o.notes),0))
    models[key]=group[fame.indexOf(Math.max(...fame))].notes
  }
  const margin=second?first.value-second.value:0
  if(Object.keys(models).length)first=walk(first.s,models)
  const found=first.spots.filter(Boolean)
  // Quantas das outras regulagens põem o verso no mesmo lugar.
  const votes=others.map(o=>walk(first.s,models,{...usual,...o}).spots)
  for(const [i,p] of first.spots.entries())if(p){
    const at=line[p.first].at
    p.sure=votes.filter(v=>v[i] && Math.abs(line[v[i].first].at-at)<1.1).length/votes.length
  }
  // Versos com a mesma letra devem ter quase a mesma melodia.
  let same=0,pairs=0
  const groups=Object.values(Object.groupBy(first.spots.map((p,i)=>p && {p,key:texts[i].key}).filter(Boolean),x=>x.key))
  for(const g of groups)for(let i=1;i<g.length;i++){
    const notes=({p})=>tune.slice(p.first,p.last+1)
    pairs++
    same+=likeness(notes(g[0]),notes(g[i]))
  }
  const n=texts.length
  return {tom:first.s>6?first.s-12:first.s,spots:first.spots,
    cobertura:found.length/n,firmes:found.reduce((v,f)=>v+f.sure,0)/n,acordes:found.reduce((v,f)=>v+f.match,0)/(found.length||1),
    folga:margin/n,media:first.value/n,iguais:pairs?same/pairs:null}
}
function likeness(a,b){
  let row=Array.from({length:b.length+1},(_,i)=>i)
  for(let i=1;i<=a.length;i++){
    const next=[i]
    for(let j=1;j<=b.length;j++)next[j]=Math.min(row[j]+1,next[j-1]+1,row[j-1]+(a[i-1]!==b[j-1]))
    row=next
  }
  return 1-row[b.length]/Math.max(a.length,b.length,1)
}

// Reparte o verso em sílabas e distribui pelas notas. Serve para mostrar a
// letra nas teclas e para pôr cada acorde no momento certo.
export function spread(row,count){
  const text=row.replace(/\[[^\]]+\]/g,'')
  const parts=text.trim().split(/\s+/).flatMap((word,w)=>{
    const bits=word.match(/[^aeiouyà-öù-ü]*[aeiouyà-öù-ü]+(?:[^aeiouyà-öù-ü]+$|[^aeiouyà-öù-ü](?=[^aeiouyà-öù-ührl]))?/gi) || [word]
    const rest=word.slice(bits.join('').length)
    if(rest)bits[bits.length-1]+=rest
    return bits.map((b,i)=>(w && !i?' ':'')+b)
  })
  // Sílabas demais: junte as mais curtas vizinhas. De menos: a última se estende.
  while(parts.length>count){
    let at=0
    for(let i=1;i<parts.length-1;i++)if(parts[i].length+parts[i+1].length<parts[at].length+parts[at+1].length)at=i
    parts.splice(at,2,parts[at]+parts[at+1])
  }
  while(parts.length<count)parts.push('')
  return parts
}
