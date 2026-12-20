// Monta a melodia da voz a partir de um áudio seu, quando não há MIDI.
// Coloque os arquivos em originais/audio/, com artista e música no nome.
// Tudo fica só neste computador.
// Uso: node ferramentas/melodia-audio.mjs                           todos os áudios novos
//      node ferramentas/melodia-audio.mjs artista/musica [...]      só estas, de novo
//      node ferramentas/melodia-audio.mjs --conferir artista/musica  compara com o MIDI
import {readFile,readdir,mkdir} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {plain,chordsOf} from '../app/melodia.js'
import {arrange,transpose,tones} from '../app/harmony.js'
import {isChord} from '../app/parser.js'
import {spread,isEnglish} from './encaixe.mjs'
import {existsSync} from 'node:fs'
import {save,reindex,versionsOf} from './melodias.mjs'
import {songs} from '../app/songs.js'
import {repertorio} from '../app/repertorio.js'

const root=join(import.meta.dirname,'..')
const folder=join(root,'originais','audio'),cache=join(root,'originais','ouvido')
// O Python com as bibliotecas de áudio. Veja docs/melodia-do-audio.md.
const python=process.env.CIFRAS_PYTHON || join(homedir(),'.cache','cifras-audio','venv','bin','python')

const mod=n=>((n%12)+12)%12
const near=n=>n>6?n-12:n

// Da curva de altura às notas. Ficar na nota é barato e trocar custa, assim
// um deslize ou um vibrato não vira uma escadinha de notas.
export function notesOf({passo,altura,certeza,volume},{change=9,least=.06}={}){
  const loud=[...volume].sort((a,b)=>a-b)[Math.floor(volume.length*.95)]
  const curve=altura.map((v,i)=>certeza[i]>.35 && volume[i]>loud*.04 && v>0?69+12*Math.log2(v/440):null)
  const voiced=curve.filter(v=>v!==null).sort((a,b)=>a-b)
  if(voiced.length<100)return []
  // A gravação pode estar um pouco acima ou abaixo do lá 440.
  const turn=voiced.reduce((s,v)=>[s[0]+Math.cos(2*Math.PI*v),s[1]+Math.sin(2*Math.PI*v)],[0,0])
  const off=Math.atan2(turn[1],turn[0])/(2*Math.PI)
  const low=Math.round(voiced[Math.floor(voiced.length*.01)])-1,high=Math.round(voiced[Math.floor(voiced.length*.99)])+1
  const size=high-low+2,rest=size-1
  let cost=Array(size).fill(0)
  const back=[]
  for(let i=0;i<curve.length;i++){
    let best=0
    for(let s=1;s<size;s++)if(cost[s]<cost[best])best=s
    const next=Array(size),from=new Uint8Array(size)
    for(let s=0;s<size;s++){
      const move=cost[best]+(s===rest || best===rest?change/2:change)
      from[s]=cost[s]<=move?s:best
      const miss=s===rest?(curve[i]===null?0:1.6)
        :curve[i]===null?.9:Math.min(3,(curve[i]-off-low-s)**2*2.2)*(.4+certeza[i]*.6)
      next[s]=Math.min(cost[s],move)+miss
    }
    back.push(from)
    cost=next
  }
  let state=cost.indexOf(Math.min(...cost))
  const path=Array(curve.length)
  for(let i=curve.length-1;i>=0;i--){path[i]=state;state=back[i][state]}
  const list=[]
  for(let i=0;i<path.length;){
    let j=i
    while(j<path.length && path[j]===path[i])j++
    if(path[i]!==rest)list.push(...attacks(i,j).map(([a,b])=>({midi:path[i]+low,at:a*passo,end:b*passo})))
    i=j
  }
  // A mesma nota cantada duas vezes só aparece como uma queda no volume.
  function attacks(a,b){
    const cuts=[a]
    for(let i=a+8;i<b-8;i++){
      const here=volume[i]
      if(here>Math.min(...volume.slice(i-4,i+5)))continue
      const before=Math.max(...volume.slice(Math.max(cuts.at(-1),i-15),i)),after=Math.max(...volume.slice(i+1,Math.min(b,i+16)))
      if(here<Math.min(before,after)*.45 && i-cuts.at(-1)>=8)cuts.push(i)
    }
    return cuts.map((c,i)=>[c,cuts[i+1] ?? b])
  }
  return list.filter(n=>n.end-n.at>=least)
}

