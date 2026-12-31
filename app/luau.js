import {chordList,positions} from './harmony.js'

export const id = s=>s.id || s.slug
export const artist = s=>s.artist || 'Minhas cifras'
export const clean = text=>text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
  .replace(/[^a-z0-9]+/g,' ').trim()

// Um erro por palavra, incluindo transposição de duas letras vizinhas.
function similar(a,b){
  if(a.length<4 || Math.abs(a.length-b.length)>1)return false
  let i=0
  while(i<a.length && a[i]===b[i])i++
  if(a.length===b.length && a[i]===b[i+1] && a[i+1]===b[i] && a.slice(i+2)===b.slice(i+2))return true
  return a.slice(i+Number(a.length>=b.length))===b.slice(i+Number(b.length>=a.length))
}
const initials=s=>s.split(' ').filter(w=>!['o','os','a','as','de','do','da'].includes(w)).map(w=>w[0]).join('')
const index=new WeakMap()
export function rank(s,q,tags={}){
  if(!q)return 1
  const source=s.completa || s
  if(!index.has(source)){
    const name=clean(s.name),author=clean(artist(s))
    const alias=author==='charlie brown jr'?'cbjr cb jr':''
    const lyrics=clean(source.sections.flatMap(part=>part.lines).join(' ').replace(/\[[^\]]+\]/g,''))
    const meta=[name,author,alias,clean(s.version || '')].join(' ')
    index.set(source,{name,meta,lyrics,initials:[initials(author),initials(name)],
      words:[...new Set((meta+' '+lyrics).split(' '))]})
  }
  const data=index.get(source)
  const meta=data.meta+' '+clean([tags.alias,tags.mood,tags.style].join(' '))
  if(data.name===q)return 10
  if(data.name.startsWith(q))return 9
  const parts=q.split(' ')
  if(parts.every(w=>meta.includes(w) || w.length>1 && data.initials.includes(w)))return 8
  if(meta.replaceAll(' ','').includes(q.replaceAll(' ','')))return 7
  if(q.length>=3 && data.lyrics.includes(q))return 6
  if(parts.every(w=>meta.includes(w) || meta.split(' ').some(part=>similar(w,part))))return 5
  if(q.length>=3 && parts.every(w=>meta.includes(w) || data.lyrics.includes(w)))return 4
  return parts.every(w=>meta.includes(w) || data.lyrics.includes(w) || data.words.some(part=>similar(w,part))) && q.length>=4 ? 2 : 0
}

// O verso que explica por que a música apareceu na busca: o que tem a frase
// inteira ou, sem ela, o maior número das palavras buscadas.
export function lyricLine(s,q){
  const source=s.completa || s
  const words=q.split(' ').filter(w=>w.length>1)
  let best='',most=0
  for(const line of (source.sections || []).flatMap(part=>part.lines)){
    const text=String(line).replace(/\[[^\]]+\]/g,'').replace(/\s+/g,' ').trim()
    const plain=clean(text)
    if(!plain)continue
    if(plain.includes(q))return text
    const hits=words.filter(w=>plain.split(' ').includes(w)).length
    if(hits>most){most=hits;best=text}
  }
  return most>=Math.min(2,words.length)?best:''
}

// Estimativa pela forma exibida. Uma posição desconhecida nunca conta como fácil.
export function profile(song){
  const chords=chordList(song)
  const distinct=[...new Set(chords)]
  const count=distinct.length
  let shapes,drawing
  function positionsForSong(){
    return shapes ??= distinct.map(c=>positions(c,song)[0])
  }
  const pairs=new Set(chords.slice(1).map((c,i)=>chords[i]+' '+c))
  return {id:id(song),artist:artist(song),key:song.key,capo:song.capo || 0,
    tuning:song.specialTuning || song.tuningOffset || 0,count,chords,pairs,
    get shape(){return drawing ??= shape(chords)},
    get barre(){
      if(song.specialTuning)return ''
      const shapes=positionsForSong()
      if(shapes.some(s=>s?.barre))return 'yes'
      return count && shapes.every(Boolean)?'no':''
    },
    get difficulty(){
      if(song.specialTuning)return ''
      const shapes=positionsForSong()
      if(!count || !shapes.every(Boolean))return ''
      const bars=shapes.filter(s=>s.barre).length
      if(count<=5 && !bars && shapes.every(s=>s.score<7))return 'easy'
      return count>9 || bars>3 || shapes.some(s=>s.score>9)?'hard':'mid'
    }
  }
}

export function overlap(a,b){
  if(!a || !b || a.capo!==b.capo || a.tuning!==b.tuning)return []
  for(let n=Math.min(8,a.chords.length,b.chords.length);n>=3;n--){
    const end=a.chords.slice(-n)
    if(new Set(end).size>1 && end.every((c,i)=>c===b.chords[i]))return end
  }
  return []
}

