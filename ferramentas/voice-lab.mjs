// node voice-lab.mjs [--baseline] [--seed=731] [--split=dev|test] [--model=app|single|new] [--case=...] [--file=...] [--trace]
// Apenas transcrições sintéticas em memória. Nenhum áudio, letra ou resultado real é persistido.
import {readFileSync,readdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {parse,isChord} from '../app/parser.js'
import {sectionKind} from '../app/layout.js'
import {performance as clock} from 'node:perf_hooks'

const arg=k=>process.argv.find(v=>v.startsWith('--'+k+'='))?.split('=')[1]
const seed=Number(arg('seed') || 731)
if(!Number.isSafeInteger(seed))throw Error('Informe uma semente inteira.')
const trace=process.argv.includes('--trace')
const baseline=process.argv.includes('--baseline')
const app=!baseline && arg('model')==='app'
const hash=text=>[...text].reduce((n,c)=>Math.imul(n^c.charCodeAt(0),16777619)>>>0,2166136261)
function random(n){
  return ()=>((n=(Math.imul(1664525,n)+1013904223)>>>0)/4294967296)
}
const files=readdirSync(new URL('../cifras/',import.meta.url)).filter(f=>f.endsWith('.txt')).sort()
if(!files.length)throw Error('Sem cifras locais')
const corpus=files.map(file=>{
  const song=file.replace(/--simplificada(-\d+)?\.txt$/,'.txt')
  const sections=parse(readFileSync(new URL('../cifras/'+file,import.meta.url),'utf8'))
  const lines=sections.flatMap(({title,lines},section)=>lines.filter(l=>!l.split(/\s+/).every(isChord))
    .map(l=>({text:l.replace(/\[[^\]]+\]/g,'').trim(),section:String(section),kind:sectionKind(title),
      changes:[...l.matchAll(/\[([^\]]+)\]/g)].filter(m=>isChord(m[1])).length}))
    .filter(l=>/\p{L}/u.test(l.text) && !/^Parte \d+ de \d+$/i.test(l.text)))
  if(lines.length<4)throw Error('O laboratório requer pelo menos quatro versos em '+file)
  return {file,song,lines,split:hash(song)%4===0?'test':'dev'}
})

// Carrega os módulos originais sem modificar a árvore de trabalho.
// Injeta só as APIs do navegador. O processamento de parciais, o matcher e
// as decisões de movimento são os do commit original, sem reimplementação.
const original=file=>execFileSync('git',['show','c11a17a3dfd4ff1dcadf1765b87d04a7540110a6:'+file],{encoding:'utf8',cwd:new URL('..',import.meta.url)})
const moduleURL=source=>'data:text/javascript;base64,'+Buffer.from(source).toString('base64')
const noop=()=>{}
let now=0,engine
class Speech {
  start(){engine=this;this.results=[];this.onstart()}
  abort(){}
}
const stub=()=>({append:noop,blur:noop,querySelector:stub})
const nodes=new Map()
const document={createElement:stub,addEventListener:noop,querySelector(selector){
  if(selector==='dialog[open]')return null
  if(!nodes.has(selector))nodes.set(selector,stub())
  return nodes.get(selector)
}}
const browser={document,window:{SpeechRecognition:Speech,addEventListener:noop},
  localStorage:{getItem:key=>String(key==='cifras:anticipate')},performance:{now:()=>now},setTimeout:fn=>fn()}
let old
if(!arg('model') || baseline || app){
  const load=file=>app?readFileSync(new URL('../app/'+file,import.meta.url),'utf8'):original(file)
  const matcher="'"+moduleURL(load('match.js'))+"'"
  let source=load('voice.js').replace("'./match.js'",matcher)
  // A versão anterior não tem o palpite.
  if(source.includes("'./palpite.js'"))source=source.replace("'./palpite.js'","'"+moduleURL(load('palpite.js').replace("'./match.js'",matcher))+"'")
  // Nem as regras de escuta do celular.
  if(source.includes("'./escuta.js'"))source=source.replace("'./escuta.js'","'"+moduleURL(load('escuta.js'))+"'")
  globalThis.voiceLabBrowser=browser
  old=await import(moduleURL('const {document,window,performance,localStorage,setTimeout}=globalThis.voiceLabBrowser;\n'+source))
  delete globalThis.voiceLabBrowser
}

