// A tela que recebe quem entra: buscar, continuar, tocar a fila ou escolher
// algo novo. Recarregar no meio de uma música volta para a música.
const $=selector=>document.querySelector(selector)
const place='cifras:tela'
function node(tag,text='',cls=''){
  const el=document.createElement(tag)
  el.textContent=text
  el.className=cls
  return el
}
const id=s=>s.id || s.slug
const count=(n,one,many)=>n+' '+(n===1?one:many)

// Quem abriu um link ou recarregou a página no meio de uma música fica nela.
export function landing(link){
  try{
    if(link)sessionStorage.setItem(place,'musica')
    return sessionStorage.getItem(place)!=='musica'
  }catch{return !link}
}
// Metade do que a pessoa já toca, metade para conhecer, sem repetir artista.
export function pick(songs,{known,avoid=new Set(),size=4,random=Math.random}){
  const pool=songs.filter(s=>!avoid.has(id(s))).map(s=>({s,luck:random()})).sort((a,b)=>a.luck-b.luck).map(({s})=>s)
  const chosen=[],artists=new Set()
  const take=(list,limit)=>{
    for(const s of list){
      if(chosen.length>=limit)return
      if(chosen.includes(s) || s.artist && artists.has(s.artist))continue
      chosen.push(s)
      if(s.artist)artists.add(s.artist)
    }
  }
  const played=pool.filter(s=>known(id(s)))
  take(played,Math.floor(size/2))
  take(pool.filter(s=>!played.includes(s)),size)
  take(pool,size)
  return chosen
}