// Entre duas notas a voz passa pelas do meio. As muito curtas que não
// pertencem ao tom da música são esse caminho, não melodia.
function clean(list,scale){
  const out=[]
  for(const n of list){
    const size=n.end-n.at,prev=out.at(-1)
    if(size<.14 && !scale.has(mod(n.midi)))continue
    if(size<.09 && prev && n.at-prev.end<.05 && Math.abs(prev.midi-n.midi)<3)continue
    out.push(n)
  }
  return out.length?out:list
}

// Alinha a letra inteira da cifra com as palavras ouvidas, na ordem. Trechos
// que só existem de um lado custam pouco: solos, improvisos e refrões a mais.
function timesOf(rows,words){
  const heard=[],letters=[]
  for(const [text,from,to] of words){
    const key=plain(text)
    for(let i=0;i<key.length;i++)heard.push({c:key[i],at:from+(to-from)*i/key.length})
  }
  rows.forEach((row,r)=>{for(const c of plain(row))letters.push({c,r})})
  const N=letters.length,M=heard.length,W=M+1
  const cost=new Float32Array((N+1)*W),step=new Uint8Array((N+1)*W)
  for(let j=1;j<=M;j++){cost[j]=j*.35;step[j]=2}
  for(let i=1;i<=N;i++){
    cost[i*W]=i*.5
    step[i*W]=1
    for(let j=1;j<=M;j++){
      const pair=cost[(i-1)*W+j-1]+(letters[i-1].c===heard[j-1].c?-.5:.8)
      const skip=cost[(i-1)*W+j]+.5,extra=cost[i*W+j-1]+.35
      const best=Math.min(pair,skip,extra)
      cost[i*W+j]=best
      step[i*W+j]=best===pair?0:best===skip?1:2
    }
  }
  const found=rows.map(()=>[])
  let i=N,j=M
  const start=rows.map(()=>0)
  letters.forEach((l,k)=>{if(!k || letters[k-1].r!==l.r)start[l.r]=k})
  while(i && j){
    const s=step[i*W+j]
    if(s===0){
      if(letters[i-1].c===heard[j-1].c)found[letters[i-1].r].unshift({place:i-1-start[letters[i-1].r],at:heard[j-1].at})
      i--;j--
    }else if(s===1)i--
    else j--
  }
  return rows.map((row,r)=>{
    const size=plain(row).length,hits=found[r]
    if(hits.length<Math.max(2,size*.5))return null
    const a=hits[0],b=hits.at(-1),pace=Math.min(.16,Math.max(.03,(b.at-a.at)/Math.max(1,b.place-a.place)))
    return {from:a.at-a.place*pace,to:b.at+(size-b.place)*pace,hits,share:hits.length/size}
  })
}

function lyricLines(version){
  return version.sections.flatMap(s=>s.lines).filter(l=>!l.trim().split(/\s+/).every(isChord) && plain(l))
}

