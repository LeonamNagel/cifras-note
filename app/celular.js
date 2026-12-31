// A tela do celular. A letra desce em uma coluna, como no modo Distância, e os
// controles ficam embaixo ou, deitado, do lado do polegar. theme.js decide se
// o aparelho é um celular antes da primeira pintura.
const $=selector=>document.querySelector(selector)
export const isPhone=()=>'phone' in document.documentElement.dataset

export function setupPhone({main,icon,toast,roll,wake,playing,now,home,go,next,info,tune,size,language,change}){
  const find=$('#phoneFind'),mic=$('#phoneMic'),sheet=$('#phoneSheet'),body=document.body
  const heard=$('#voice span'),record=$('#record')

  // O mesmo botão desfaz: volta ao verso atual depois de ler adiante, ou ao
  // verso de antes depois de um salto da escuta.
  let free=false,origin=null,forget,idle
  function hint(){
    const back=free || !!origin
    find.classList.toggle('back',back)
    find.innerHTML=icon(back?'undo':'search')+'<span>'+(free?'Ao verso':origin?'Voltar':'Músicas')+'</span>'
  }
  function release(){
    clearTimeout(idle)
    if(!free)return
    free=false
    hint()
  }
  // Com as mãos no violão, ninguém vai tocar em "Ao verso": volte sozinho.
  function linger(){
    clearTimeout(idle)
    idle=setTimeout(()=>{if(free && playing()){release();home()}},12000)
  }
  function loose(){
    if(!free){free=true;hint()}
    linger()
  }
  function drop(){
    clearTimeout(forget)
    origin=null
    hint()
  }
  find.onclick=()=>{
    if(free){release();home()}
    else if(origin){
      const target=origin
      drop()
      go(target)
    }else $('#songs').click()
  }

  // Sem verso novo por um tempo, o destaque vira contorno: a escuta segue
  // ligada, mas não tem certeza. A demora normal desta música conta.
  let quiet,last=0,pace=0
  function show(){
    const on=playing(),waiting=on && body.classList.contains('waiting')
    mic.ariaPressed=String(on)
    mic.querySelector('span').textContent=!on?'Ligar voz':waiting?'Esperando':heard.textContent==='Iniciando…'?'Iniciando…':'Ouvindo'
  }
  function beat(){
    clearTimeout(quiet)
    body.classList.remove('waiting')
    show()
    if(playing())quiet=setTimeout(()=>{
      body.classList.toggle('waiting',playing())
      show()
    },Math.min(20000,Math.max(9000,pace*2.5)))
  }
  function line(el,manual,rows){
    if(!isPhone())return
    const time=performance.now(),before=previous
    if(manual){release();drop();last=0}
    else{
      const lines=rows.filter(row=>row.matches('.line'))
      if(before && lines.includes(before) && Math.abs(lines.indexOf(el)-lines.indexOf(before))>2){
        origin=before
        clearTimeout(forget)
        forget=setTimeout(drop,8000)
        hint()
      }
      if(last && time-last<20000)pace=pace?pace*.7+(time-last)*.3:time-last
      last=time
    }
    previous=el
    beat()
  }
  let previous=null,returning=false
  function listening(active){
    if(!isPhone())return
    if(active){wake();previous=null;pace=last=0}
    else{
      // O celular apagou ou trocou de app: a escuta volta junto com a tela.
      returning=document.hidden
      clearTimeout(quiet)
      body.classList.remove('waiting')
      drop()
    }
    show()
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden || !returning)return
    returning=false
    if(isPhone() && !playing() && !$('dialog[open]') && !body.classList.contains('keys'))$('#voice').click()
  })
  new MutationObserver(show).observe(heard,{childList:true,characterData:true,subtree:true})
  // Quem desliga no botão continua desligado nas próximas músicas, até ligar de novo.
  const wish='cifras:phoneVoice'
  mic.onclick=()=>{
    returning=false
    $('#voice').click()
    try{localStorage.setItem(wish,String(playing()))}catch{}
  }
  const wanted=()=>{try{return localStorage.getItem(wish)!=='false'}catch{return true}}

  // O dedo arrasta a letra e o embalo continua ao soltar.
  let finger=null,coast
  main.addEventListener('touchstart',e=>{
    cancelAnimationFrame(coast)
    finger=isPhone() && e.touches.length===1?{y:e.touches[0].clientY,from:e.touches[0].clientY,time:e.timeStamp,speed:0,drag:false}:null
  },{passive:true})
  main.addEventListener('touchmove',e=>{
    if(!finger)return
    const {clientY}=e.touches[0]
    if(!finger.drag && Math.abs(clientY-finger.from)<10)return
    if(!finger.drag){finger.drag=true;finger.y=clientY;loose()}
    e.preventDefault()
    const step=finger.y-clientY,gap=Math.max(1,e.timeStamp-finger.time)
    finger.speed=finger.speed*.6+step/gap*.4
    finger.y=clientY
    finger.time=e.timeStamp
    roll(step)
  },{passive:false})
  main.addEventListener('touchend',e=>{
    if(!finger?.drag)return
    // Quem arrastou não quis tocar no verso.
    e.preventDefault()
    linger()
    let {speed}=finger,time=performance.now()
    if(e.timeStamp-finger.time>80)speed=0
    finger=null
    const glide=t=>{
      const gap=Math.max(1,t-time)
      time=t
      speed*=.997**gap
      if(Math.abs(speed)>.02 && roll(speed*gap))coast=requestAnimationFrame(glide)
    }
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)coast=requestAnimationFrame(glide)
  },{passive:false})
  main.addEventListener('touchcancel',()=>finger=null)
  // Com a escuta ligada, o toque no acorde leva ao verso. Com ela desligada, abre o desenho.
  // Em window, para chegar antes de quem abre o desenho.
  window.addEventListener('click',e=>{
    if(!isPhone() || !playing() || !e.target.closest?.('main [data-chord]'))return
    const verse=e.target.closest('.line')
    if(!verse)return
    e.stopPropagation()
    release()
    go(verse)
  },true)
  // A faixa das partes é fina demais para acertar uma delas. Ela abre o mapa.
  $('#rail').addEventListener('click',e=>{
    if(isPhone() && !e.target.closest('button'))$('#map').click()
  })
  document.addEventListener('click',()=>{if(isPhone())wake()})

  // Nome, tom e capo abrem a música. A próxima da fila fecha.
  let after
  function following(song){
    if(!after)return
    after.hidden=!song
    after.replaceChildren()
    if(!song)return
    const label=document.createElement('small')
    label.textContent='A seguir'
    after.append(label,song.name)
  }
  function dress(column,song){
    const head=document.createElement('div'),title=document.createElement('b'),detail=document.createElement('small')
    const {name,artist,key,capo}=info()
    head.className='phoneHead'
    title.textContent=name
    detail.textContent=[artist,'Tom '+key,capo].filter(Boolean).join(' · ')
    head.append(title,detail)
    after=document.createElement('button')
    after.className='phoneNext'
    after.onclick=e=>{e.stopPropagation();next()}
    following(song)
    column.prepend(head)
    column.append(after)
    previous=null
    if(!playing())release()
  }

  function draw(){
    $('#phoneSize').textContent=Math.round(size()*100)+'%'
    $('#phoneKey').textContent=info().key
    for(const button of $('#phoneLight').children)button.ariaPressed=String(button.value===document.documentElement.dataset.phone)
    for(const button of $('#phoneLang').children)button.ariaPressed=String(button.value===language())
    const recording=record.ariaPressed==='true'
    const tool=sheet.querySelector('[value="#record"]')
    tool.ariaPressed=String(recording)
    tool.querySelector('span').textContent=recording?'Parar '+record.textContent:'Gravar'
    sheet.querySelector('[value="#pianoOpen"]').disabled=$('#pianoOpen').hidden
    sheet.querySelector('[value="#strumOpen"]').disabled=$('#strumOpen').hidden
    sheet.querySelector('[value=full]').hidden=!document.fullscreenEnabled
  }
  new MutationObserver(()=>{
    body.classList.toggle('recording',record.ariaPressed==='true')
    if(sheet.open)draw()
  }).observe(record,{attributes:true,attributeFilter:['aria-pressed'],childList:true,characterData:true,subtree:true})
  $('#railHome').onclick=e=>{e.stopPropagation();$('#goHome').click()}
  $('#phoneTune').onclick=()=>{draw();sheet.showModal()}
  const press=(id,action)=>$(id).onclick=()=>{action();draw()}
  press('#phoneLess',()=>size(-1))
  press('#phoneMore',()=>size(1))
  press('#phoneFlat',()=>tune(-1))
  press('#phoneSharp',()=>tune(1))
  $('#phoneLight').onclick=e=>{
    if(!e.target.value)return
    document.dispatchEvent(new CustomEvent('phonelight',{detail:e.target.value}))
    draw()
  }
  $('#phoneLang').onclick=e=>{
    if(!e.target.value || e.target.value===language())return
    sheet.close()
    language(e.target.value)
    toast(e.target.value==='en-US'?'Escuta em inglês nesta música.':'Escuta em português nesta música.')
  }
  $('#phoneTools').onclick=async e=>{
    const value=e.target.closest('button')?.value
    if(!value)return
    sheet.close()
    if(value!=='full')return $(value).click()
    try{await (document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen())}
    catch{toast('Este navegador não abre em tela cheia.')}
  }
  document.addEventListener('phonechange',()=>{
    release()
    drop()
    change()
  })
  hint()
  show()
  // Música nova começa do começo: nada de "Ao verso" nem "Voltar" da anterior.
  function reset(){release();drop()}
  return {line,listening,release,reset,wanted,dress,next:following,reading:()=>free}
}
