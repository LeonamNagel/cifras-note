// Monta a melodia da voz a partir de um MIDI, verso a verso.
// Os arquivos baixados e o resultado ficam só neste computador.
// Uso: node ferramentas/melodias.mjs artista/musica [...]      procura, baixa e monta
//      node ferramentas/melodias.mjs artista/musica arquivo.mid  usa um arquivo seu
// Para procurar em uma coleção já baixada, veja colecao-midi.mjs.
import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {join} from 'node:path'
import {readMidi,voiceOf,voicesOf} from './midi.mjs'
import {fit,spread,toneOf} from './encaixe.mjs'
import {plain,fileFor,chordsOf} from '../app/melodia.js'
import {arrange,transpose,tones,chordList} from '../app/harmony.js'
import {playable,isChord} from '../app/parser.js'
import {songs} from '../app/songs.js'
import {repertorio} from '../app/repertorio.js'
import {alternatives} from '../app/alternatives.js'

const root=join(import.meta.dirname,'..')
const originals=join(root,'originais','melodias'),output=join(root,'melodias')
const site='https://www.midis101.com'
const wait=ms=>new Promise(r=>setTimeout(r,ms))
const mod=n=>((n%12)+12)%12

// Onde o verso aparece na letra do karaokê, com tolerância a erros de digitação.
export function places(line,text){
  const n=line.length
  let cost=Array.from({length:n+1},(_,i)=>i),from=Array(n+1).fill(0)
  const ends=[]
  for(let j=1;j<=text.length;j++){
    const c=[0],f=[j]
    for(let i=1;i<=n;i++){
      const swap=cost[i-1]+(line[i-1]!==text[j-1]),skip=cost[i]+1,gap=c[i-1]+1
      c[i]=Math.min(swap,skip,gap)
      f[i]=c[i]===swap?from[i-1]:c[i]===skip?from[i]:f[i-1]
    }
    cost=c;from=f
    if(c[n]<=n*(n<8?0:.28))ends.push({start:f[n],end:j,cost:c[n]})
  }
  // De cada lugar, fique só com o melhor encaixe.
  const best=[]
  for(const e of ends){
    const last=best.at(-1)
    if(last && e.start<last.end){if(e.cost<last.cost)best[best.length-1]=e}
    else best.push(e)
  }
  return best
}

// Quantos semitons uma versão soa acima de outra da mesma música, já com capo e
// afinação. Valem os acordes de verdade, porque o tom escrito no site às vezes
// engana. Devolve null quando os acordes não bastam para decidir.
export function distance(a,b){
  const move=v=>(v.capo||0)+(arrange(v).tuningOffset||0),from=move(a),to=move(b)
  const marks=v=>{
    const table=new Map()
    for(const line of v.sections.flatMap(s=>s.lines)){
      const key=plain(line),list=chordsOf(line)
      if(key.length>5 && list.length && !table.has(key))table.set(key,list)
    }
    return table
  }
  // O mesmo verso, com a troca de acorde na mesma sílaba.
  const known=marks(a),votes=Array(12).fill(0)
  let total=0
  for(const [key,list] of marks(b))for(const c of list){
    const pair=known.get(key)?.find(x=>Math.abs(x.at-c.at)<=1)
    const one=pair && tones(pair.chord),two=tones(c.chord)
    if(!one || !two)continue
    votes[mod(two.root+to-one.root-from)]++
    total++
  }
  // As notas de todos os acordes de cada versão.
  const profile=(v,by)=>{
    const heard=Array(12).fill(0)
    for(const chord of chordList(v))for(const n of tones(chord)?.notes || [])heard[mod(n+by)]++
    const size=Math.hypot(...heard) || 1
    return heard.map(n=>n/size)
  }
  const one=profile(a,from),two=profile(b,to)
  const order=one.map((_,d)=>({d,v:one.reduce((sum,x,i)=>sum+x*two[mod(i+d)],0)})).sort((x,y)=>y.v-x.v)
  const signed=n=>n>6?n-12:n,best=order[0],most=votes.indexOf(Math.max(...votes))
  if(total>=10 && votes[most]/total>=.75)return signed(most)
  if(total && votes[most]/total>=.6)return most===best.d?signed(most):null
  return best.v>=.95 && best.v-order[1].v>=.1?signed(best.d):null
}
// A melodia é uma só. O tom de cada versão sai do tom da principal.
export function alignShift(shift,versions){
  const main=versions.find(v=>v.variant==='main'),base=shift.main
  if(!main || !Number.isInteger(base))return shift
  const next={...shift}
  for(const version of versions){
    const by=version===main?null:distance(main,version)
    if(by===null || !(version.variant in shift))continue
    next[version.variant]=mod(base+by)>6?mod(base+by)-12:mod(base+by)
  }
  return next
}