export function setupHome({songs,catalog,library,current,toast,icon,styles,moods}){
  const home=$('#home'),body=$('#homeBody')
  let picks=null,loaded=false,waiting=null
  // Os nomes já vêm com o app. As cifras acabam de chegar logo depois.
  const all=()=>loaded?songs:[...new Map([...catalog,...songs].map(s=>[id(s),s])).values()]
  const covered=()=>document.querySelectorAll('body>:not(dialog,script,#toast,#newVersion)')
  const remember=value=>{try{sessionStorage.setItem(place,value)}catch{}}
  // Na primeira visita há uma música por trás que ninguém escolheu.
  const resumable=()=>library.recent().includes(id(current()))

  function choose(key){
    const song=songs.find(s=>id(s)===key)
    if(song)return library.play(song)
    if(loaded)return toast('Esta cifra não abriu. Escolha outra.')
    waiting=key
    for(const button of body.querySelectorAll('[data-key]'))button.ariaBusy=String(button.dataset.key===key)
  }
  function section(title,...tools){
    const box=node('section'),head=node('div','','homeHead')
    head.append(node('h2',title),...tools)
    box.append(head)
    body.append(box)
    return box
  }
  function action(text,run,cls='',name){
    const button=node('button',text,cls)
    if(name)button.ariaLabel=name
    button.dataset.act=name || text
    button.onclick=run
    return button
  }
  function card(s,note=''){
    const button=action('',()=>choose(id(s)),'homeSong')
    button.dataset.key=button.dataset.act=id(s)
    const name=node('b',s.name),detail=node('small')
    // Um artista de nome comprido não esconde o tom.
    detail.append(node('span',s.artist || 'Minha cifra'),s.key?' · Tom '+s.key:'')
    button.append(name,detail)
    if(note)button.append(node('em',note))
    return button
  }
  function big(cls,picture,label,title,detail,run){
    const button=action('',run,'homeBig '+cls)
    button.dataset.act=label
    const mark=node('i')
    mark.innerHTML=icon(picture)
    const text=node('span')
    text.append(node('small',label),node('b',title),node('small',detail))
    button.append(mark,text)
    return button
  }
  function chips(title,lists,...tools){
    if(!lists.length)return
    const box=node('div','','homeChips')
    for(const {label,size,run} of lists){
      const button=action(label,run)
      if(size!==undefined)button.append(node('small',String(size)))
      box.append(button)
    }
    section(title,...tools).append(box)
  }
  function draw(){
    const scroll=home.scrollTop,focused=home.contains(document.activeElement) && document.activeElement.dataset.act
    const songsNow=all(),byKey=new Map(songsNow.map(s=>[id(s),s])),now=current()
    const others=songsNow.filter(s=>id(s)!==id(now))
    body.replaceChildren()

    const top=node('div','','homeTop2'),queue=library.queue().map(key=>byKey.get(key)).filter(Boolean)
    if(resumable())top.append(big('resume','play','Continuar',now.name,[now.artist || 'Minha cifra',now.key && 'Tom '+now.key].filter(Boolean).join(' · '),close))
    if(queue.length)top.append(big('','map','Tocar a fila',queue[0].name,queue.length===1?'Só esta na fila':'E mais '+(queue.length-1)+' depois',()=>choose(id(queue[0]))))
    if(top.childElementCount)body.append(top)

    const sets=library.sets()
    if(sets.length)chips('Seus repertórios',sets.map(set=>({label:set.name,size:set.ids.length,run:()=>library.openSet(set)})),
      action('Criar outro',()=>library.openSet()))

    const recent=library.recent().filter(key=>key!==id(now) || !resumable()).map(key=>byKey.get(key)).filter(Boolean)
    if(picks?.some(key=>!byKey.has(key) || library.queue().includes(key)))picks=null
    picks??=pick(others,{known:library.known,avoid:new Set([...library.queue(),...library.recent().slice(0,8)])}).map(id)
    if(picks.length){
      const grid=node('div','','homeGrid')
      grid.append(...picks.map(key=>card(byKey.get(key),library.known(key)?'Você já toca':'')))
      section('Que tal uma destas?',action('Trocar',()=>{picks=null;draw()},'','Trocar as sugestões')).append(grid)
    }
    if(recent.length){
      const grid=node('div','','homeGrid')
      grid.append(...recent.slice(0,4).map(s=>card(s)))
      section('Tocadas há pouco').append(grid)
    }
    const list=(name,has)=>({label:name,size:others.filter(has).length,run:()=>library.openIdea(name)})
    chips('Por estilo',styles.map(name=>list(name,s=>library.stylesOf(s).includes(name))).filter(l=>l.size))
    const known=others.filter(s=>library.known(id(s))).length
    chips('Para a roda',[...moods.map(name=>list(name,s=>library.moodsOf(s).includes(name))).filter(l=>l.size),
      ...known?[{label:'As que eu já toco',size:known,run:()=>library.openIdea('known','As que eu já toco')}]:[],
      {label:'Mistura da casa',run:()=>library.openIdea('mix','Mistura da casa')}])
    if(!sets.length)chips('Repertórios',[{label:'Montar um repertório',run:()=>library.openSet()}])
    $('#homeTotal').textContent=count(songsNow.length,'música','músicas')
    home.scrollTop=scroll
    if(focused)[...home.querySelectorAll('[data-act]')].find(b=>b.dataset.act===focused)?.focus({preventScroll:true})
  }
  function open(){
    if(home.open)return
    // Fora da música não há verso para seguir. Uma gravação em curso continua.
    if($('#voice').ariaPressed==='true' && $('#record').ariaPressed!=='true')$('#voice').click()
    for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close()
    library.fresh()
    picks=null
    draw()
    remember('inicio')
    for(const el of covered())el.inert=true
    home.show()
    home.scrollTop=0
    home.focus({preventScroll:true})
  }
  function close(){
    if(!home.open)return
    waiting=null
    for(const el of covered())el.inert=false
    home.close()
    remember('musica')
  }
  $('#goHome').onclick=$('#libHome').onclick=open
  $('#homeSearch').onclick=()=>library.open()
  $('#homeTuner').onclick=()=>$('#openTuner').click()
  $('#homeWarm').onclick=()=>$('#openWarmup').click()
  // A fila e os repertórios podem ter mudado lá dentro.
  $('#library').addEventListener('close',()=>{if(home.open)draw()})
  addEventListener('keydown',e=>{
    if(!home.open || e.defaultPrevented || $('dialog[open]:not(#home)') || e.altKey || e.metaKey || e.ctrlKey)return
    if(e.key==='/'){e.preventDefault();library.open()}
    if(e.key==='Escape' && resumable())close()
  })
  return {open,close,refresh(done=false){
    const first=done && !loaded
    loaded||=done
    if(waiting && (done || songs.some(s=>id(s)===waiting))){
      const key=waiting
      waiting=null
      choose(key)
    }
    if(first && home.open)draw()
  }}
}
