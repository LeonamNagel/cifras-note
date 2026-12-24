import {createMatcher,createRecovery,createForeign,createCrowd,createTwins} from './nucleo/match.js'
import {createGuess} from './nucleo/palpite.js'

// Mesmas decisões do app em app/voice.js, para uma música em rolagem contínua.
// O reconhecedor em inglês escreve por extenso o que a cifra abrevia.
const spoken=[[/\bgonna\b/gi,'going to'],[/\bwanna\b/gi,'want to'],[/\bgotta\b/gi,'got to'],
  [/(^|\s)['’]?(?:cause|cuz)\b/gi,'$1because'],[/(\w{2,}in)['’](?=\s|$|,)/gi,'$1g']]
export const expand=text=>spoken.reduce((result,[from,to])=>result.replace(from,to),text)

// view: primeiro verso visível, usado enquanto não há posição.
export function createTracker(source,{lang='pt-BR',kinds=[],view=()=>0,move=()=>{},
  now=()=>performance.now(),later,cancel}={}){
  const normal=lang==='en-US'?expand:text=>text
  const lines=source.map(normal)
  const align=createMatcher(lines),recover=createRecovery(lines),crowd=createCrowd(lines),sooner=createTwins(lines)
  // Só o reconhecedor em português troca o inglês por sons parecidos.
  const foreign=lang==='pt-BR'?createForeign(lines):()=>null
  const guess=createGuess(lines,{now,...(later && {later,cancel})})
  let cursor=-1,proposal=null,shadow=null,advanced=null,consumed=null
  let lastMove=0,interval=0,lastWord=0,lastFinal='',finalAt=0
  let recent='',firstResult=0,pending=[],ignored=[],discard=-1,seekAt=-Infinity,held=new Map()

  function startPhrase(){
    lastFinal=recent=''
    proposal=null
    lastWord=lastMove=interval=0
    ignored=pending.slice()
  }
  function place(index,manual){
    guess.at(index,manual)
    cursor=index
    move(index,manual)
  }
  // O verso escolhido com o mouse descarta a fala que ainda estava a caminho.
  function seek(index){
    if(pending.length){
      discard=firstResult+pending.length-1
      seekAt=now()
      held=new Map(pending.map((tokens,i)=>[firstResult+i,tokens.length]))
    }
    consumed=shadow=advanced=null
    startPhrase()
    place(index,true)
  }
  // Cada início do reconhecedor numera os resultados de novo.
  function begin(){
    firstResult=0
    discard=-1
    pending=[]
    ignored=[]
  }
  function reset(){
    begin()
    startPhrase()
    guess.reset()
    consumed=shadow=advanced=null
    cursor=-1
  }

  // Depois de um salto, confira também o trecho de onde saiu.
  function returned(fresh,confidence,time){
    if(time-shadow.since>40000 || shadow.index>=cursor){shadow=null;return false}
    const near=align(shadow.index,fresh,{first:0,last:Math.min(shadow.index+4+Math.floor((time-shadow.since)/4000),cursor-1),kinds,confidence})
    const here=align(cursor,fresh,{first:0,last:Math.min(cursor+3,lines.length-1),kinds,confidence})
    if(here?.certain && !near){
      if(here.index>cursor && --shadow.votes<-1)shadow=null
      return false
    }
    if(!near?.certain || near.index===shadow.index)return false
    shadow.index=near.index
    if(here)return false
    shadow.votes=Math.max(shadow.votes,0)+1
    if(shadow.votes<2)return false
    shadow=proposal=null
    lastMove=time
    place(near.index,false)
    return true
  }

  function track(text,fresh,final,confidence,time,origin){
    const end=lines.length-1
    const first=Math.max(0,cursor>=0?cursor:view())
    const last=Math.min(end,first+9)
    const limit=cursor>=0?end:last
    const elapsed=time-lastMove
    const rapid=interval>0 && elapsed<interval*.3
    let candidate=align(cursor,text,{first,last:limit,kinds,confidence,rapid})
    // No canto contínuo a parcial pode durar o refrão inteiro. Recupere
    // versos próximos mesmo com ruído no fim, sem autorizar saltos longos.
    if(!final && !candidate && cursor>=0 && (!confidence || confidence>=.45)){
      const lastNear=Math.min(limit,cursor+3)
      const local=recover(cursor,text,fresh,lastNear) ||
        fresh.trim().split(/\s+/).length>2 && recover(cursor,text,fresh,Math.min(limit,cursor+5))
      if(local?.certain)candidate=local
      else{
        const prefix=fresh.trim().split(/\s+/).slice(0,-1)
        const prior=prefix.length>=2 && align(cursor,prefix.join(' '),{first,last:lastNear,kinds,confidence,rapid})
        if(prior?.certain && prior.index>cursor)candidate=prior
      }
    }
    if(final && (!candidate || candidate.index>cursor+5 || !candidate.certain && candidate.index>cursor)){
      const local=recover(cursor,text,fresh,limit)
      if(local && (!candidate || local.index<=candidate.index))candidate=local
    }
    // A mesma fala não pode avançar dois versos iguais em inglês.
    const tokens=fresh.trim().split(/\s+/)
    const used=consumed?.origin===origin?consumed.count:0
    // O que já levou a este verso não leva também ao próximo, quase igual.
    const counted=Math.max(used,advanced?.origin===origin?advanced.count:0)
    const pronounced=foreign(cursor,tokens.slice(counted).join(' '),limit)
    if(pronounced && (!candidate || candidate.index<=cursor || pronounced.index<=candidate.index || !candidate.certain))candidate=pronounced
    else if(used>=tokens.length && candidate?.index>cursor)return
    if(!candidate || candidate.index===cursor && !candidate.certain){
      const from=advanced?.origin===origin?advanced.count:0
      candidate=crowd(cursor,tokens.slice(from).join(' '),limit) || candidate
    }
    if(shadow && returned(fresh,confidence,time))return
    if(!candidate)return
    // Se o trecho próximo explica a fala, não salte para um refrão distante.
    if(cursor>=0 && candidate.index>cursor+3){
      const local=align(cursor,fresh,{first,last:Math.min(limit,cursor+3),kinds,confidence,rapid})
      if(local?.certain)candidate=local
      else if(align(Math.max(0,cursor-4),fresh,{first:0,last:cursor,kinds,confidence})){proposal=null;return}
    }
    const {certain}=candidate,index=sooner(cursor,candidate.index,fresh)
    const visible=index>=first && index<=last
    // Um salto longo ou incerto pede a confirmação de mais palavras.
    const continuation=proposal && index>proposal.index && index<=proposal.index+4 && time-proposal.time<10000
    const confirmed=proposal?.index===index && text!==proposal.text && time-proposal.time>150
    if(proposal?.index!==index)proposal={index,text,time,continuation}
    if(cursor>=0 && index-cursor>5 && !proposal.continuation)return
    if((!certain || !visible || rapid) && !final && !confirmed)return
    if(!visible && !certain || index===cursor)return
    if(index===cursor+1 && lastMove && elapsed>450 && elapsed<9000)
      interval=interval ? interval*.7+elapsed*.3 : elapsed
    lastMove=time
    advanced={origin,count:tokens.length}
    if(cursor>=0 && index-cursor>2 && !shadow)shadow={index:cursor,votes:0,since:time}
    if(candidate===pronounced)consumed={origin,count:tokens.length}
    place(index,false)
  }

  // list: todos os resultados da sessão, como {text,final,confidence}.
  function hear(list){
    const time=now()
    if(lastWord && time-lastWord>10000)startPhrase()
    const results=list.slice(firstResult)
    if(!results.length)return
    const origin=firstResult
    pending=[]
    const parts=[recent]
    for(const [i,result] of results.entries()){
      const tokens=normal(result.text).trim().split(/\s+/)
      const position=firstResult+pending.length
      const stale=position<=discard
      if(stale && time-seekAt<1500){
        held.set(position,tokens.length)
        if(result.final)firstResult++
        else pending.push(tokens)
        continue
      }
      const old=stale ? [] : ignored[i] || []
      let skip=stale ? held.get(position) || 0 : 0
      while(skip<old.length && old[skip]===tokens[skip])skip++
      const fresh=tokens.slice(skip).join(' ')
      // O serviço às vezes reenvia o mesmo verso.
      if(fresh===lastFinal && time-finalAt<400){
        if(result.final)firstResult++
        else pending.push(tokens)
        continue
      }
      parts.push(fresh)
      if(!result.final){
        pending.push(tokens)
        continue
      }
      lastFinal=fresh
      finalAt=time
      recent=(recent+' '+fresh).trim().split(/\s+/).slice(-14).join(' ')
      firstResult++
    }
    ignored=ignored.slice(results.length-pending.length,results.length)
    if(!parts.slice(1).some(Boolean))return
    lastWord=time
    const last=results.at(-1),text=parts.join(' ').trim(),heard=parts.slice(1).join(' ')
    track(text,heard,last.final,last.confidence,time,origin)
    guess.hear(text,advanced?.origin===origin?heard.trim().split(/\s+/).slice(advanced.count).join(' '):heard)
  }
  return {hear,seek,begin,reset,pause:startPhrase,position:()=>cursor}
}
