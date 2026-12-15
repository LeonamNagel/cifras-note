// Auditoria sem escrita. O relatório não contém a letra, só medidas e índices.
import {arrange,chordList,suggestions,tones} from './harmony.js'
import {profile} from './luau.js'
import {createSearch,words} from './match.js'

const symbol=/^([A-G][#b♯♭]?)((?:maj|min|dim|sus|add|aug|omit|[mMº°øΔ\d()+#b♯♭-]|\/(?=\d))*)(?:\/([A-G][#b♯♭]?))?$/
const compact=s=>s.normalize('NFC').replace(/[\s_\u200b\ufeff]/g,'')
const same=(a,b)=>a.length===b.length && a.every((v,i)=>v===b[i])
const mod=n=>(n%12+12)%12
const naturals={C:0,D:2,E:4,F:5,G:7,A:9,B:11}
const pitch=n=>mod(naturals[n[0]]+(/[#♯]/.test(n)?1:/[b♭]/.test(n)?-1:0))
function moved(a,b,shift){
  const x=a?.match(symbol),y=b?.match(symbol)
  return !!(x && y && mod(pitch(y[1])-pitch(x[1]))===mod(shift) && x[2]===y[2] &&
    (x[3]?y[3] && mod(pitch(y[3])-pitch(x[3]))===mod(shift):!y[3]))
}

function ledger(){
  const chords=[],lyrics=[],anchors=[],times=[],headers=[]
  function lyric(line){
    let text='',from=0
    for(const m of line.matchAll(/\[([^\]]+)\]/g)){
      if(!symbol.test(m[1]))continue
      text+=line.slice(from,m.index)
      chords.push(m[1])
      const offset=compact(text).length
      const pickup=!offset && /^\s/.test(line.slice(m.index+m[0].length))
      anchors.push(lyrics.length+':'+(pickup?'antes':offset)+':'+m[1])
      from=m.index+m[0].length
    }
    text+=line.slice(from)
    if(compact(text))lyrics.push(text)
  }
  return {chords,lyrics,anchors,times,headers,lyric}
}

// Oráculo de texto independente de parse(), withoutTabs() e de isChord().
// Só compare posições quando há uma linha de letra imediatamente abaixo.
function sourceLedger(raw){
  const out=ledger()
  let pending=[],title=null
  for(let line of raw.normalize('NFC').replace(/[\u200b\ufeff]/g,'').replaceAll('\t','    ').split(/\r\n?|\n/)){
    const above=pending
    pending=[]
    if(!line.trim())continue
    if(/^\s*(?:[a-g][#b]?\s*)?(?:\|\s*[-\d.x~(]|---)/i.test(line)){
      title=null
      continue
    }
    // As legendas das cordas não são frases. Conte repetições de bases,
    // mas descarte legendas que descrevem apenas a digitação do riff.
    if(/^\s*(?:\[dedilhados?\b.*\]|tab:.*|\(pausa\)|(?:[pima]\s+){3,}[pima]|parte \d+(?: de \d+)? \(com variação\)|segundo solo\.|\(solo - toca .*\)|\(dedilhando\)|".*(?:\(1\/2\)|tem-se o riff:).*|\*?\s*riff\d+\)?|\*riff.*|repete tudo|\*\(bate .*|a base do solo é.*|a base da música .*é tocada em .+,.*riff|abaixo:)\s*$/i.test(line))continue
    if(/^\s*[Rr]iff\s+\d+\s+[A-G]/.test(line))line=line.replace(/riff\s+\d+/i,m=>' '.repeat(m.length))
    if(/^\s*(?:(?:bend)?\([\d+/]+\)|pm)(?:\s|$)/i.test(line))line=line.replace(/(?:bend)?\([\d+/]+\)|\bpm\b/gi,' ')
    line=line.replace(/^\[Violão\]\s*(\d+)\](\d+x)?$/i,'[Violão $1 $2]')
      .replace(/\s+(?:<=\s*guitarra base|harm\.|conforme a tablatura abaixo:|\(\d+ª parte do solo da intro\))\s*$/i,'')
      .replace(/^(refrão:)\s*guitarra \d+ - riff da intro$/i,'$1')
      .replace(/^\s*(intro|refrão)\]\s*$/i,'[$1]')
      .replace(/^\s*\((intro|refrão|solo|variação|parte \d+[a-z]?|vocalização|repete (?:primeira parte|tudo))(\s*\d+x)?\)/i,'[$1$2]')
      .replace(/^Com (\S+) e (\S+) \(com palm mute\)\.?$/i,'[Base] $1 $2')
      .replace(/^(refrão\s+\d+x)\s+vezes\s*$/i,'[$1]')
      .replace(/^final\s+(?=\()/i,'[Final] ')
      .replace(/(?:P\.M|H\.N)[.\s]*$/i,'').replace(/^.*riff.*(?:notas|acordes)\s+(.+)\)$/i,'[Base] $1')
      .replace(/^obs:.*\(([^()]+)\)$/i,'($1)')
    if(/^\s*(?:\d+\s*$|pré chorus \(|solo de baixo|repete (?:a |o )?(?:(?:primeira|segunda|terceira) parte|intro)|\[?(?:tab\b|parte \d+ de |guitarra\b|guitarra\d|violão \d\]?(\s*$)|riif|P\.M\.|H\.N\.)|riff\b|note:|obs:|afinação:|na hora de trocar varie|vai ficar mais com mais harmonia|\((?:guitarra|assovio|metais|passagem|capo|enquanto uma guitarra|riff|revisão|tabs?|tablatura|final do verso|com muita distorção)\b|[↓↑\s]+$)/i.test(line))continue
    line=line.replace(/\[riff\b[^\]]*\]|\[riff\s+\d+[º°]?|\(riff\)\d+\)|\briff\s+\d+(?:\(abafado\))?/gi,m=>' '.repeat(m.length))
    if(!line.trim())continue
    for(const m of line.matchAll(/\b(\d+)[x×](?!\p{L})/giu))out.times.push(+m[1])
    const header=line.match(/^\s*\[([^\]]+)\]\s*:?\s*/)
    if(header && !symbol.test(header[1])){
      if(title && !/^Parte \d+$/i.test(header[1]))out.headers.push(title)
      title=/^\d+[x×]$/i.test(header[1])?null:header[1].replace(/\s*\(?\d+[x×]\)?$/i,'').trim()
      line=line.slice(header[0].length)
      if(!line.trim())continue
    }
    if(title)out.headers.push(title)
    title=null
    const label=/^\s*(?:(?:intro(?:dução)?(?: solo)?|(?:primeira|segunda|terceira) parte|(?:pré[- ])?refrão(?: final)?|(?:pré )?chorus|interlúdio|últimos \d+ acordes|final|solo|verso|(?:repete )?base solo(?: intro)?|(?:repete )?variação \d+ do refrão|repete o refrão)(?:\s*\d+x?)?\s*(?::|$)|\((?:base do solo|solo|final)\))\s*/i
    const standalone=label.test(line) || /^\s*\((?!pausa\))/.test(line) || (header && !symbol.test(header[1]))
    line=line.replace(label,'').replace(/^\s*\(solo sobre\s+(.+?)\s*\)$/i,'$1')
    if(!line.trim())continue
    const body=line.replace(/\(?\d+[x×]\)?:?|mais solo\s*\d*\.?|termina com|\((?:solo|final|passagem|pausa)\)/gi,m=>' '.repeat(m.length))
      .replace(/^\s*\(((?:[^()]|\([^()]*\))*)\)(?=\s|$)/,(_,inner)=>' '+inner+' ')
    const parts=[...body.matchAll(/[^\s,]+/g)].filter(m=>!/^([-–—|:()*]+|riff)$/i.test(m[0]))
    for(const part of parts){
      part[0]=part[0].replace(/^\[([^\]]+)\]$/,'$1').replace(/[*.]$/,'').replace(/^\(/,'')
      if(part[0].split(')').length>part[0].split('(').length)part[0]=part[0].replace(/\)$/,'')
    }
    if(parts.length && parts.every(m=>symbol.test(m[0]))){
      out.chords.push(...parts.map(m=>m[0]))
      if(!standalone && !/\d+[x×]\)?\s*$/i.test(line))pending=parts
    }else{
      if(!header && !standalone)for(const m of above)
        out.anchors.push(out.lyrics.length+':'+(m.index<line.search(/\S/)?'antes':compact(line.slice(0,m.index)).length)+':'+m[0])
      out.lyric(line.replace(/\s*\(\d+[x×]\)\.?$/i,''))
    }
  }
  if(title)out.headers.push(title)
  return out
}
function parsedLedger(song){
  const out=ledger()
  for(const s of song.sections){
    out.headers.push(...(s.title || '').split(' · '))
    if(s.times!=null)out.times.push(s.times)
    if(s.chords)out.chords.push(...s.chords.split(/\s+/))
    for(const line of s.lines){
      const tokens=line.trim().split(/\s+/)
      if(tokens.every(t=>symbol.test(t)))out.chords.push(...tokens)
      else out.lyric(line)
    }
  }
  return out
}

export function inspectSong(song,raw=song.raw){
  const checks={source:'OK',structure:'OK',lyrics:'OK',chords:'OK',anchors:'OK',repeats:'OK',
    key:'OK',transpose:'OK',voice:'OK',capo:'OK',difficulty:'OK',vocal:'PENDENTE'}
  const issues=[]
  function flag(code,detail,severity='review'){
    if(checks[code]!=='ERRO')checks[code]=severity==='error'?'ERRO':severity==='warning'?'RESSALVA':'REVISÃO'
    issues.push({code,detail,severity})
  }
  if(!raw?.trim() || /[\0�]|<(!doctype|html|body)\b/i.test(raw))flag('source','Fonte ausente, corrompida ou HTML','error')
  if(!Array.isArray(song.sections) || !song.sections.length){
    flag('structure','Sem seções','error')
    for(const k of Object.keys(checks))if(k!=='source' && k!=='structure')checks[k]='PENDENTE'
    return {issues,checks,metrics:{sections:0},recommendation:null}
  }
  if(song.raw!=null && song.raw!==raw)flag('source','Texto importado difere do arquivo','error')
  const src=sourceLedger(raw || ''),data=parsedLedger(song)
  function compare(code,a,b){
    if(!same(a,b)){
      const first=a.findIndex((x,i)=>b[i]!==x)
      flag(code,'Fonte '+a.length+', importação '+b.length+', primeira diferença '+(1+(first<0?a.length:first)))
    }
  }
  const verse=line=>line.trim().replaceAll('_','').replace(/\s+/g,' ')
  compare('lyrics',src.lyrics.map(verse),data.lyrics.map(verse))
  compare('chords',src.chords,data.chords)
  compare('anchors',src.anchors,data.anchors)
  compare('repeats',src.times,data.times)
  let pos=0
  for(const name of src.headers){
    const j=data.headers.indexOf(name,pos)
    if(j<0){flag('structure','Título ausente ou fora de ordem após seção '+pos);break}
    pos=j+1
  }
  if(data.times.some(x=>!Number.isInteger(x)||x<1||x>100))flag('repeats','Contagem fora da faixa 1–100','error')
  const loop=song.loop?.trim().split(/\s+/).filter(Boolean)||[]
  if(loop.some(c=>!symbol.test(c)))flag('chords','Acorde não reconhecido na base')
  if(!data.chords.length && !loop.length)flag('chords','Nenhum acorde reconhecido','error')
  if(data.chords.some(c=>!tones(c) || c.split('(').length!==c.split(')').length))flag('chords','Extensão desconhecida ou parênteses incompletos')
  const voices=data.lyrics.filter(l=>/\p{L}/u.test(l))
  let probes=0
  if(!voices.length)flag('voice','Sem versos indexáveis')
  else {
    const search=createSearch(voices)
    let failed=0
    for(const [i,line] of voices.entries()){
      if(new Set(words(line)).size<2)continue
      probes++
      if(!search(line,i).some(h=>h.index===i && h.exact>=2))failed++
    }
    if(!probes || failed)flag('voice',failed+' de '+probes+' versos sem correspondência local exata')
    if(voices.some(l=>/\[|\]|\|--|\briff\b|^(?:afinação|capotraste|obs):/i.test(l)))flag('voice','Marcação técnica na letra')
  }
  const base=arrange(song)
  const capo=song.capo??0
  const annotation=raw?.match(/\bcapo(?:traste)?\s*:?\s*(\d+)/i)
  if(!Number.isInteger(capo)||capo<0||capo>9 || annotation && +annotation[1]!==capo)
    flag('capo','Capotraste fora da faixa ou divergente da indicação textual')
  if(!song.key || !/^[A-G][#b♭♯]?m?$/.test(song.key))flag('key','Tom não informado ou não reconhecido')
  if(song.specialTuning || song.key && !moved(base.shape,song.key,capo+(song.tuning||0)) || /afinação:/i.test(raw))
    flag('capo','Conferir tom, forma e afinação da fonte')
  if(base.shape && ![...data.chords,...loop].some(c=>tones(c)?.root===pitch(base.shape)))
    flag('key','Tônica da forma ausente entre as fundamentais. Conferir relativo ou modulação')
  const difficulty=profile(base).difficulty
  if(!difficulty)flag('difficulty','Sem estimativa confiável','warning')
  const recommendation=checks.capo==='OK' && checks.key==='OK'?suggestions(base)[0] || null:null
  const sequence=chordList(song)
  const positions=ledger=>ledger.anchors.map(a=>a.slice(0,a.lastIndexOf(':')))
  const expected=positions(data)
  const configs=[{capo:0,shift:0},...Array.from({length:22},(_,i)=>({shift:i<11?i-11:i-10,capo}))]
  if(recommendation)configs.push({shift:0,capo:recommendation.capo})
  for(const opts of configs){
    const target=arrange(song,opts)
    const after=chordList(target)
    const result=parsedLedger(target)
    if(!same(result.lyrics,data.lyrics) || !same(positions(result),expected) ||
      !same(result.headers,data.headers) || !same(result.times,data.times)){
      flag('transpose','Transposição alterou versos, âncoras ou estrutura','error')
      break
    }
    const distance=opts.shift+capo-opts.capo
    if(target.capo!==opts.capo || target.tuningOffset!==base.tuningOffset ||
      song.key && !moved(song.key,target.key,opts.shift) ||
      sequence.length!==after.length || sequence.some((c,i)=>!moved(c,after[i],distance))){
      flag('transpose','Divergência de tom, baixo, extensão ou ordem com deslocamento '+opts.shift+' e capo '+opts.capo,'error')
      break
    }
  }
  return {issues,checks,metrics:{sections:song.sections.length,lyrics:data.lyrics.length,chords:data.chords.length,
    anchors:data.anchors.length,voiceLines:voices.length,probes,difficulty},recommendation}
}

// Duas edições podem omitir repetições ou trocar de tom de propósito.
// Compare o vocabulário harmônico relativo e pares de palavras sem inferir
// qual das duas é a gravação correta ou misturar suas progressões.
export function compareVersions(primary,alternative){
  const issues=[]
  function fingerprint(song){
    const base=arrange(song)
    const lyrics=parsedLedger(song).lyrics.flatMap(words)
    const pairs=new Set(lyrics.slice(1).map((w,i)=>lyrics[i]+' '+w))
    const roots=new Set()
    for(const c of chordList(base)){
      const t=tones(c)
      if(t && base.shape)roots.add(mod(t.root-pitch(base.shape)))
    }
    return {pairs,roots}
  }
  const a=fingerprint(primary),b=fingerprint(alternative)
  function fraction(left,right){
    return [...left].filter(x=>right.has(x)).length/left.size
  }
  if(a.pairs.size>=12 && fraction(a.pairs,b.pairs)<.5)
    issues.push({code:'version-lyrics',detail:'Menos da metade dos pares de palavras da principal na alternativa',severity:'review'})
  if(a.roots.size>=3 && b.roots.size>=3 && fraction(b.roots,a.roots)<.6)
    issues.push({code:'version-key',detail:'Poucas fundamentais comuns após compensar tom, forma e capo',severity:'review'})
  return issues
}