function lyricLines(version){
  return version.sections.flatMap(s=>s.lines).filter(l=>!l.trim().split(/\s+/).every(isChord) && plain(l))
}
export function build(midi,versions){
  const voice=voiceOf(midi)
  if(!voice)return {error:midi.syllables.length?'sem canal de voz claro':'sem letra sincronizada'}
  const sung=midi.syllables.filter(s=>plain(s.text))
  let text=''
  const owner=[]
  sung.forEach((s,i)=>{for(const c of plain(s.text)){text+=c;owner.push(i)}})
  const lines={},starts={},shift={},report={}
  for(const version of versions){
    const rows=lyricLines(version),matched=[]
    let cursor=0
    for(const row of rows){
      const found=places(plain(row),text)
      const spot=found.find(f=>f.start>=cursor-2) || found[0]
      if(!spot)continue
      cursor=spot.end
      const first=owner[spot.start],last=owner[spot.end-1],next=sung[last+1]
      const limit=Math.min(next?next.at:Infinity,sung[last].at+4)
      const notes=voice.line.filter(n=>n.at>=sung[first].at-.04 && n.at<limit-.04)
      // Depois da última sílaba, uma pausa separa a voz de um enfeite do arranjo.
      const tail=notes.findIndex((n,i)=>i && n.at>sung[last].at+.04 && n.at-notes[i-1].end>.25)
      const kept=tail<0?notes:notes.slice(0,tail)
      if(!kept.length)continue
      matched.push({row,spot,kept,first,last})
    }
    // O tom do karaokê pode ser outro. Compare o baixo com o baixo de cada
    // acorde e a melodia com as notas do acorde, nos doze tons.
    const real=arrange(version)
    const score=Array(12).fill(0),around=Array(12).fill(0)
    let weight=0,spans=0
    let chord=null
    for(const {row,spot,kept} of matched){
      const changes=chordsOf(row)
      for(const change of changes){
        const at=sung[owner[Math.min(spot.start+change.at,spot.end-1)]].at
        const low=voice.others.filter(n=>n.at<=at+.1 && n.end>at+.1).sort((a,b)=>a.midi-b.midi)[0]
        const name=transpose(change.chord,(version.capo||0)+(real.tuningOffset||0))
        const spec=tones(name)
        change.tones=spec?.notes
        change.time=at
        if(!low || !spec)continue
        weight+=2
        for(let s=0;s<12;s++)if(mod(low.midi+s)===spec.bass)score[s]+=2
      }
      // O acompanhamento inteiro desempata quando o baixo não basta.
      changes.forEach((change,i)=>{
        const till=Math.min(changes[i+1]?.time ?? sung[owner[spot.end-1]].at+.5,change.time+4)
        if(!change.tones?.size || till-change.time<.2)return
        const heard=Array(12).fill(0)
        for(const n of voice.others){
          const size=Math.min(n.end,till)-Math.max(n.at,change.time)
          if(size>0)heard[mod(n.midi)]+=size
        }
        const all=heard.reduce((a,b)=>a+b,0)
        if(!all)return
        spans++
        for(let s=0;s<12;s++)for(const t of change.tones)around[s]+=heard[mod(t-s)]/all
      })
      for(const n of kept){
        const now=changes.findLast(c=>c.time<=n.at+.1) || (changes.length?null:chord)
        if(!now?.tones?.size)continue
        const size=Math.min(1,n.end-n.at)
        weight+=size
        for(let s=0;s<12;s++)if(now.tones.has(mod(n.midi+s)))score[s]+=size
      }
      chord=changes.at(-1) || chord
    }
    const order=score.map((v,s)=>({s,v:v/(weight||1)})).sort((a,b)=>b.v-a.v)
    const group=around.map((v,s)=>({s,v:v/(spans||1)})).sort((a,b)=>b.v-a.v)
    const signed=n=>n>6?n-12:n
    // Em 561 arquivos com tom firme, os dois modos concordaram em 558.
    const weak=order[0].v<.45 || order[0].v-order[1].v<.15
    const clear=spans>=15 && group[0].v>=.5 && group[0].v-group[1].v>=.12
    const tom=signed((weak && clear?group:order)[0].s)
    shift[version.variant]=tom
    report[version.variant]={versos:rows.length,achados:matched.length,tom,
      certeza:+order[0].v.toFixed(2),segundo:+order[1].v.toFixed(2),grupo:clear && signed(group[0].s)===tom}
    const seen={}
    for(const {row,kept,first,last} of matched){
      const key=plain(row)
      const take=kept.map(n=>{
        const syllable=sung.slice(first,last+1).find(s=>Math.abs(s.at-n.at)<.04)
        return [+(n.at-kept[0].at).toFixed(3),+(n.end-n.at).toFixed(3),n.midi,
          syllable?syllable.text.replace(/[\\/\r\n|]/g,'').replaceAll('_',' '):'']
      })
      const index=seen[key]=(seen[key] ?? -1)+1
      lines[key]??=[]
      lines[key][index]??=take
      starts[key]??=[]
      starts[key][index]??=+kept[0].at.toFixed(3)
    }
  }
  return {melody:{shift:alignShift(shift,versions),lines,starts},report}
}
// Sem letra no arquivo, a posição de cada verso vem do número de sílabas, das
// pausas e dos acordes. Só entra o que o encaixe confirma.
export function buildPlain(midi,versions){
  const lines={},starts={},shift={},report={}
  const main=versions[0],voices=voicesOf(midi).filter(v=>v.labelled>=0).slice(0,6)
  if(!main || !voices.length)return {error:'sem canal de melodia'}
  const move=v=>(v.capo||0)+(arrange(v).tuningOffset||0)
  const rows=lyricLines(main)
  if(rows.length<=3)return {error:'cifra curta demais'}
  const search=tom=>voices.map(voice=>{
    const found=fit(voice,rows,move(main),tom)
    if(!found)return null
    const used=found.spots.reduce((n,p)=>n+(p?p.last-p.first+1:0),0)/voice.line.length
    return {voice,found,used,value:found.media+voice.labelled*.4+Math.min(0,used-.7)*2}
  }).filter(Boolean).sort((a,b)=>b.value-a.value)[0]
  const round=({found,used})=>({folga:+found.folga.toFixed(2),media:+found.media.toFixed(2),uso:+used.toFixed(2),firmes:+found.firmes.toFixed(2)})
  // Primeiro o tom pela sequência de acordes. Com ele certo, basta os versos
  // caírem firmes. Nos testes, uns 87% dos versos aceitos tinham a melodia certa.
  const tone=toneOf(voices[0],rows,move(main))
  let best=null,facts=null
  if(tone?.value>=.55 && tone.margin>=.04){
    const one=search(tone.tom)
    if(one){
      const {found,voice,used}=one,good=found.media>=1.9 && found.firmes>=.9 && used>=.7
      if(good || voice.labelled>0 && found.media>=1.4 && found.firmes>=.8 && used>=.5){
        best=one
        facts={...round(one),sequencia:+tone.margin.toFixed(2),forte:good && found.media>=2 && tone.value>=.6 && tone.margin>=.06}
      }
    }
  }
  if(!best){
    best=search(null)
    if(!best)return {error:'sem acordes para comparar'}
    facts=round(best)
    const {voice,found}=best
    // Contra músicas trocadas, quase nenhuma passa de .45 de folga entre tons.
    const named=voice.labelled>0
    const steady=(named?found.folga>=.33:best.used>=.8 && found.folga>=.38) && found.media>=1.9 && found.firmes>=.9
    if(found.folga<(named?.45:.55) && !steady || found.media<(named?1.4:1.6) || found.firmes<.7 || best.used<(named?.4:.55))
      return {error:'encaixe duvidoso '+JSON.stringify(facts)}
  }
  const {voice,found}=best
  for(const version of versions){
    const rows=lyricLines(version),tom=mod(found.tom+(version===main?0:distance(main,version) ?? 0))
    const result=version===main?found:fit(voice,rows,move(version),tom)
    if(!result)continue
    shift[version.variant]=found.tom
    const seen={},takes={}
    rows.forEach((row,i)=>{
      const key=plain(row),spot=result.spots[i],index=seen[key]=(seen[key] ?? -1)+1
      takes[key]??=[]
      takes[key][index]=spot?.sure>=.75?{row,spot}:null
    })
    let kept=0
    for(const [key,list] of Object.entries(takes)){
      const sure=list.filter(Boolean)
      kept+=sure.length
      if(!sure.length || lines[key])continue
      // Uma repetição sem lugar certo usa a melodia de outra já confirmada.
      const full=list.map((t,i)=>t || list.slice(0,i).findLast(Boolean) || sure[0])
      lines[key]=full.map(({row,spot})=>{
        const notes=voice.line.slice(spot.first,spot.last+1),text=spread(row,notes.length)
        return notes.map((n,i)=>[+(n.at-notes[0].at).toFixed(3),+(n.end-n.at).toFixed(3),n.midi,text[i]])
      })
      starts[key]=full.map(({spot})=>+voice.line[spot.first].at.toFixed(3))
    }
    report[version.variant]={versos:rows.length,achados:kept,tom:found.tom,...facts}
  }
  const value=report.main || Object.values(report)[0]
  if(value.achados/value.versos<.6)return {error:'poucos versos firmes '+JSON.stringify(value)}
  return {melody:{shift:alignShift(shift,versions),lines,starts,approx:true},report}
}