function layout(lines,size,columns){
  const rows=lines.map((l,i)=>({...l,id:String(i),visible:new Map()}))
  const cols=[]
  for(let i=0;i<rows.length;i+=size){
    const elements=rows.slice(i,i+size).map((row,k)=>({
      index:i+k,dataset:row,classList:{add:noop,remove:noop},
      cloneNode:()=>({textContent:row.text,querySelectorAll:()=>[]})
    }))
    cols.push({querySelectorAll:()=>elements})
  }
  const pages=[]
  for(let page=0;page<=Math.max(0,cols.length-columns);page++){
    const visible=cols.slice(page,page+columns)
    visible.forEach((col,j)=>col.querySelectorAll().forEach(el=>el.dataset.visible.set(page,j)))
    pages.push({columns:visible})
  }
  return {pages,rows,columns,size}
}

function legacy(view){
  let page=0,index=-1
  const api=old.createVoice({advance:()=>page++,jump:n=>page=n,onLine:el=>index=el.index,
    setMode:noop,clearCarry:noop,onActive:noop})
  api.follow(view.pages,0)
  nodes.get('#voice').onclick()
  return {
    feed(e){
      now=e.at
      const result=[{transcript:e.text,confidence:e.confidence}]
      result.isFinal=e.final
      const results=engine.results
      if(!results.at(-1)?.isFinal && results.length)results.pop()
      results.push(result)
      engine.onresult({results})
      return {index,page}
    },
    seek(i,p){
      page=p
      api.seek(view.pages[p].columns.flatMap(c=>c.querySelectorAll()).find(el=>el.index===i),p)
      return page
    },
    pause(){engine.onerror({error:'no-speech'})},
    restart(){engine.onend()},
    change(next,e){
      view=next;page=0;index=-1;api.follow(next.pages,0,e.action==='resize'?undefined:String(now))
      return e.action==='resize'?this.seek(e.truth,0):0
    }
  }
}

const cases=['clean','fast','slow','partial','correction','noisy','half','party','late',
  'shout','conversation','early','silence','duplicate','manual','repeat','restart','skip','song','font','orientation']
const regular=new Set(cases.slice(0,9))
const measureTurns=new Set([...regular,'font','orientation','conversation'])
function scenario(item,other,type){
  const rand=random(hash(seed+'|'+item.file+'|'+type))
  const lines=item.lines
  const columns=Math.min(lines.length-1,1+Math.floor(rand()*3))
  const size=Math.min(4+Math.floor(rand()*4),Math.floor((lines.length-1)/columns))
  const view=layout(lines,size,columns)
  const events=[]
  const step=type==='fast'?850:type==='slow'?4300:1700+Math.floor(900*rand())
  let at=0,segment=0
  function emit(i,text,extra={}){
    events.push({truth:i,at,id:String(segment),text,confidence:.88,final:true,...extra})
    if(events.at(-1).final)segment++
  }
  function sing(i,probe=false){
    at+=step
    const words=lines[i].text.split(/\s+/)
    if(type==='half')words.splice(0,Math.floor(words.length/2))
    if(type==='noisy'){
      words.splice(Math.floor(rand()*words.length),1,rand()<.5?'vento':'')
      words.unshift('opa')
    }
    if(type==='party'){
      words.splice(1,0,'ê')
      words.unshift('vamos')
    }
    const text=words.join(' ')
    if(['correction','partial','party'].includes(type)){
      const prefix=words.slice(0,Math.ceil(words.length*.6)).join(' ')
      emit(i,prefix+(type==='correction'?' maré':''),{final:false,at:at-450})
    }
    emit(i,text,{sung:true,probe,at:at+(type==='late'?1400:0),due:at})
  }
  const end=Math.min(lines.length,Math.max(16,size*(columns+2)+1))
  const chorus=lines.findLastIndex(l=>l.kind==='chorus')
  const first=lines.findIndex((l,i)=>l.kind==='chorus' && i>2)
  const near=size*columns-1
  if(regular.has(type)){
    for(let i=0;i<end;i++)sing(i)
  }else{
    const until=type==='conversation'?(columns===1?size-2:columns===2?2*size-3:2*size-1):type==='repeat'?Math.min(lines.length-1,(first<0?2:first)+4):1
    for(let i=0;i<=until;i++)sing(i)
    at+=step
    const target=type==='early' && first>=0?first:chorus>1?chorus:lines.length-2
    const distract=(text,extra={})=>emit(until,text,{reject:true,...extra})
    switch(type){
      case 'conversation':distract('olha aqui '+lines[until+1].text.split(/\s+/).slice(0,2).join(' '));break
      case 'shout':case 'early':distract(lines[target].text);break
      case 'silence':
        events.push({at,action:'pause'})
        at+=15000
        events.push({at,action:'quiet'})
        sing(2,true);sing(3);break
      case 'duplicate':
        for(let k=0;k<8;k++){
          distract(lines[near].text+(k%2?'!':''),{final:false,duplicate:k>0})
          at+=160
        }
        break
      case 'manual':
        distract(lines[near].text,{final:false})
        events.push({at:at+=200,action:'manual',truth:0})
        at+=300
        emit(0,lines[near].text,{reject:true,stale:true})
        sing(1,true);sing(2);break
      case 'restart':
        events.push({action:'restart',at})
        at+=600
        distract(lines[0].text,{stale:true})
        sing(2,true);sing(3);break
      case 'song':
        distract(lines[near].text,{final:false})
        events.push({action:'song',at,view:layout(other.lines,size,columns)})
        at+=500
        emit(0,lines[near].text,{reject:true,stale:true})
        break
      case 'orientation':case 'font':
        events.push({action:'resize',at,view:layout(lines,type==='font'?size+2:size,type==='font'?columns:columns===1?3:1),truth:until})
        for(let i=2;i<end;i++)sing(i)
        break
      case 'skip':case 'repeat':{
        const next=lines.findIndex((l,i)=>i>near && l.section!==lines[near].section)
        const destination=type==='repeat'?Math.max(first,0):next>=0?next:near+1
        for(let i=destination;i<Math.min(lines.length,destination+4);i++)sing(i,i===destination)
        break
      }
    }
  }
  return {view,events,type}
}

