// Monta a melodia da voz a partir de um karaokê em MIDI, verso a verso.
// Os arquivos baixados e o resultado ficam só neste computador.
// Uso: node ferramentas/melodias.mjs artista/musica [...]      procura, baixa e monta
//      node ferramentas/melodias.mjs artista/musica arquivo.mid  usa um arquivo seu
import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {join} from 'node:path'
import {readMidi,voiceOf} from './midi.mjs'
import {plain,fileFor} from '../app/melodia.js'
import {arrange,transpose,tones} from '../app/harmony.js'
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

function lyricLines(version){
  return version.sections.flatMap(s=>s.lines).filter(l=>!l.trim().split(/\s+/).every(isChord) && plain(l))
}
// Os acordes de um verso, pela posição na letra sem acentos nem espaços.
function chordsOf(line){
  const list=[]
  let at=0
  for(const part of line.split(/(\[[^\]]+\])/)){
    if(/^\[/.test(part) && isChord(part.slice(1,-1)))list.push({at,chord:part.slice(1,-1)})
    else at+=plain(part).length
  }
  return list
}

export function build(midi,versions){
  const voice=voiceOf(midi)
  if(!voice)return {error:midi.syllables.length?'sem canal de voz claro':'sem letra sincronizada'}
  const sung=midi.syllables.filter(s=>plain(s.text))
  let text=''
  const owner=[]
  sung.forEach((s,i)=>{for(const c of plain(s.text)){text+=c;owner.push(i)}})
  const lines={},shift={},report={}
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
    const score=Array(12).fill(0)
    let weight=0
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
    shift[version.variant]=order[0].s>6?order[0].s-12:order[0].s
    report[version.variant]={versos:rows.length,achados:matched.length,
      tom:shift[version.variant],certeza:+order[0].v.toFixed(2),segundo:+order[1].v.toFixed(2)}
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
    }
  }
  return {melody:{shift,lines},report}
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
    const file=join(originals,item.slug.replaceAll('/','--')+'@'+id.replace(/[^\w-]/g,'').slice(0,60)+'.mid')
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
      let best=null
      const reasons=[]
      for(const file of own?[own]:await search(item)){
        let result
        try{result=build(readMidi(await readFile(file)),list)}catch(e){result={error:e.message}}
        if(result.error){reasons.push(result.error);continue}
        const main=result.report.main || Object.values(result.report)[0]
        const value=main.achados/main.versos
        // Poucos versos ou tom duvidoso: é outra música ou outro arranjo.
        if(value<.5 || main.certeza<.45 || main.certeza-main.segundo<.1){
          reasons.push('encaixe fraco '+JSON.stringify(main))
          continue
        }
        if(!best || value>best.value)best={...result,value}
      }
      if(!best){console.log('—',slug,reasons.length?[...new Set(reasons)].join(', '):'nenhum arquivo');continue}
      await writeFile(join(root,fileFor(slug)),JSON.stringify(best.melody))
      console.log('OK',slug,JSON.stringify(best.report))
    }catch(e){console.log('ERRO',slug,e.message)}
  }
  const ready=(await readdir(output)).filter(f=>f.endsWith('.json') && f!=='indice.json')
  await writeFile(join(output,'indice.json'),JSON.stringify(ready.map(f=>f.slice(0,-5)).sort()))
  console.log(ready.length+' músicas com melodia')
}
if(process.argv[1]===import.meta.filename)await main(process.argv.slice(2))