// Quando os versos não encaixam, guarde a voz inteira, cortada em frases nas
// pausas, no tom da cifra. O pianinho toca uma frase após a outra. Serve para
// consultar a melodia e o tom, mesmo sem saber qual verso é qual.
export function buildWhole(midi,versions){
  const main=versions[0],voices=voicesOf(midi).filter(v=>v.labelled>=0).slice(0,6)
  if(!main || !voices.length)return {error:'sem canal de melodia'}
  const move=v=>(v.capo||0)+(arrange(v).tuningOffset||0)
  const rows=lyricLines(main),voice=voices[0]
  // O tom vem da sequência de acordes do arquivo contra a da cifra. Sem ela
  // clara, vale o tom em que a voz melhor cai nos versos.
  let tom=null,how={}
  const tone=toneOf(voice,rows,move(main))
  if(tone?.value>=.5 && tone.margin>=.03){
    tom=tone.tom;how={sequencia:+tone.margin.toFixed(2)}
  }
  else{
    const found=fit(voice,rows,move(main),null)
    if(!found || found.folga<.15)return {error:'tom incerto '+JSON.stringify({sequencia:tone?+tone.margin.toFixed(2):null,folga:found?+found.folga.toFixed(2):null})}
    tom=found.tom;how={folga:+found.folga.toFixed(2)}
  }
  const phrases=[]
  let current=null
  for(const n of voice.line){
    const gap=current?n.at-current.end:Infinity
    if(!current || gap>=.45 || current.notes.length>=24 && gap>=.12){
      current={at:n.at,end:n.end,notes:[]}
      phrases.push(current)
    }
    current.notes.push([+(n.at-current.at).toFixed(3),+(n.end-n.at).toFixed(3),n.midi,''])
    current.end=Math.max(current.end,n.end)
  }
  const list=phrases.filter(p=>p.notes.length>=2).map(p=>({at:+p.at.toFixed(3),notes:p.notes}))
  if(list.length<4)return {error:'melodia curta demais'}
  const shift=alignShift(Object.fromEntries(versions.map(v=>[v.variant,tom])),versions)
  return {melody:{shift,phrases:list,approx:true,whole:true},report:{main:{frases:list.length,tom,voz:voice.name || voice.voice,...how}}}
}