// Oráculo independente das previsões. Uma coluna: última linha com
// sobreposição. Duas: penúltima ou última. Três: entrada na coluna direita.
function expected({view,events,type}){
  if(!measureTurns.has(type))return []
  const byLine=new Map(events.filter(e=>e.sung).map(e=>[e.truth,e.due]))
  const {columns,size,pages}=events.find(e=>e.action==='resize')?.view || view
  const turns=[]
  for(let page=1;page<pages.length;page++){
    const boundary=(page+(columns===1?0:1))*size
    const first=boundary-(columns===3?0:columns)
    if(!byLine.has(first))continue
    // A amostra pode terminar antes de a próxima coluna ser necessária.
    // Uma antecipação nessa janela censurada não é acerto nem alarme falso.
    const optional=!byLine.has(boundary)
    turns.push({page,optional,start:byLine.get(first)-500,end:optional?Infinity:byLine.get(boundary)+(columns===3?500:0)})
  }
  return turns
}
function stats(){
  return {cases:0,events:0,ms:0,needed:0,correct:0,censored:0,early:0,late:0,false:0,missed:0,duplicates:0,stale:0,
    manual:0,error:0,positions:0,recovered:0,recovery:0,probes:0,chorus:0,latency:0,callback:0}
}
function run({view,events,type},factory){
  const m=stats()
  m.cases=1
  m.ms=events.at(-1).at
  const turns=expected({view,events,type})
  m.needed=turns.filter(t=>!t.optional).length
  const detector=factory(view)
  let page=0,recover
  for(const e of events){
    m.events++
    now=e.at
    if(e.action){
      if(e.action==='manual'){page=detector.seek(0,0,e.at);m.manual++}
      if(e.action==='restart')detector.restart(e.at)
      if(e.action==='pause')detector.pause(e.at)
      if(e.view){
        view=e.view
        page=detector.change(view,e)
      }
      continue
    }
    const at=clock.now()
    const out=detector.feed(e)
    const cost=clock.now()-at
    if(trace)console.error(type,e.at,e.truth,out.index,page,out.page,e.reject?'interferência':'',out.reason || '')
    if(e.sung){
      m.error+=Math.abs(out.index-e.truth)
      m.positions++
      if(e.probe){recover=e.at;m.probes++}
      if(recover && out.index===e.truth){m.recovery+=e.at-recover;m.recovered++;recover=0}
    }
    if(out.page===page)continue
    page=out.page
    if(e.duplicate)m.duplicates++
    if(e.stale)m.stale++
    if(view.rows[out.index]?.kind==='chorus' && out.index!==e.truth && view.rows[out.index].section!==view.rows[e.truth]?.section)m.chorus++
    // Saltos e repetições são avaliados pela recuperação, não como
    // uma cadeia fictícia de viradas consecutivas.
    if(!measureTurns.has(type) && !e.reject)continue
    const turn=turns.find(t=>!t.seen && t.page===page)
    if(e.reject || !turn){m.false++;continue}
    if(turn.optional){
      if(e.at<turn.start)m.false++
      else m.censored++
      turn.seen=true
      continue
    }
    turn.seen=true
    if(e.at<turn.start)m.early++
    else if(e.at>turn.end)m.late++
    else {m.correct++;m.latency+=e.at-turn.start;m.callback+=cost}
  }
  m.missed=turns.filter(t=>!t.optional && !t.seen).length
  return m
}

