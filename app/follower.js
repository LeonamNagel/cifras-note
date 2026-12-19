import {createMatcher,createSearch,words} from './match.js'

const clamp=(x,min,max)=>Math.max(min,Math.min(x,max))
const center=row=>{
  const windows=[...row.visible]
  return (windows.find(([,col])=>col===1) || windows[0])[0]
}

// Entrada: um segmento revisável, relógio monotônico em ms. Somente o
// alinhamento textual conhece palavras. A política visual conhece janelas.
export function createFollower(rows,{columns=3,page=0,auto=true,singleFrame=false}={}){
  const lines=rows.map(r=>r.text)
  const search=createSearch(lines,rows.map(r=>r.section))
  const continuous=createMatcher(lines)
  const lengths=search.map.map(r=>r.words.length)
  // Até qual palavra ouvir para distinguir o início de cada verso.
  const cues=search.map.map(({tokens})=>tokens.findIndex((t,i)=>
    i>0 && t.weight>.5 && (t.unique || t.pair || tokens[i-1].weight>.5)))
  function entry(hit){
    if(!hit || hit.exact<2 || hit.progress!==hit.exact || hit.distinct<2)return false
    const cue=cues[hit.index]
    return cue>=0 && cue<hit.progress && (!hit.start || hit.context>=2)
  }
  let index=-1,confirmed=-1,phase='procurando',reason='',lastTurn=null
  let lastGood=-Infinity,manual=-Infinity,lastAt=-Infinity,noise=0,pace=0,lag=0
  let segment=null,closed=[],tails=[],recent=[],paths=[],candidates=[],evidence=[]
  let processMs=0
  let lastText='',turnText='',lastFinal=-Infinity,blocked='',streak=0

  function result(why,move=false){
    reason=why
    return {index,confirmed,page,move,phase,reason}
  }
  function inspect(){
    return {index,confirmed,page,phase,reason,section:rows[confirmed]?.section,
      previous:recent.at(-2)?.section,next:rows[confirmed+1]?.section,
      lastGood,manual,pace,lag,noise,streak,lastTurn,recent,candidates,evidence,processMs}
  }
  function pause(){
    if(segment)closed=[...closed.slice(-15),segment.id]
    blocked=segment?.text || lastText
    paths=[];tails=[];segment=null;pace=lag=streak=0
    phase='pausado'
    return result('aguardando nova frase')
  }
  function seek(i,p,at,centerLine=false){
    pause()
    manual=at
    lastGood=at
    index=confirmed=i
    lastTurn=null
    noise=0
    recent=[]
    page=i>=0 && centerLine && columns===3 && auto?center(rows[i]):p
    phase='acompanhando'
    return result('controle manual',page!==p)
  }
  function reflow(next,view){
    const locate=i=>i<0?-1:next.findIndex(r=>r.id===rows[i].id)
    const current=locate(index),anchor=locate(confirmed)
    if(next.length!==rows.length || next.some((r,i)=>r.text!==rows[i].text || r.id!==rows[i].id)){
      const replacement=createFollower(next,{...view,auto,singleFrame})
      replacement.seek(anchor,view.page,lastAt,true)
      return {replacement,...replacement.snapshot()}
    }
    rows=next
    columns=view.columns
    index=current
    page=current>=0 && auto && columns===3?center(rows[current]):view.page
    lastTurn=null
    return result('nova distribuição')
  }
  function destination(row,best){
    const index=best.index
    if(!auto)return page
    if(columns===3)return center(row)
    if(!row.visible.has(page))return [...row.visible.keys()][0]
    if(row.visible.get(page)!==columns-1)return page
    const last=rows.findLastIndex(r=>r.visible.has(page))
    if(!rows[last+1] && !row.visible.has(page+1))return page
    const remaining=lengths[index]-best.progress
    const boundary=row.section!==rows[last+1]?.section
    const seconds=pace ? clamp(1.4+lag*.5+pace*.3+(row.changes>1 ? .3 : 0)+(boundary ? .25 : 0),1,3):0
    const budget=pace?Math.ceil(seconds*pace):2
    if(last-index<=2)phase='aproximando'
    if(last===index || last===index+1)phase='preparando'
    // Em uma coluna, só o último verso pode ser levado para o rodapé.
    const covered=best.progress/Math.max(best.length,1)
    if(last===index && (columns>1 || covered>=.6) && (remaining<=budget || best.chain && covered>=.7))return page+1
    if(columns===2 && last===index+1 && remaining+lengths[last]<=budget)return page+1
    return page
  }
  function feed(event){
    const start=performance.now()
    const out=observe(event)
    processMs=performance.now()-start
    return out
  }
  function observe({text,at,final=false,confidence=0,id}){
    if(at<lastAt || at<manual || closed.includes(id))return result('evento antigo')
    if(at-lastAt>10000 && segment){
      const stale=segment.id===id
      pause()
      if(stale)return result('segmento anterior à pausa')
    }
    lastAt=at
    const tokens=words(text).slice(-24)
    const key=tokens.join(' ')
    const prior=segment?.id===id?segment:null
    if(final)closed=[...closed.slice(-15),id]
    if(!key || (prior?.text===key && !final))return result('sem palavras novas')
    const extendsPrior=prior && key.startsWith(prior.text+' ')
    const edits=(prior?.edits || 0)+Number(!!prior && prior.text!==key && !extendsPrior)
    segment={id,text:key,start:prior?.start ?? at,edits}
    if(blocked && (key===blocked || key.endsWith(' '+blocked)))return result('frase anterior à intervenção')
    if(key===lastText && (!final || at-lastFinal<700) || key===turnText && lastTurn?.index===confirmed && at-lastTurn.at<700)
      return result('evidência consumida')
    if(final){lastFinal=at;lastText=key}
    const first=rows.findIndex(r=>r.visible.has(page))
    const base=confirmed<0?first:confirmed
    if(first<0 && confirmed<0)return result('instrumental')
    const strong=!(confidence>0 && confidence<.45)
    // Uma revisão da mesma fala já usada não pode iniciar outra virada.
    if(lastTurn?.id===id && (!key.startsWith(turnText+' ') || tokens.length<turnText.split(' ').length+2))
      return result('revisão de virada')
    // Janelas curta (segmento), média (fragmentos finais), longa (caminhos
    // de versos). Revisões substituem a hipótese do segmento, nunca a somam.
    let options=search(key,base)
    const direct=options
    const phrase=[...tails.filter(t=>at-t.at<13000).flatMap(t=>t.tokens),...tokens].slice(-14).join(' ')
    const path=continuous(base,phrase,{first:base,last:Math.min(rows.length-1,base+5),confidence})
    // A última palavra pode ter sido trocada. Exija um prefixo forte e
    // local antes de descartar a cauda, para não reativar uma conversa.
    if(final && tokens.length>=3 && (!options[0] || options[0].hits<2)){
      const prefix=search(tokens.slice(0,-1).join(' '),base)
      if(prefix[0]?.hits>=2 && prefix[0].index>=base && prefix[0].index<=base+2)options=prefix
    }
    // Uma entrada clara do próximo verso tem prioridade sobre fragmentos antigos.
    const predicted=!final && confirmed>=0 && at-lastGood<8500 && phase!=='pausado' &&
      noise<.5 && edits===0 && direct[0]?.index===base+1 && entry(direct[0])
    if(!predicted && tokens.length<4 && tails.length && at-tails.at(-1).at<5500){
      const joined=search([...tails.flatMap(t=>t.tokens),...tokens].slice(-12).join(' '),base)
      if(joined[0]?.hits>=(options[0]?.hits || 0)+1)options=joined
    }
    if(final)tails=[...tails.filter(t=>at-t.at<13000).slice(-3),{tokens,at}]
    evidence=tokens
    const live=paths.filter(p=>at-p.at<8500 && (p.id!==id || extendsPrior && (!p.partial || tokens.length>=p.partial+2)))
    candidates=options.map(h=>{
      const support=live.find(p=>p.index+1===h.index && p.score>=.49 && (p.index===confirmed || p.at>lastGood))
      const distance=h.index-base
      const localBoost=distance===1 ? .11 : distance===0 ? .08 : distance===2 ? .04 : 0
      // Depois de ouvir uma sequência, desempate cópias pelo caminho mais
      // curto. Favoreça uma volta a um refrão que acabou de ser cantado.
      const revisit=distance<0 && recent.some(r=>r.index===h.index) &&
        (rows[h.index].kind==='chorus' || rows[h.index].section===rows[base]?.section)
      const route=support && distance!==1 ? .48/(4+Math.abs(distance))+(revisit ? .075 : 0) : 0
      return {...h,support:!!support,weight:h.rank+(support ? .14 : 0)+localBoost+route}
    }).sort((a,b)=>b.weight-a.weight)
    // O alinhamento contínuo tolera versos curtos na sequência conhecida.
    // Só aceite uma lacuna quando também houver palavras novas na chegada.
    const step=path && path.index-base
    const near=path && step>=0 && step<=2
    if(path && final && strong){
      const hit=candidates.find(h=>h.index===path.index)
      if(hit){
        hit.weight+=near?(path.certain ? .32 : .14):.05
        hit.chain=near
        candidates.sort((a,b)=>b.weight-a.weight)
      }
    }
    if(final && strong && confirmed>=0 && at-lastGood>=700){
      // Repetição escrita da linha corrente, com novo ataque no tempo.
      const next=candidates.find(h=>h.index===base+1)
      if(next && search.map[base].repeats.includes(base+1) && next.exact===next.length){
        next.weight+=.5
        candidates.sort((a,b)=>b.weight-a.weight)
      }
    }
    const best=candidates[0]
    const stable=final || (extendsPrior && edits<3 && best?.hits>=3)
    const clear=edits===0 && best?.exact>=3 && best.distinct>=3 && best.score>=.75 && entry(best)
    if(stable && strong && best?.hits>=2)paths=candidates.map(h=>({...h,at,id}))
    // Guarde uma hipótese distante sem mover a tela. Só a continuação
    // pode confirmá-la, inclusive quando o navegador agrupa dois versos.
    else if(strong && clear)paths=[{...best,at,id,partial:tokens.length}]
    if(!best || !best.chain && (best.hits<2 || best.distinct<2 || best.score<.45)){
      if(final)noise=Math.min(1,noise*.8+.3)
      phase='incerto'
      return result('pouca evidência')
    }
    const row=rows[best.index],delta=best.index-base
    const nearby=delta>=0 && delta<=(confirmed<0?1:2)
    const recovering=streak>=2 && delta>0 && delta<=4 && path?.index===best.index && path.certain && noise>.05
    const distant=!nearby && !(confirmed<0 && row.visible.has(page) && row.visible.get(page)===0)
    const ambiguous=candidates[1] && best.weight-candidates[1].weight<(best.support ? .012 : .035)
    const sequential=delta===1 && confirmed>=0
    const threshold=.55+noise*.09+Math.min(edits,3)*.025-Math.min(streak,3)*.025
    const early=(sequential && predicted) || (best.support && clear)
    const coherent=(best.chain || best.score>=threshold) && strong && (stable || early || (sequential && best.hits>=4 && edits===0))
    const guarded=at-manual<1200 || phase==='pausado'
    if(!auto && !row.visible.has(page))return result('viradas desligadas')
    if(distant && !recovering && !singleFrame && (!best.support || guarded && !final || ambiguous)){
      phase='recuperando'
      return result('aguardando sequência do salto')
    }
    if(!coherent || ambiguous && !sequential && !best.chain){
      phase='incerto'
      if(nearby && row.visible.has(page) && !ambiguous && strong)index=best.index
      return result('destaque provisório')
    }
    const outside=tokens.length-best.hits
    const unrelated=tokens.slice(0,2).every(t=>!search.map[best.index].words.includes(t))
    if(options===direct && unrelated && outside>=2 && best.start>=2 && best.context<2 && (best.hits<=2 || best.hits===3 && best.progress<best.length))
      return result('coincidência curta')
    if(delta===2 && recent.length<3 && !singleFrame && destination(row,best)!==page)
      return result('salto sem sequência')
    if(best.index!==confirmed){
      const elapsed=(at-lastGood)/1000
      if(sequential && elapsed>.35 && elapsed<9){
        const previous=recent.at(-1)?.progress ?? lengths[confirmed]
        const speed=clamp((lengths[confirmed]-previous+best.progress)/elapsed,.5,6)
        pace=pace ? .65*pace+.35*speed : speed
      }
      streak=sequential?Math.min(streak+1,6):0
      if(lastTurn && sequential && lastTurn.index===confirmed)lastTurn.verified=true
      recent=[...recent.slice(-7),{index:best.index,section:row.section,score:best.score,at,progress:best.progress,
        intent:delta<0?'repetição':delta>1?'salto':'sequência'}]
    }
    if(final && prior)lag=.7*lag+.3*clamp((at-prior.start)/1000,0,3)
    noise*=.65
    blocked=''
    lastGood=at
    confirmed=index=best.index
    phase='acompanhando'
    if(new Set(tokens).size<2 || best.hits<2 && !best.chain)return result('palavra isolada')
    if(lastTurn?.index===index)return result('mesmo verso da virada')
    const target=destination(row,best)
    if(target===page)return result('posição visível')
    if(guarded && !sequential && !best.support && !singleFrame)return result('controle manual recente')
    if(!singleFrame && lastTurn && at-lastTurn.at<clamp(350/(pace || 1),80,350) && !sequential)
      return result('virada em confirmação')
    lastTurn={from:page,to:target,at,id,index,verified:false}
    turnText=key
    page=target
    phase='confirmando'
    return result(columns===3?'centralizar verso':distant?'recuperar posição':'antecipar continuação',true)
  }
  return {feed,seek,pause,reflow,inspect,snapshot:()=>result(reason)}
}