// De vários arquivos da mesma música, fica o que tem letra; depois, o que
// encaixa melhor. Cada arquivo é {name,data}, com alheio quando o nome não
// traz o artista e a conferência precisa ser mais dura.
export function choose(files,list){
  let best=null
  const reasons=[]
  for(const file of files){
    let midi,result
    try{midi=readMidi(file.data)}catch(e){reasons.push(e.message);continue}
    result=build(midi,list)
    if(!result.error){
      const main=result.report.main || Object.values(result.report)[0]
      const value=main.achados/main.versos
      // Poucos versos ou tom duvidoso: é outra música ou outro arranjo.
      // Com quase toda a letra no lugar a música é essa, e o tom pede menos prova.
      const firm=main.certeza>=(value<.65?.45:.35) && main.certeza-main.segundo>=.1
      if(value<.5 || !firm && !(main.grupo && value>=.6))result={error:'encaixe fraco '+JSON.stringify(main)}
      else result.value=10+value+main.certeza/10
    }
    if(result.error){
      const why=result.error
      result=buildPlain(midi,list)
      if(result.error){reasons.push(why+', '+result.error);continue}
      const main=result.report.main || Object.values(result.report)[0]
      if(file.alheio && !main.forte && main.folga<(main.firmes>=.95?.6:.7)){reasons.push('pode ser outra música '+JSON.stringify(main));continue}
      result.value=(main.sequencia?.6+main.sequencia:main.folga)+main.media/3+main.achados/main.versos
    }
    if(!best || result.value>best.value)best={...result,file}
  }
  return {best,reasons:[...new Set(reasons)]}
}
export async function save(slug,melody){
  await mkdir(output,{recursive:true})
  await writeFile(join(root,fileFor(slug)),JSON.stringify(melody))
}
export async function reindex(){
  const ready=(await readdir(output)).filter(f=>f.endsWith('.json') && f!=='indice.json')
  await writeFile(join(output,'indice.json'),JSON.stringify(ready.map(f=>f.slice(0,-5)).sort()))
  return ready.length
}