function report(factory,label){
  const cpu=process.cpuUsage(),start=clock.now()
  const buckets={},songs=new Set()
  let arrangements=0
  for(const item of corpus){
    if(arg('file') && !item.file.includes(arg('file')) || arg('split') && item.split!==arg('split'))continue
    arrangements++
    songs.add(item.song)
    const other=corpus.find(t=>t.split===item.split && t.song!==item.song) || item
    for(const type of cases){
      if(arg('case') && arg('case')!==type)continue
      const sample=scenario(item,other,type)
      if(trace)console.error(label,item.file,type,sample.view.columns,'colunas',sample.view.size,'versos/coluna')
      const result=run(sample,factory)
      for(const key of ['all',item.split,type,'cols'+sample.view.columns]){
        const total=buckets[key]??=stats()
        for(const field in total)total[field]+=result[field]
      }
    }
  }
  if(!buckets.all)throw Error('Nenhum cenário corresponde aos filtros')
  const elapsed=process.cpuUsage(cpu)
  const ratio=(a,b)=>b?Number((a/b).toFixed(3)):null
  for(const m of Object.values(buckets)){
    const moves=m.correct+m.early+m.late+m.false
    if(m.correct+m.early+m.late+m.missed!==m.needed)throw Error('Contagem de viradas inconsistente')
    m.precisionPct=ratio(m.correct*100,moves)
    m.recallPct=ratio(m.correct*100,m.needed)
    m.earlyPct=ratio(100*m.early,moves)
    m.latePct=ratio(100*m.late,moves)
    m.falsePerHour=ratio(m.false*3600000,m.ms)
    m.scriptedManualPerHour=ratio(m.manual*3600000,m.ms)
    m.meanLineError=ratio(m.error,m.positions)
    m.recoveryMs=ratio(m.recovery,m.recovered)
    m.recoveryPct=ratio(m.recovered*100,m.probes)
    m.meanFromWindowMs=ratio(m.latency,m.correct)
    m.meanToCallbackMs=ratio(m.callback,m.correct)
  }
  console.log(JSON.stringify({label,seed,arrangements,songs:songs.size,cpuMs:(elapsed.user+elapsed.system)/1000,wallMs:clock.now()-start,
    peakRSSKiB:process.resourceUsage().maxRSS,buckets}))
}
if(!arg('model') || baseline)report(legacy,'c11a17a')
if(app)report(legacy,'app')
if(!baseline && !app){
  if(arg('model') && !['new','single'].includes(arg('model')))throw Error('Escolha --model=app, --model=new ou --model=single')
  const {createFollower}=await import('../app/follower.js')
  function modern(singleFrame){
    return view=>{
      const make=v=>createFollower(v.rows,{columns:v.columns,page:0,auto:true,singleFrame})
      let follower=make(view),pending,discard
      return {
        feed({text,id,confidence,final,at}){
          // O adaptador de voz descarta revisões do segmento pendente
          // após controle manual ou substituição do reconhecedor.
          if(id===discard)return follower.snapshot()
          pending=final?null:id
          return follower.feed({text,id,confidence,final,at})
        },
        seek(i,p,at){
          discard=pending
          return follower.seek(i,p,at).page
        },
        pause:at=>follower.pause(at),
        restart:at=>follower.pause(at),
        change(next,e){
          if(e.action==='song'){
            discard=pending
            follower=make(next)
            return 0
          }
          const out=follower.reflow(next.rows,{columns:next.columns,page:0})
          if(out.replacement)follower=out.replacement
          return out.page
        }
      }
    }
  }
  if(!arg('model') || arg('model')==='single')report(modern(true),'single')
  if(!arg('model') || arg('model')==='new')report(modern(false),'new')
}
