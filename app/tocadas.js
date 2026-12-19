// Regras do histórico, sem tela, para poder testar. Os tempos estão em ms.
export const LIMITS={played:90,ignored:10,idle:4*60000,resume:10*60000,kept:3000}

const text=value=>value==null || typeof value==='string'
const amount=value=>Number.isFinite(value) && value>=0
export const validPlays=list=>Array.isArray(list) && list.every(p=>p && typeof p==='object' &&
  typeof p.id==='string' && typeof p.song==='string' && typeof p.name==='string' &&
  text(p.artist) && text(p.tone) && text(p.version) &&
  ['at','until','seconds','verses','turns','reach'].every(key=>amount(p[key])))

// Uma música inteira na tela não tem virada, então chegar ao fim também vale.
export const wasPlayed=p=>p.seconds>=LIMITS.played && (p.verses>0 || p.turns>0 || p.reach===100)
export const wasDropped=p=>p.seconds<LIMITS.played

export function createCounter({load,save,makeId=()=>crypto.randomUUID()}){
  let play=null,verses,before=0,lastTick=0,lastTouch=0,screen=null,quiet=false
  function touch(now){lastTouch=now}
  function flush(){
    if(!play || play.seconds<LIMITS.ignored)return
    // O app reabre sozinho a última música. Sem uso, isso não é uma escolha.
    if(quiet && !play.turns && !play.verses)return
    const list=load().filter(p=>p.id!==play.id)
    save([...list,{...play,seconds:Math.round(play.seconds)}].slice(-LIMITS.kept))
  }
  function open(song,now,startup=false){
    if(play?.song===song.song){Object.assign(play,song);return}
    flush()
    const last=load().at(-1)
    // Recarregar a página continua a mesma vez.
    const same=startup && last?.song===song.song && now-last.until<LIMITS.resume && now>=last.until
    play=same?{...last,...song}:{id:makeId(),...song,at:now,until:now,seconds:0,verses:0,turns:0,reach:0}
    quiet=startup && !same
    verses=new Set()
    before=play.verses
    screen=null
    lastTick=lastTouch=now
  }
  function view(page,total,now){
    if(!play)return
    // Mudar o tamanho da letra refaz as páginas e não é uma virada.
    if(screen && screen.total===total && screen.page!==page){play.turns++;touch(now)}
    screen={page,total}
    play.reach=Math.max(play.reach,Math.round((page+1)/total*100))
  }
  function verse(anchor,now){
    if(!play)return
    verses.add(anchor)
    play.verses=before+verses.size
    touch(now)
  }
  function tick(now,active){
    const gap=now-lastTick
    lastTick=now
    // Um intervalo longo é o aparelho suspenso.
    if(!play || !active || gap<=0 || gap>20000 || now-lastTouch>LIMITS.idle)return
    play.seconds+=gap/1000
    play.until=now
  }
  function drop(now){
    if(!play)return
    const {song,name,artist,tone,version,reach}=play
    play=null
    open({song,name,artist,tone,version},now)
    play.reach=reach
  }
  return {open,view,verse,touch,tick,flush,drop}
}

const byUse=(a,b)=>b.times-a.times || b.seconds-a.seconds || a.name.localeCompare(b.name,'pt-BR')
function group(list,key,describe){
  const groups=new Map()
  for(const play of list){
    const id=key(play)
    if(!id)continue
    const item=groups.get(id) || {times:0,seconds:0}
    Object.assign(item,describe(play))
    item.times++
    item.seconds+=play.seconds
    groups.set(id,item)
  }
  return [...groups.values()].sort(byUse)
}
// "catalog" traz as músicas que estão no app: {song,name,artist}.
export function summarize(plays,catalog){
  const ordered=[...plays].sort((a,b)=>a.at-b.at)
  const played=ordered.filter(wasPlayed)
  const asSong=({song,name,artist})=>({song,name,artist})
  const same=name=>(name || '').trim().toLocaleLowerCase('pt-BR')
  const songs=group(played,p=>p.song,asSong)
  const artists=group(played,p=>same(p.artist),p=>({name:p.artist}))
    .map(a=>({...a,available:catalog.filter(s=>same(s.artist)===same(a.name)).length}))
  const known=new Set(played.map(p=>p.song))
  return {
    times:played.length,seconds:played.reduce((sum,p)=>sum+p.seconds,0),songs,artists,
    wanted:artists.filter(a=>a.times>=2 && a.available<=3),
    // Vale quando largaram pelo menos duas vezes e mais do que tocaram.
    dropped:group(ordered.filter(wasDropped),p=>p.song,asSong)
      .filter(s=>s.times>=2 && s.times>(songs.find(x=>x.song===s.song)?.times || 0)),
    unplayed:catalog.filter(s=>!known.has(s.song)).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'))
  }
}
