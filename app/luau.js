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

// Estimativa pela forma exibida. Uma posição desconhecida nunca conta como fácil.
export function profile(song){
  const chords=chordList(song)
  const distinct=[...new Set(chords)]
  const count=distinct.length
  let shapes
  function positionsForSong(){
    return shapes ??= distinct.map(c=>positions(c)[0])
  }
  const pairs=new Set(chords.slice(1).map((c,i)=>chords[i]+' '+c))
  return {id:id(song),artist:artist(song),key:song.key,capo:song.capo || 0,
    tuning:song.specialTuning || song.tuningOffset || 0,count,chords,pairs,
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
  mode==='similar'?affinity(start,t)>0:
  mode==='medley'?overlap(start,t).length:
  mode==='mix' || mode==='random' || t.mood===mode || t.style===mode || t.styles?.includes(mode))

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

// Ranqueie cada transição de novo. O estilo vem de estilos.js e do que a pessoa
// marcou. Não infira época ou energia do artista.
export function sequence(start,tracks,mode,limit=5){
  const candidates=tracks.filter(t=>t.id!==start?.id && fits(t,mode,start))
  const result=[]
  let last=start
  while(candidates.length && result.length<limit){
    let best=-Infinity, choice
    for(const t of candidates){
      const together=mode==='similar' || mode==='medley'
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