export async function versionsOf(slug){
  const item=[...songs,...repertorio].find(s=>s.slug===slug)
  if(!item)throw Error('música fora do catálogo: '+slug)
  const metas=[[slug,{...item,variant:'main'}],...Object.entries(alternatives).filter(([p])=>p.startsWith(slug+'/'))
    .map(([p,meta])=>[p,{shape:null,capo:0,key:item.key,...meta,variant:p.split('/').pop()}])]
  const list=[]
  for(const [path,meta] of metas){
    const file=join(root,'cifras',path.replaceAll('/','--')+'.txt')
    if(existsSync(file))list.push({capo:0,...meta,sections:playable(await readFile(file,'utf8'))})
  }
  return {item,list}
}

async function search(item){
  const clean=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
  const get=async url=>{
    await wait(800)
    const r=await fetch(url,{signal:AbortSignal.timeout(30000)})
    if(!r.ok)throw Error('o site respondeu '+r.status)
    return r
  }
  const name=clean(item.name)
  const html=await (await get(site+'/search/'+encodeURIComponent(name))).text()
  const small=new Set('a o e de da do os as em no na que um uma'.split(' '))
  const words=name.split(' ').filter(w=>!small.has(w))
  const artist=clean(item.artist).split(' ').filter(w=>!small.has(w))
  const ids=[...new Set([...html.matchAll(/\/free-midi\/(\d+-[^"]+)"/g)].map(m=>m[1]))]
    .filter(id=>words.every(w=>id.includes(w)))
    .sort((a,b)=>artist.some(w=>b.includes(w))-artist.some(w=>a.includes(w))).slice(0,6)
  const files=[]
  await mkdir(originals,{recursive:true})
  for(const id of ids){
    const known=artist.some(w=>id.includes(w))
    const file=join(originals,item.slug.replaceAll('/','--')+'@'+(known?'':'x-')+id.replace(/[^\w-]/g,'').slice(0,60)+'.mid')
    if(!existsSync(file))await writeFile(file,Buffer.from(await (await get(site+'/download/'+id)).arrayBuffer()))
    files.push(file)
  }
  return files
}

async function main(args){
  const own=/\.(mid|midi|kar)$/i.test(args[1] || '')?args[1]:null
  await mkdir(output,{recursive:true})
  for(const slug of own?[args[0]]:args){
    try{
      const {item,list}=await versionsOf(slug)
      const files=[]
      for(const name of own?[own]:await search(item))files.push({name,data:await readFile(name),alheio:name.includes('@x-')})
      const {best,reasons}=choose(files,list)
      if(!best){console.log('—',slug,reasons.join(' | ') || 'nenhum arquivo');continue}
      await save(slug,best.melody)
      console.log('OK',slug,best.melody.approx?'sem letra':'com letra',JSON.stringify(best.report))
    }catch(e){console.log('ERRO',slug,e.message)}
  }
  console.log(await reindex()+' músicas com melodia')
}
if(process.argv[1]===import.meta.filename)await main(process.argv.slice(2))
