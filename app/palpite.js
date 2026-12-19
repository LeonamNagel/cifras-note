import {createSearch,words} from './match.js'

// O próximo verso acende antes de a voz confirmar, como uma curtida que
// aparece antes da resposta do servidor. O palpite é só visual: nunca muda a
// posição reconhecida, nunca vira a página e nunca puxa outro palpite.

// O texto da fala chega depois do canto. Acenda este tanto antes do fim previsto.
const LEAD=450
// Fala reescrita logo após o palpite não vale como verso cantado de novo.
const SETTLE=700
const clamp=(x,min,max)=>Math.max(min,Math.min(x,max))

export function createGuess(lines,{show=()=>{},hide=()=>{},log=()=>{},
  now=()=>performance.now(),later=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id)}={}){
  const search=createSearch(lines)
  // Letras, e não palavras: "encontrou" demora mais que "se".
  const letters=tokens=>tokens.reduce((sum,word)=>sum+word.length+1,0)
  const sizes=search.map.map(row=>letters(row.words))
  const keys=search.map.map(row=>row.words.join(' '))
  let cursor=-1,since=0,pace=0,guess=null,timer=null

  function unplan(){
    if(timer!==null)cancel(timer)
    timer=null
  }
  function close(result){
    unplan()
    if(!guess)return
    const {index,at}=guess
    guess=null
    log('palpite fim',{verso:index,resultado:result,ganho:Math.round(now()-at)})
    hide(index,result)
  }
  function open(reason){
    unplan()
    if(guess || cursor<0 || cursor+1>=lines.length)return
    guess={index:cursor+1,at:now()}
    log('palpite',{verso:guess.index,motivo:reason,ritmo:Math.round(pace)})
    show(guess.index)
  }
  // Posição confirmada pela voz ou escolhida com o dedo.
  function at(index,manual=false){
    const time=now()
    if(guess)close(manual?'manual':index===guess.index?'certo':index>guess.index?'adiante':'atrás')
    unplan()
    // O ritmo é da roda: quanto dura, em média, cada letra cantada.
    if(!manual && cursor>=0 && index===cursor+1){
      const elapsed=time-since
      if(elapsed>450 && elapsed<15000){
        const speed=clamp(elapsed/Math.max(sizes[cursor],1),40,400)
        pace=pace?pace*.7+speed*.3:speed
      }
    }
    cursor=index
    since=time
  }
  // text: fala recente. fresh: só o que veio depois de chegar a este verso.
  function hear(text,fresh=text){
    if(cursor<0 || cursor+1>=lines.length)return
    // Verso igual ao anterior: as palavras antigas não contam para ele.
    const phrase=cursor && keys[cursor]===keys[cursor-1]?fresh:text
    const [hit,other]=search(phrase,cursor,cursor,cursor+1)
    if(!hit)return
    const here=hit.index===cursor?hit:other
    if(!here || here.index!==cursor)return
    // O serviço troca palavras do meio. O fim do verso, sozinho, vale quando
    // já se ouviu quase tudo desde a chegada a ele.
    const ended=here.progress===here.length && here.exact && words(fresh).length>=here.length-1
    if(here.hits<Math.min(2,here.length) && !ended)return
    if(guess){
      const restarted=hit.index===cursor && here.progress<=here.length*.6 && (!other || other.score<here.score-.1)
      if(restarted && now()-guess.at>SETTLE && keys[cursor]!==keys[cursor+1])close('repetiu')
      return
    }
    if(hit.index!==cursor)return
    const rest=search.map[cursor].words.slice(here.progress)
    if(!rest.length)return open('fim do verso')
    unplan()
    if(!pace)return
    const wait=letters(rest)*pace-LEAD
    if(wait<=0)return open('ritmo')
    timer=later(()=>{timer=null;open('ritmo')},Math.min(wait,6000))
  }
  function reset(result='interrompido'){
    close(result)
    cursor=-1
  }
  return {at,hear,reset,index:()=>guess?.index ?? -1}
}

// Placar da gravação. Só conta quando a voz respondeu ao palpite.
export function tally(entries){
  const ends=entries.filter(e=>e.tipo==='palpite fim')
  const count=result=>ends.filter(e=>e.resultado===result).length
  const gains=ends.filter(e=>e.resultado==='certo').map(e=>e.ganho).sort((a,b)=>a-b)
  return {certos:count('certo'),errados:count('adiante')+count('atrás')+count('repetiu'),
    semResposta:count('manual')+count('interrompido'),
    ganhoMediano:gains.length?gains[Math.floor(gains.length/2)]:0}
}
