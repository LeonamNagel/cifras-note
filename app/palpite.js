import {createSearch,words,common} from './match.js'

// Espera pelo próximo verso. Quando o atual termina, basta uma palavra do
// seguinte para avançar. Isso não aparece na tela: acender logo no fim do verso
// apressa quem canta. O texto da fala chega cerca de um segundo depois da voz.
// Só se os versos vêm entrando em intervalos iguais, uma marca leve aparece na
// hora em que o próximo deve começar. Sem essa regularidade, quem manda é a voz.

// O texto da fala chega depois do canto. Acenda este tanto antes do fim previsto.
const LEAD=450
// Fala reescrita logo após o palpite não vale como verso cantado de novo.
const SETTLE=700
// A marca aparece este tanto antes da confirmação prevista. É menos que a demora
// do texto: ela chega com a voz ou logo depois, e não antes.
const EARLY=700
// Intervalos entre versos que precisam ser parecidos, e quanto podem variar.
const STEADY=2,DRIFT=1.2
// Depois de ouvir mais um pedaço do verso atual, espere antes de marcar o próximo.
const QUIET=600
// Versos que o ritmo pode seguir sozinho, contados do último que a voz confirmou.
const REACH=4
const clamp=(x,min,max)=>Math.max(min,Math.min(x,max))

// breaks: versos que vêm depois de um trecho só de acordes. O ritmo para ali.
export function createGuess(lines,{breaks=[],show=()=>{},hide=()=>{},stall=()=>{},log=()=>{},
  now=()=>performance.now(),later=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id)}={}){
  const search=createSearch(lines)
  // Letras, e não palavras: "encontrou" demora mais que "se".
  const letters=tokens=>tokens.reduce((sum,word)=>sum+word.length+1,0)
  const sizes=search.map.map(row=>letters(row.words))
  const keys=search.map.map(row=>row.words.join(' '))
  let cursor=-1,since=0,pace=0,guess=null,timer=null,steps=[],due=null,grown=0,heard=0

  function unplan(){
    if(timer!==null)cancel(timer)
    timer=null
  }
  function close(result){
    unplan()
    if(!guess)return
    const {index,at}=guess
    guess=null
    if(due!==null)cancel(due)
    due=null
    if(at===undefined)return
    log('palpite fim',{verso:index,resultado:result,ganho:Math.round(now()-at)})
    hide(index,result)
  }
  function open(reason){
    unplan()
    if(guess || cursor<0 || cursor+1>=lines.length)return
    guess={index:cursor+1,from:now(),reason}
    mark()
    chain()
  }
  // Marca o próximo verso na hora em que ele deve entrar. Versos muito curtos
  // passam antes de a marca ajudar.
  function mark(){
    const recent=steps.slice(-STEADY),slow=Math.max(...recent),fast=Math.min(...recent)
    if(recent.length<STEADY || slow>fast*DRIFT || slow<EARLY*2 || breaks[guess.index])return
    const time=now(),wait=Math.max(since+slow-EARLY,grown+QUIET)-time
    if(wait>0){due=later(()=>{due=null;mark()},wait);return}
    guess.at=time
    log('palpite',{verso:guess.index,motivo:guess.reason,ritmo:Math.round(slow)})
    show(guess.index)
  }
  // Sem fala nova, cada verso dura o que o ritmo prevê.
  function chain(){
    unplan()
    const next=guess.index+1
    if(!pace || next>=lines.length || next-cursor>REACH || breaks[next])return
    timer=later(()=>{
      timer=null
      // O verso inteiro passou sem voz. A marca some e a espera continua.
      close('seguiu')
      guess={index:next,from:now()}
      stall()
      chain()
    },sizes[guess.index]*pace)
  }
  // Com o verso já esperado pelo ritmo, uma palavra que só ele tem basta.
  function arrival(text){
    if(!guess)return -1
    const last=Math.min(guess.index+1,lines.length-1)
    const from=Math.max(cursor-1,0),to=Math.min(last+1,lines.length-1)
    for(const word of words(text).reverse()){
      if(word.length<4 || common.has(word))continue
      const found=[]
      for(let i=from;i<=to;i++)if(search.map[i].words.includes(word))found.push(i)
      if(found.length===1 && found[0]>cursor && found[0]<=last)return found[0]
    }
    return -1
  }
  // Posição confirmada pela voz ou escolhida com o dedo.
  function at(index,manual=false){
    const time=now()
    if(manual || index!==cursor+1)steps=[]
    else if(cursor>=0)steps.push(time-since)
    grown=heard=0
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
    // Se nada mais for ouvido, o próximo verso acende quando este deveria acabar.
    if(!manual && pace && index+1<lines.length && !breaks[index+1])
      timer=later(()=>{timer=null;open('ritmo')},sizes[index]*pace)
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
    if(here.progress>heard){heard=here.progress;grown=now()}
    // O serviço troca palavras do meio. O fim do verso, sozinho, vale quando
    // já se ouviu quase tudo desde a chegada a ele.
    const ended=here.progress===here.length && here.exact && words(fresh).length>=here.length-1
    if(here.hits<Math.min(2,here.length) && !ended)return
    if(guess){
      const restarted=hit.index===cursor && here.progress<=here.length*.6 && (!other || other.score<here.score-.1)
      if(restarted && now()-guess.from>SETTLE && keys[cursor]!==keys[cursor+1])close('repetiu')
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
    steps=[]
  }
  return {at,hear,reset,arrival,index:()=>guess?.index ?? -1}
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