// Só a fundamental e se é menor: G7, Gsus4 e G/B contam como G.
const notes={C:0,D:2,E:4,F:5,G:7,A:9,B:11}
export function plain(chord){
  const parts=chord.match(/^([A-G])([#♯b♭]?)(.*)$/)
  if(!parts)return null
  const root=(notes[parts[1]]+(/[#♯]/.test(parts[2])?1:/[b♭]/.test(parts[2])?11:0))%12
  return {root,minor:/^(?:m(?!aj)|-|dim|°|º|ø)/.test(parts[3])}
}
const same=(a,b)=>a && b && a.root===b.root && a.minor===b.minor
const steps=part=>part.map(c=>(c.root-part[0].root+12)%12+(c.minor?'m':'')).join(' ')
const count=(map,key,weight,part,root)=>{
  const item=map.get(key) || {names:part.map(c=>c.name),size:part.length,root,weight:0}
  item.weight+=weight
  map.set(key,item)
}
// O desenho da harmonia, sem depender do tom. Em turns ficam as sequências que
// se repetem, a partir de qualquer acorde: G D Em C, C G D Em e A E F#m D são a
// mesma. Em moves ficam as passagens de três acordes. O peso é a parte da
// música que cada uma ocupa.
export function shape(chords){
  const all=[],turns=new Map(),moves=new Map()
  for(const name of chords){
    const chord=plain(name)
    if(chord && !same(all.at(-1),chord))all.push({...chord,name})
  }
  for(let i=0;i<all.length;){
    // A volta mais curta que recomeça igual. A de dois acordes precisa insistir.
    const size=[2,3,4,5,6].find(n=>same(all[i],all[i+n]) && (n>2 || same(all[i+1],all[i+3])))
    if(!size){i++;continue}
    const part=all.slice(i,i+size)
    const [key,root]=part.map((c,at)=>[steps([...part.slice(at),...part.slice(0,at)]),c.root]).sort(([a],[b])=>a<b?-1:a>b?1:0)[0]
    count(turns,key,size/all.length,part,root)
    i+=size
  }
  for(let i=0;i+3<=all.length;i++){
    const part=all.slice(i,i+3)
    count(moves,steps(part),1/(all.length-2),part,part[0].root)
  }
  return {turns,moves}
}
function common(mine,other){
  let score=0,best=0,part=null
  for(const [key,a] of mine){
    const b=other.get(key)
    if(!b)continue
    // Quase toda música tem um vaivém de dois acordes, então ele vale menos.
    const value=Math.min(a.weight,b.weight)*(a.size===2?.4:1)
    score+=value
    if(value>best){best=value;part={names:b.names,level:a.root===b.root}}
  }
  return {score,...part}
}
// As músicas que mais se parecem com a atual, em três grupos: a mesma sequência
// sem mudar tom, capo nem afinação, a mesma sequência em outro tom, e só
// passagens em comum. Em cada grupo, da mais para a menos parecida.
const order=['ready','moved','passage']
export function alike(a,tracks,limit=60){
  return tracks.filter(b=>b.id!==a.id).map(b=>{
    const turn=common(a.shape.turns,b.shape.turns),move=common(a.shape.moves,b.shape.moves)
    const loop=turn.score>=.15
    const {names,level}=loop?turn:move
    const ready=!!level && a.capo===b.capo && a.tuning===b.tuning
    return {track:b,names,score:(loop?1+turn.score:0)+move.score/2,group:!loop?'passage':ready?'ready':'moved'}
  }).filter(r=>r.names).sort((x,y)=>y.score-x.score).slice(0,limit)
    .sort((x,y)=>order.indexOf(x.group)-order.indexOf(y.group))
}

export function affinity(a,b){
  if(!a || a.capo!==b.capo || a.tuning!==b.tuning)return 0
  let shared=0
  for(const pair of a.pairs)if(b.pairs.has(pair))shared++
  return shared/Math.max(1,a.pairs.size+b.pairs.size-shared)
}

export const fits=(t,mode,start)=>!!t.count && !!(
  mode==='easy'?t.difficulty==='easy':
  mode==='favorites'?t.favorite:
  mode==='known'?t.known:
  mode==='medley'?overlap(start,t).length:
  mode==='mix' || mode==='random' || t.mood===mode || t.style===mode || t.styles?.includes(mode) || t.moods?.includes(mode))

// Sorteia uma lista inteira sem repetir artista em seguida, enquanto der. Quem
// tem mais músicas sai mais vezes, para não sobrar tudo junto no final.
export function interleave(tracks,start,random=Math.random){
  const groups=new Map()
  for(const t of tracks)groups.set(t.artist,[...(groups.get(t.artist) || []),t])
  const result=[]
  let last=start?.artist
  for(let left=tracks.length;left;left--){
    const open=[...groups].filter(([,list])=>list.length)
    const pool=open.filter(([name])=>name!==last)
    const choices=pool.length?pool:open
    const biggest=choices.reduce((a,b)=>b[1].length>a[1].length?b:a)
    let choice=biggest
    if(biggest[1].length*2<=left){
      let at=random()*choices.reduce((sum,[,list])=>sum+list.length,0)
      choice=choices.find(([,list])=>(at-=list.length)<0) || biggest
    }
    const [name,list]=choice
    result.push(list.splice(Math.floor(random()*list.length),1)[0])
    last=name
  }
  return result
}

// Ranqueie cada transição de novo. Estilo e clima vêm de estilos.js e do que a
// pessoa marcou. Não infira a energia pelo artista.
export function sequence(start,tracks,mode,limit=5){
  const candidates=tracks.filter(t=>t.id!==start?.id && fits(t,mode,start))
  const result=[]
  let last=start
  while(candidates.length && result.length<limit){
    let best=-Infinity, choice
    for(const t of candidates){
      const together=mode==='medley'
      const base=together?start:last
      const sameKey=base?.key && base.key===t.key
      const familiar=Number(!!t.favorite)+Number(t.status==='learned')
      const score=together?affinity(base,t)+overlap(base,t).length:
        (mode==='random'?Math.random()*10:0) + familiar + (sameKey?1:0)
        + (t.difficulty==='easy'?1:0) + affinity(base,t)*2 + (t.capo===base?.capo?1:0)
        - (last?.artist===t.artist?20:0) - result.filter(r=>r.artist===t.artist).length*2
        - (t.recent?2:0) - (t.energy && last?.energy?Math.abs(Number(t.energy)-Number(last.energy)) || 0:0)
      if(score>best){best=score;choice=t}
    }
    result.push(choice)
    candidates.splice(candidates.indexOf(choice),1)
    last=choice
  }
  return result
}
