const $=selector=>document.querySelector(selector)
const clean=text=>text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
  .replace(/[^a-z0-9]+/g,' ').trim()
const id=s=>s.id || s.slug
const artist=s=>s.artist || 'Minhas cifras'
const index=new WeakMap()
// Tolere uma letra trocada, ausente ou a mais em palavras longas.
function similar(a,b){
  if(a.length<5 || Math.abs(a.length-b.length)>1)return false
  let i=0
  while(i<a.length && a[i]===b[i])i++
  return a.slice(i+Number(a.length>=b.length))===b.slice(i+Number(b.length>=a.length))
}
function rank(s,q){
  if(!q)return 1
  if(!index.has(s)){
    const name=clean(s.name)
    const author=clean(artist(s))
    const alias=author==='charlie brown jr'?'cbjr cb jr':''
    const lyrics=(s.completa || s).sections.flatMap(part=>part.lines).join(' ').replace(/\[[^\]]+\]/g,'')
    index.set(s,{name,meta:[name,author,alias,clean(s.version || '')].join(' '),lyrics:clean(lyrics)})
  }
  const {name,meta,lyrics}=index.get(s)
  if(name===q)return 5
  if(name.startsWith(q))return 4
  if(q.split(' ').every(word=>meta.includes(word)))return 3
  if(meta.replaceAll(' ','').includes(q.replaceAll(' ','')))return 2
  if(q.length>=3 && lyrics.includes(q))return 1
  return q.split(' ').every(word=>meta.includes(word) || meta.split(' ').some(part=>similar(word,part))) ? 0.5 : 0
}
function node(tag,text,cls){
  const el=document.createElement(tag)
  el.textContent=text
  if(cls)el.className=cls
  return el
}
function save(key,value){
  try{localStorage.setItem(key,JSON.stringify(value))}catch{}
}

export function createLibrary(songs,read,choose){
  const dialog=$('#library'),input=$('#query'),list=$('#results')
  const favorites=new Set(read('cifras:favorites',[]))
  let recent=read('cifras:recent',[])
  let filter='all',byArtist='',active,buttons
  function record(s){
    recent=[id(s),...recent.filter(key=>key!==id(s))].slice(0,30)
    save('cifras:recent',recent)
  }
  function addSong(s){
    const row=node('div','','track')
    const open=node('button','','trackName')
    const name=node('b',s.name)
    name.append(node('small',[artist(s),s.version].filter(Boolean).join(' · ')))
    open.append(name,node('span',s.key || '','trackKey'))
    open.onclick=()=>{
      dialog.close()
      record(s)
      choose(s)
    }
    const star=node('button','','star')
    function update(){
      const marked=favorites.has(id(s))
      star.textContent=marked?'★':'☆'
      star.ariaPressed=String(marked)
      star.ariaLabel=(marked?'Remover dos favoritos · ':'Favoritar · ')+s.name
    }
    star.onclick=()=>{
      if(favorites.has(id(s)))favorites.delete(id(s))
      else favorites.add(id(s))
      save('cifras:favorites',[...favorites])
      if(filter==='stars')render()
      else update()
      if(matchMedia('(pointer:fine)').matches)input.focus()
    }
    update()
    row.append(open,star)
    list.append(row)
  }
  function highlight(i){
    buttons[active]?.classList.remove('selected')
    active=i
    buttons[i]?.classList.add('selected')
    if(buttons[i])input.setAttribute('aria-activedescendant',buttons[i].id)
    else input.removeAttribute('aria-activedescendant')
  }
  function render(){
    const q=clean(input.value)
    for(const tab of $('#filters').children)tab.ariaPressed=String(tab.value===filter)
    list.replaceChildren()
    if(filter==='artists'){
      const counts=new Map()
      for(const s of songs)counts.set(artist(s),(counts.get(artist(s)) || 0)+1)
      for(const [name,n] of [...counts].sort(([a],[b])=>a.localeCompare(b,'pt-BR'))){
        if(!clean(name).includes(q) && !(name==='Charlie Brown Jr.' && 'cbjr'.includes(q)))continue
        const button=node('button',name,'trackName artist')
        button.append(node('small',n+(n===1?' música':' músicas')))
        button.onclick=()=>show('all',name)
        list.append(button)
      }
    }else{
      const history=recent.map(key=>songs.find(s=>id(s)===key)).filter(Boolean)
      let data=songs
      if(byArtist)data=songs.filter(s=>artist(s)===byArtist)
      if(filter==='recent')data=history
      if(filter==='stars')data=songs.filter(s=>favorites.has(id(s)))
      const ranked=data.map(s=>({s,score:rank(s,q)})).filter(r=>r.score)
      if(filter!=='recent')ranked.sort((a,b)=>b.score-a.score || a.s.name.localeCompare(b.s.name,'pt-BR'))
      const top=filter==='all' && !q?history.slice(0,3):[]
      if(top.length){
        list.append(node('h4','Tocadas recentemente'))
        top.forEach(addSong)
      }
      if(ranked.length>top.length)list.append(node('h4',q?'Resultados · '+ranked.length:top.length?'Outras músicas':'Músicas · '+ranked.length))
      for(const {s} of ranked)if(!top.includes(s))addSong(s)
    }
    buttons=[...list.querySelectorAll('.trackName')]
    if(!buttons.length)list.append(node('p',q?'Nenhum resultado. Tente outro termo.':filter==='stars'?'Use a estrela ao lado da música para favoritar.':'As músicas que você abrir aparecerão aqui.','empty'))
    buttons.forEach((btn,i)=>btn.id='choice-'+i)
    highlight(0)
    list.scrollTop=0
  }
  function show(tab,value=''){
    filter=tab
    byArtist=value
    input.value=value
    render()
    if(matchMedia('(pointer:fine)').matches)input.focus()
  }
  for(const tab of $('#filters').children)tab.onclick=()=>show(tab.value)
  input.oninput=()=>{byArtist='';render()}
  input.onkeydown=e=>{
    if(e.isComposing)return
    if(e.key==='Escape'){e.preventDefault();dialog.close()}
    if(!buttons.length)return
    if(e.key==='Enter'){e.preventDefault();buttons[active].click()}
    if(['ArrowUp','ArrowDown'].includes(e.key)){
      e.preventDefault()
      highlight((active+(e.key==='ArrowUp'?-1:1)+buttons.length)%buttons.length)
      buttons[active].scrollIntoView({block:'nearest'})
    }
  }
  $('#closeLib').onclick=()=>dialog.close()
  return {record,open(){
    $('#total').textContent=songs.length+' músicas'
    dialog.showModal()
    show('all')
  }}
}