export function buildAudio(heard,versions){
  const voice=notesOf(heard)
  if(voice.length<40)return {error:'pouca voz'}
  const lines={},starts={},shift={},report={}
  for(const version of versions){
    const rows=lyricLines(version),spots=timesOf(rows,heard.palavras)
    const ready=[]
    spots.forEach((spot,i)=>{
      if(!spot)return
      const next=spots.slice(i+1).find(s=>s && s.from>spot.from)
      const limit=Math.min(next?next.from-.08:Infinity,spot.to+1.2)
      const notes=voice.filter(n=>(n.at+n.end)/2>=spot.from-.12 && n.at<limit)
      // Depois do fim da letra, uma pausa separa o verso do improviso.
      const tail=notes.findIndex((n,k)=>k && n.at>spot.to && n.at-notes[k-1].end>.25)
      const kept=tail<0?notes:notes.slice(0,tail)
      if(kept.length)ready.push({row:rows[i],spot,kept})
    })
    // O tom da gravação pode ser outro. Compare o que os instrumentos tocam
    // com os acordes da cifra, nos doze tons.
    const real=arrange(version),score=Array(12).fill(0)
    let weight=0
    for(const {row,spot} of ready){
      const size=plain(row).length
      for(const change of chordsOf(row)){
        const spec=tones(transpose(change.chord,(version.capo||0)+(real.tuningOffset||0)))
        if(!spec)continue
        const hit=spot.hits.find(h=>h.place>=change.at)
        const at=hit?hit.at:spot.from+(spot.to-spot.from)*change.at/size
        const a=Math.round((at+.05)/heard.passoHarmonia),b=a+6
        const sum=table=>table.slice(a,b).reduce((s,c)=>c.map((v,k)=>v+s[k]),Array(12).fill(0))
        const band=sum(heard.harmonia),low=sum(heard.baixo)
        const total=band.reduce((x,y)=>x+y,0),depth=low.reduce((x,y)=>x+y,0)
        if(!total || !depth)continue
        weight++
        for(let s=0;s<12;s++){
          let inside=0
          for(let k=0;k<12;k++)if(spec.notes.has(mod(k+s)))inside+=band[k]
          score[s]+=inside/total*.6/(spec.notes.size/3)+low[mod(spec.bass-s)]/depth*.8
        }
      }
    }
    if(!weight)continue
    const order=score.map((v,s)=>({s,v:v/weight})).sort((a,b)=>b.v-a.v)
    shift[version.variant]=near(order[0].s)
    // Um verso repetido usa a melodia de outro igual. Conte só os diferentes.
    report[version.variant]={versos:new Set(rows.map(plain)).size,achados:new Set(ready.map(r=>plain(r.row))).size,tom:near(order[0].s),
      certeza:+order[0].v.toFixed(2),segundo:+order[1].v.toFixed(2)}
    // As notas do tom são as que os acordes da cifra usam.
    const scale=new Set()
    for(const {row} of ready)for(const {chord} of chordsOf(row)){
      const spec=tones(transpose(chord,(version.capo||0)+(real.tuningOffset||0)))
      for(const n of spec?.notes || [])scale.add(mod(n-order[0].s))
    }
    const seen={}
    for(const {row,kept:sung} of ready){
      const kept=scale.size>4?clean(sung,scale):sung
      const key=plain(row),index=seen[key]=(seen[key] ?? -1)+1,text=spread(row,kept.length)
      lines[key]??=[]
      starts[key]??=[]
      lines[key][index]??=kept.map((n,i)=>[+(n.at-kept[0].at).toFixed(3),
        +(Math.min(n.end,kept[i+1]?.at ?? Infinity)-n.at).toFixed(3),n.midi,text[i]])
      starts[key][index]??=+kept[0].at.toFixed(3)
    }
  }
  const main=report.main || Object.values(report)[0]
  if(!main)return {error:'sem acordes para comparar'}
  if(main.achados/main.versos<.6)return {error:'poucos versos '+JSON.stringify(main),melody:{shift,lines,starts},report}
  if(main.certeza-main.segundo<.04)return {error:'tom duvidoso '+JSON.stringify(main),melody:{shift,lines,starts},report}
  return {melody:{shift,lines,starts,audio:true},report}
}

// Compara com a melodia do MIDI, verso a verso, já no tom da cifra.
export function compare(audio,midi,variant='main'){
  const a=audio.shift[variant] ?? 0,m=midi.shift[variant] ?? 0
  const list=[]
  for(const key of Object.keys(midi.lines)){
    const real=midi.lines[key][0].map(n=>mod(n[2]+m))
    const tries=(audio.lines[key] || []).filter(Boolean).map(t=>{
      const tune=t.map(n=>mod(n[2]+a))
      let row=Array(tune.length+1).fill(0)
      for(const x of real){
        const next=[0]
        tune.forEach((y,j)=>next.push(Math.max(row[j+1],next[j],row[j]+(x===y))))
        row=next
      }
      return {certas:row.at(-1)/real.length,sobra:1-row.at(-1)/tune.length,real,tune}
    })
    list.push({key,...tries[0] || {certas:0,sobra:0,real,tune:[]}})
  }
  return list
}

