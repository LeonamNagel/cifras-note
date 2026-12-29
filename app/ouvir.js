// O vídeo da música ao lado da cifra. A página não alcança o som do YouTube:
// quem muda o tom é a extensão em extensao-tom/, avisada por aqui.
import {videoFor,videoId,semitones,searchUrl} from './videos.js'
const $=s=>document.querySelector(s)
const YT='https://www.youtube.com'
const step=n=>(n>0?'+':'−')+Math.abs(n)+(Math.abs(n)===1?' semitom':' semitons')

export function setupListen({getSong,getId,getClip,read,write,tune,resize,isPhone}){
  const panel=$('#listen'),button=$('#listenOpen'),stage=$('#listenVideo'),more=$('#listenMore'),extra=$('#listenExtra')
  let frame=null,playing=null,found=false,trouble='',timer
  let from=0,at=0,state=0,falls=[]
  const opened=()=>!panel.hidden
  const key=()=>'video:'+getId()
  // O vídeo que vem com a música, sem a escolha da pessoa.
  const original=()=>videoFor(getSong().slug,getSong().variant,null,getClip(getSong()))
  function current(){
    const video=videoFor(getSong().slug,getSong().variant,read('cifras:'+key(),null),getClip(getSong())),first=original()
    // O tom de um link colado ninguém mediu.
    return video && {...video,conferir:video.id===first?.id?first.conferir:!video.desvio}
  }
  const wanted=()=>semitones(getSong().shift,current()?.desvio || 0)

  function send(){
    frame?.contentWindow?.postMessage({cifrasNote:'mudar-tom',semitons:wanted()},YT)
  }
  // A extensão responde ao primeiro aviso. Sem resposta, ela não está neste navegador.
  function call(tries=0){
    clearTimeout(timer)
    if(found || !frame)return
    if(tries>9){found=null;return draw()}
    send()
    timer=setTimeout(call,500,tries+1)
  }
  function draw(){
    const {key:tone,shift}=getSong(),video=current(),n=wanted()
    // Poucos vídeos tiveram o tom medido. Nos outros, quem confere é o ouvido.
    const same=video?.conferir?'Vídeo no tom original. Se não bater com a cifra, acerte em Trocar vídeo.':'Vídeo no tom original, igual à cifra.'
    $('#listenTone').textContent='Tom '+(tone || '')+(shift?' ('+(shift>0?'+':'−')+Math.abs(shift)+')':'')
    $('#listenSearch').href=searchUrl(getSong())
    $('#listenYouTube').hidden=!video
    if(video)$('#listenYouTube').href=YT+'/watch?v='+video.id
    $('#listenEmpty').hidden=!!video
    more.hidden=!video
    if(!video)extra.hidden=false
    $('#listenHint').hidden=!video
    $('#listenReset').hidden=!video || !original() || video.id===original().id
    more.ariaExpanded=String(!extra.hidden)
    $('#listenAdjust').hidden=!video
    $('#listenOffset').textContent=video?.desvio?step(video.desvio):'Mesmo tom'
    $('#listenStatus').textContent=!video?'':trouble?trouble:
      found?n?'Vídeo '+step(n)+', junto com a cifra.':same:!n?same:
      found===null?isPhone()?'No celular o vídeo toca no tom original. A cifra pede '+step(n)+'.':
        'Vídeo no tom original. Para ele ir a '+step(n)+', ligue a extensão do Cifras Note no Chrome.':'Ajustando o tom…'
    // Por número, o YouTube barra os vídeos das gravadoras. Por nome, eles tocam.
    if(video && location.hostname==='127.0.0.1')$('#listenStatus').append(' Se o vídeo não abrir, use localhost no lugar de 127.0.0.1 no endereço.')
  }
  function clear(){
    clearTimeout(timer)
    frame?.remove()
    frame=playing=null
    found=false
    trouble=''
    from=at=state=0
    falls=[]
  }
  function mount(start,second=0){
    const player=frame=document.createElement('iframe')
    from=at=second
    state=0
    player.title='Vídeo de '+getSong().name
    player.allow='autoplay; encrypted-media; fullscreen; picture-in-picture'
    // Sem saber de onde vem o pedido, o YouTube recusa o vídeo.
    player.referrerPolicy='strict-origin-when-cross-origin'
    player.onload=()=>{
      if(frame!==player)return
      found=false
      call()
      player.contentWindow.postMessage('{"event":"listening","id":1}',YT)
    }
    player.src=YT+'/embed/'+playing+'?playsinline=1&rel=0&enablejsapi=1&origin='+encodeURIComponent(location.origin)+
      (second?'&start='+second:'')+(start?'&autoplay=1':'')
    stage.replaceChildren(player)
  }
  // O player às vezes perde a transmissão no meio e fica preto, sem erro.
  // Abra o vídeo de novo do ponto em que parou, no máximo duas vezes em dois
  // minutos: reabrir a cada queda deixa o vídeo piscando sem parar.
  function watch({playerState,currentTime}){
    // Tocando ou carregando (1 e 3), depois de já ter andado.
    if(playerState===-1 && (state===1 || state===3) && at>1 && at>from){
      const now=Date.now()
      falls=[...falls.filter(t=>now-t<120000),now]
      if(falls.length<3)return mount(true,Math.floor(at))
      trouble='O YouTube fica derrubando este vídeo aqui. Abra ele no YouTube, ou use Trocar vídeo.'
      extra.hidden=false
      draw()
    }
    // Pausar ou buscar outro ponto não é queda.
    if(Number.isInteger(playerState))state=playerState
    if(playerState===1 && falls.length>2 && trouble){
      trouble=''
      draw()
    }
    if(currentTime>0 && state===1)at=currentTime
  }
  function load(start=false){
    if(!opened())return
    const video=current()
    if(video?.id!==playing){
      clear()
      if(video){
        playing=video.id
        mount(start)
      }
      extra.hidden=!!video
    }else send()
    draw()
  }
  function toggle(open){
    if(open===opened())return
    panel.hidden=!open
    button.ariaPressed=String(open)
    document.body.classList.toggle('listen',open)
    if(open)load(true)
    else clear()
    resize()
  }
  function choose(value){
    write(key(),value)
    load(true)
  }
  addEventListener('message',({origin,source,data})=>{
    if(origin!==YT || !frame || source!==frame.contentWindow)return
    if(typeof data==='string'){
      let news
      try{news=JSON.parse(data)}catch{return}
      if(news?.info && typeof news.info==='object')watch(news.info)
      return
    }
    if(data?.cifrasNote!=='tom')return
    found=true
    if('erro' in data)trouble=/liberado/.test(data.erro)?'Aperte tocar no vídeo, que o tom entra junto.':
      /already connected/.test(data.erro)?'Outra extensão já usa o som deste vídeo. Desligue a outra e recarregue a página.':'A extensão não conseguiu mudar o tom.'
    else if('semitons' in data)trouble=''
    draw()
  })
  button.onclick=()=>{button.blur();toggle(!opened())}
  $('#listenClose').onclick=()=>toggle(false)
  $('#listenFlat').onclick=()=>tune(-1)
  $('#listenSharp').onclick=()=>tune(1)
  more.onclick=()=>{extra.hidden=!extra.hidden;draw()}
  $('#listenReset').onclick=()=>{
    const {id,desvio}=original()
    choose({id,desvio})
  }
  const adjust=by=>{
    const {id,desvio}=current(),next=desvio+by
    choose({id,desvio:next>6?next-12:next<-6?next+12:next})
  }
  $('#listenDown').onclick=()=>adjust(-1)
  $('#listenUp').onclick=()=>adjust(1)
  $('#listenForm').onsubmit=e=>{
    e.preventDefault()
    const field=$('#listenLink'),id=videoId(field.value)
    $('#listenError').textContent=id?'':'Cole o link de um vídeo do YouTube.'
    if(!id)return
    field.value=''
    choose({id,desvio:0})
  }
  return {opened,close:()=>toggle(false),load}
}