// O nome do arquivo precisa trazer o artista e a música. Entre "Sozinho" e
// "Sozinho na Cidade" vale o nome mais longo.
export function songOf(file,list){
  const name=plain(file.replace(/\.[^.]+$/,''))
  return list.filter(s=>name===plain(s.slug) || name.includes(plain(s.artist)) && name.replace(plain(s.artist),' ').includes(plain(s.name)))
    .sort((a,b)=>plain(b.name).length-plain(a.name).length)[0] || null
}

async function listen(slug,file,rows){
  const json=join(cache,slug.replaceAll('/','--')+'.json')
  if(!existsSync(json)){
    await mkdir(cache,{recursive:true})
    const run=spawnSync(python,[join(import.meta.dirname,'ouvir.py'),join(folder,file),json,isEnglish(rows)?'en':'pt'],{encoding:'utf8'})
    if(run.status)throw Error('não consegui ouvir o arquivo: '+(run.error?.message || run.stderr.trim().split('\n').at(-1)))
  }
  return JSON.parse(await readFile(json,'utf8'))
}

async function main(args){
  const check=args[0]==='--conferir',wanted=check?args.slice(1):args
  const all=[...new Map([...songs,...repertorio].map(s=>[s.slug,s])).values()]
  await mkdir(folder,{recursive:true})
  const files=(await readdir(folder)).filter(f=>/\.(mp3|m4a|aac|wav|flac|ogg|opus|aiff?)$/i.test(f))
  const found=files.map(file=>({file,slug:songOf(file,all)?.slug}))
  for(const {file} of found.filter(f=>!f.slug))console.log('?',file,'não está no catálogo, ou falta o artista no nome')
  for(const slug of wanted)if(!found.some(f=>f.slug===slug))console.log('?',slug,'sem áudio em originais/audio')
  for(const {file,slug} of found.filter(f=>f.slug && (!wanted.length || wanted.includes(f.slug)))){
    try{
      const ready=join(root,'melodias',slug.replaceAll('/','--')+'.json')
      const old=existsSync(ready)?JSON.parse(await readFile(ready,'utf8')):null
      // O MIDI é mais limpo que a voz ouvida. Não troque um pelo outro.
      if(!check && old && (!old.audio || !wanted.length)){console.log('=',slug,'já tem melodia');continue}
      const {list}=await versionsOf(slug)
      const {melody,report,error}=buildAudio(await listen(slug,file,lyricLines(list[0])),list)
      if(check){
        if(!melody || !old)throw Error(error || 'sem MIDI para comparar')
        const rows=compare(melody,old),done=rows.filter(r=>r.tune.length),mean=k=>(done.reduce((s,r)=>s+r[k],0)/done.length).toFixed(2)
        const names='C C# D D# E F F# G G# A A# B'.split(' ')
        for(const r of rows)console.log((r.certas*100).toFixed(0).padStart(4)+'%',r.key.slice(0,34).padEnd(35),r.real.map(n=>names[n]).join(' '),' | ',r.tune.map(n=>names[n]).join(' '))
        console.log(slug,error || 'passaria','versos',done.length+'/'+rows.length,'certas',mean('certas'),'sobra',mean('sobra'))
        continue
      }
      if(error){console.log('—',slug,error);continue}
      await save(slug,melody)
      console.log('OK',slug,JSON.stringify(report))
    }catch(e){console.log('ERRO',slug,e.message)}
  }
  if(!check)console.log(await reindex()+' músicas com melodia')
}
if(process.argv[1]===import.meta.filename)await main(process.argv.slice(2))
