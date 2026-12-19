import {artist,clean,id,rank,profile,overlap,sequence} from './luau.js'
import {isChord} from './parser.js'

const $=selector=>document.querySelector(selector)
const locales=(a,b)=>a.localeCompare(b,'pt-BR')
function node(tag,text='',cls=''){
  const el=document.createElement(tag)
  el.textContent=text
  el.className=cls
  return el
}
function button(label,fn,cls='',description=''){
  const btn=node('button',label,cls)
  btn.type='button'
  btn.onclick=fn
  if(description)btn.title=btn.ariaLabel=description
  return btn
}
function select(label,options){
  const el=node('select')
  el.ariaLabel=label
  for(const [value,text] of options)el.add(new Option(text,value))
  return el
}
const moods=['Todo mundo canta','Acústico e tranquilo','Reggae e praia','Rock nacional','Nostalgia dos anos 90 e 2000','Românticas']
const options=values=>values.map(v=>[v,v])
const unique=values=>[...new Set(values.filter(Boolean))].sort(locales)
const reads=(read,key)=>{
  const data=read('cifras:'+key,[])
  return Array.isArray(data)?data:[]
}

// Anotações de quem escreveu a cifra, que não ajudam a lembrar da letra.
const remark=/\|-|~|^\W*(?:intr(?:o|odução)?\b|(?:base )?riff?\b|solo\b|dedilhado\b|guitarra \d|violão \d|(?:repete )?parte \d|passagem \d|\dª parte|no acorde|refrão \()/i
const sung=line=>{
  const tokens=line.split(' ')
  return /\p{L}/u.test(line) && !remark.test(line) && tokens.filter(t=>isChord(t.replace(/^\(|[),]+$/g,''))).length<=tokens.length/2 && !tokens.every(isChord)
}
// O começo e o refrão bastam para lembrar que música é.
export function excerpt(song){
  const parts=(song.completa || song).sections.filter(part=>!part.sourceNote).map(part=>({
    chorus:/refr[ãa]o|chorus/i.test(part.title) && !/pr[ée]/i.test(part.title),
    lines:part.lines.map(line=>line.replace(/\[[^\]]+\]/g,'').replace(/\s+/g,' ').trim())
      .filter(sung)
  })).filter(part=>part.lines.length)
  const chorus=parts.find(part=>part.chorus)
  const opening=parts.filter(part=>!part.chorus).flatMap(part=>part.lines)
  return {opening:opening.slice(0,chorus?4:8),chorus:chorus?.lines.slice(0,4) || []}
}

export function createLibrary(songs,read,choose,{current,toast,refresh,prepared}){
  const dialog=$('#library'),input=$('#query'),list=$('#results')
  const favorites=new Set(reads(read,'favorites'))
  const savedTags=read('cifras:tags',{})
  const tags=savedTags && typeof savedTags==='object' && !Array.isArray(savedTags)?savedTags:{}
  const sets=reads(read,'sets').filter(set=>set && typeof set.name==='string' && Array.isArray(set.ids))
  let queue=[...new Set(reads(read,'queue'))], recent=reads(read,'recent')
  let filter='all',byArtist='',active,buttons,profiles=new Map()
  const find=key=>songs.find(s=>id(s)===key)
  const peek=()=>find(queue[0]) || null
  function save(key,value){
    try{localStorage.setItem('cifras:'+key,JSON.stringify(value))}
    catch{toast('Sem espaço para salvar neste navegador.')}
  }
  function record(s){
    recent=[id(s),...recent.filter(key=>key!==id(s))].slice(0,30)
    save('recent',recent)
    if(queue.includes(id(s)))updateQueue(queue.filter(key=>key!==id(s)))
  }
  function play(s){
    dialog.close()
    record(s)
    choose(s)
  }
  function next(){
    if(!peek())return false
    play(peek())
    return true
  }
  function get(s){
    const key=id(s)
    if(!profiles.has(key)){
      const data=profile(prepared(s))
      const {mood,style,energy}=tags[key] || {}
      profiles.set(key,Object.assign(data,{mood,style,energy,favorite:favorites.has(key),
        recent:recent.includes(key),status:read('cifras:practice:'+key,{}).status}))
    }
    return profiles.get(key)
  }
  const queueTab=button('Fila',()=>show('queue'))
  queueTab.value='queue'
  $('#filters').append(queueTab)
  const filters=node('div','','libFilters')
  filters.hidden=true
  const filterBtn=button('Filtros',()=>{
    filters.hidden=!filters.hidden
    filterBtn.ariaExpanded=String(!filters.hidden)
  })
  $('.searchBox').append(filterBtn)
  $('#filters').after(filters)
  const criteria={}
  function setupFilters(){
    filters.replaceChildren()
    const columns={
      key:['Tom',...options(unique(songs.map(s=>get(s).key)))],
      difficulty:['Dificuldade',['easy','Fácil'],['mid','Intermediária'],['hard','Avançada']],
      count:['Acordes',['4','Até 4'],['6','Até 6'],['9','Até 9']],
      barre:['Pestana',['yes','Com pestana'],['no','Sem pestana']],
      capo:['Capotraste',['yes','Com capo'],['no','Sem capo']],
      status:['Ensaio',['study','Em estudo'],['learned','Aprendidas']],
      style:['Estilo',...options(unique(Object.values(tags).map(t=>t?.style).filter(s=>typeof s==='string')))],
      mood:['Clima',...options(moods)]
    }
    for(const [key,[label,...choices]] of Object.entries(columns)){
      const field=select(label,[['',label],...choices])
      field.value=criteria[key] || ''
      field.onchange=()=>{
        criteria[key]=field.value
        render()
      }
      filters.append(field)
    }
    filters.append(button('Limpar filtros',()=>{clear();render()}))
    filters.append(node('small','Dificuldade estimada pelas posições sugeridas e quantidade de acordes. Estilo e clima são marcações pessoais no Luau.'))
  }
  function clear(){
    for(const key in criteria)delete criteria[key]
    for(const field of filters.querySelectorAll('select'))field.selectedIndex=0
  }
  function matches(s){
    const p=get(s)
    return Object.entries(criteria).every(([key,value])=>!value || (
      key==='count'?p.count>0 && p.count<=Number(value):
      key==='capo'?(p.capo?'yes':'no')===value:p[key]===value))
  }
  function updateQueue(keys){
    queue=[...new Set(keys)]
    queueTab.textContent=queue.length?'Fila '+queue.length:'Fila'
    save('queue',queue)
    refresh()
  }
  function enqueue(keys){
    updateQueue([...queue,...keys.filter(key=>key!==id(current()))])
  }

  function addSong(s,suffix=''){
    const row=node('div','','track')
    const open=button('',()=>play(s),'trackName')
    open.dataset.key=id(s)
    const name=node('b',s.name)
    const data=get(s)
    name.append(node('small',[artist(s),s.version,data.count && data.count+' ac.',data.capo && 'capo '+data.capo].filter(Boolean).join(' · ')))
    open.append(name,node('span',data.key || '','trackKey'))
    if(suffix){
      const passage=node('small','','passage')
      for(const chord of suffix)passage.append(node('span',chord))
      name.append(passage)
    }
    row.append(open)
    list.append(row)
    return row
  }
  function result(s){
    const row=addSong(s)
    const star=button('',()=>{
      if(favorites.has(id(s)))favorites.delete(id(s))
      else favorites.add(id(s))
      profiles.delete(id(s))
      save('favorites',[...favorites])
      if(filter==='stars')render(true)
      else update()
    },'star')
    const add=button('',()=>{
      if(queue.includes(id(s)))updateQueue(queue.filter(key=>key!==id(s)))
      else enqueue([id(s)])
      update()
    },'addQueue')
    function update(){
      const marked=favorites.has(id(s))
      star.textContent=marked?'★':'☆'
      star.ariaPressed=String(marked)
      star.title=star.ariaLabel=(marked?'Remover dos favoritos · ':'Favoritar · ')+s.name
      const queued=queue.includes(id(s))
      add.disabled=id(s)===id(current())
      add.textContent=add.disabled?'♪':queued?'✓':'＋'
      add.ariaPressed=String(queued)
      add.title=add.ariaLabel=(add.disabled?'Tocando · ':queued?'Remover da fila · ':'Adicionar à fila · ')+s.name
    }
    update()
    row.append(star,add)
  }

  const setName=node('input'),include=node('input')
  setName.placeholder='Nome do repertório'
  setName.ariaLabel=setName.placeholder
  setName.maxLength=60
  setName.oninput=()=>setName.setCustomValidity('')
  include.type='checkbox'
  const mode=select('Clima da noite',[
    ['mix','Mistura da casa'],['easy','Só as fáceis'],['favorites','Favoritas'],['random','Surpreenda-me'],
    ['similar','Progressões parecidas'],['medley','Medley · mesma passagem'],...options(moods)
  ])
  function configure(){
    const key=id(current()),data=tags[key] || {}
    const form=node('dialog','','tagEditor')
    form.ariaLabel='Personalizar música'
    const fields={mood:select('Clima',[['','Sem marcação'],...options(moods)]),
      style:node('input'),alias:node('input'),
      energy:select('Energia',[['','Sem marcação'],['1','Tranquila'],['2','Moderada'],['3','Animada']])}
    form.append(node('h2',current().name))
    for(const [key,label] of Object.entries({mood:'Clima',style:'Estilo musical',energy:'Energia',alias:'Apelidos para busca'})){
      const wrap=node('label',label)
      fields[key].value=data[key] || ''
      if(fields[key].tagName==='INPUT')fields[key].maxLength=80
      wrap.append(fields[key])
      form.append(wrap)
    }
    const actions=node('div','','actions')
    actions.append(button('Cancelar',()=>form.close()),button('Salvar',()=>{
      tags[key]=Object.fromEntries(Object.entries(fields).map(([k,f])=>[k,f.value.trim()]))
      save('tags',tags)
      profiles.delete(key)
      form.close()
      setupFilters()
      render(true)
    },'primary'))
    form.append(actions)
    document.body.append(form)
    form.onclose=()=>form.remove()
    form.showModal()
  }

  function luau(){
    const now=current()
    const start=profile(now)
    start.energy=tags[id(now)]?.energy
    const bar=node('div','','luauTools')
    bar.append(button('Adicionar músicas',()=>show('all')),button('Marcar clima e estilo',configure))
    list.append(node('h4','Tocando · '+now.name),bar)
    if(queue.length){
      const controls=node('div','','luauTools')
      const go=button('Tocar próxima',next,'primary')
      go.disabled=!peek()
      controls.append(go,button('Pular',()=>{updateQueue(queue.slice(1));render()}))
      list.append(controls)
      queue.forEach((key,i)=>{
        const s=find(key)
        const previous=i?find(queue[i-1]):now
        const shared=s && previous?overlap(i?get(previous):start,get(s)):[]
        const passage=shared.length?shared:s && get(s).chords.slice(0,4)
        const row=s?addSong(s,passage):node('div','Indisponível · '+key,'track missing')
        if(!s)list.append(row)
        else if(shared.length)row.querySelector('.passage').prepend(node('span','Medley ·'))
        const move=delta=>{
          const target=i+delta
          ;[queue[target],queue[i]]=[queue[i],queue[target]]
          updateQueue(queue)
          render(true)
        }
        const up=button('↑',()=>move(-1),'', 'Subir · '+(s?.name || key))
        const down=button('↓',()=>move(1),'', 'Descer · '+(s?.name || key))
        up.disabled=i===0
        down.disabled=i===queue.length-1
        row.append(up,down,button('×',()=>{
          updateQueue(queue.filter(k=>k!==key))
          render(true)
        },'','Remover da fila · '+(s?.name || key)))
      })
    }
    const panel=node('div','','luauTools')
    mode.onchange=()=>render(true)
    const connecting=['similar','medley'].includes(mode.value)
    const from=!connecting && peek()?get(find(queue.at(-1)) || peek()):start
    const data=songs.filter(s=>!queue.includes(id(s)) && id(s)!==start.id).map(get)
    const mix=sequence(from,data,mode.value,5)
    list.append(node('h4',connecting?'Combine com '+now.name:'Sugestões para a fila'))
    panel.append(mode)
    if(mix.length && !connecting)panel.append(button('Adicionar '+mix.length,()=>{enqueue(mix.map(t=>t.id));render()}))
    list.append(panel)
    if(mode.value==='similar' && mix.length)list.append(node('small','Uma ou mais trocas de acorde em comum. Toque em “A seguir” para colocar no início da fila.'))
    if(!mix.length)list.append(node('p',moods.includes(mode.value)?'Use “Marcar clima e estilo” nas músicas que combinam com esta noite.':mode.value==='medley'?'Sem outras entradas com os mesmos três ou mais acordes finais, capo e afinação.':'Sem sugestões disponíveis para essa escolha.','empty'))
    if(mode.value==='medley' && mix.length)list.append(node('small','Fim e início em comum. Confira o ritmo antes de emendar.'))
    for(const track of mix){
      const passage=overlap(from,track)
      const row=addSong(find(track.id),passage.length?passage:track.chords.slice(0,4))
      row.append(button(mode.value==='medley'?'Emendar':connecting?'A seguir':'＋',()=>{
        if(connecting)updateQueue([track.id,...queue])
        else enqueue([track.id])
        render(true)
      },'addQueue',(connecting?'Tocar a seguir · ':'Adicionar à fila · ')+find(track.id).name))
    }
    list.append(node('h4','Meus repertórios'))
    if(queue.length){
      const tools=node('div','','luauTools')
      const label=node('label','Incluir a música atual no início','includeCurrent')
      label.prepend(include)
      tools.append(setName,button('Salvar fila',()=>{
        const value=setName.value.trim()
        if(!value || sets.some(s=>clean(s.name)===clean(value))){
          setName.setCustomValidity('Use um nome novo para o repertório.')
          setName.reportValidity()
          return
        }
        sets.push({name:value,ids:include.checked?[id(now),...queue]:[...queue]})
        save('sets',sets)
        setName.value=''
        render(true)
      }))
      list.append(tools,label)
    }
    for(const set of sets){
      const row=node('div','','luauTools')
      row.append(node('span',set.name+' · '+set.ids.length),button('Adicionar à fila',()=>{enqueue(set.ids);render()}),
        button('×',()=>{
          if(!confirm('Excluir o repertório “'+set.name+'”?'))return
          sets.splice(sets.indexOf(set),1)
          save('sets',sets)
          render(true)
        },'','Excluir '+set.name))
      list.append(row)
    }
    if(!queue.length && !sets.length)list.append(node('small','Adicione músicas à fila para salvar um repertório.'))
  }

  // Com o mouse parado sobre uma música, mostre um trecho da letra.
  const peeked=node('div','','lyricPeek')
  peeked.popover='manual'
  dialog.append(peeked)
  let hovered,waiting,shownAt=-Infinity
  function unpeek(){
    clearTimeout(waiting)
    hovered=null
    if(!peeked.matches(':popover-open'))return
    peeked.hidePopover()
    shownAt=performance.now()
  }
  function showLyrics(btn){
    const s=find(btn.dataset.key)
    if(!s || !btn.matches(':hover') || !dialog.open)return
    const {opening,chorus}=excerpt(s)
    peeked.replaceChildren()
    for(const [title,lines] of [['Começo',opening],['Refrão',chorus]]){
      if(!lines.length)continue
      peeked.append(node('small',title),...lines.map(line=>node('p',line)))
    }
    if(!peeked.children.length)peeked.append(node('p','Sem letra nesta cifra.'))
    peeked.showPopover()
    // Ao lado da Biblioteca quando couber. Senão, acima ou abaixo da música.
    const row=btn.parentElement.getBoundingClientRect(),box=dialog.getBoundingClientRect()
    const {width,height}=peeked.getBoundingClientRect(),gap=10
    const beside=box.right+gap+width<=innerWidth-gap
    const below=row.bottom+4+height<=innerHeight-gap
    const top=beside?row.top:below?row.bottom+4:row.top-height-4
    peeked.style.left=(beside?box.right+gap:row.left+gap)+'px'
    peeked.style.top=Math.max(gap,Math.min(top,innerHeight-height-gap))+'px'
  }
  function linger(btn){
    unpeek()
    if(!btn)return
    hovered=btn
    // Depois da primeira, as vizinhas aparecem mais rápido.
    waiting=setTimeout(showLyrics,performance.now()-shownAt<400?200:800,btn)
  }
  list.onpointerover=e=>{
    if(e.pointerType!=='mouse')return
    const btn=e.target.closest('.trackName[data-key]')
    if(btn && btn===hovered)return
    linger(btn)
  }
  list.onpointerleave=unpeek
  // Ao rolar, espere a lista parar de novo.
  list.addEventListener('scroll',()=>linger(hovered),{passive:true})
  dialog.addEventListener('keydown',unpeek)
  dialog.addEventListener('close',unpeek)

  function highlight(i){
    buttons?.[active]?.classList.remove('selected')
    active=i
    buttons[i]?.classList.add('selected')
    if(buttons[i])input.setAttribute('aria-activedescendant',buttons[i].id)
    else input.removeAttribute('aria-activedescendant')
  }
  function render(preserve=false){
    unpeek()
    const scroll=preserve?list.scrollTop:0
    const selected=preserve?buttons?.[active]?.dataset.key:null
    const focused=document.activeElement
    const row=focused.closest('.track')
    const key=row?.querySelector('.trackName')?.dataset.key
    const offset=row && [...row.children].indexOf(focused)
    const q=clean(input.value)
    const count=Object.values(criteria).filter(Boolean).length
    filterBtn.textContent=count?'Filtros · '+count:'Filtros'
    $('#total').textContent=songs.length+' músicas'
    $('#libraryTitle').textContent=filter==='queue'?'Modo Luau':'Biblioteca'
    queueTab.textContent=queue.length?'Fila '+queue.length:'Fila'
    for(const tab of $('#filters').children)tab.ariaPressed=String(tab.value===filter)
    list.replaceChildren()
    if(filter==='queue'){
      luau()
    }else if(filter==='artists'){
      const counts=new Map()
      for(const s of songs.filter(matches))counts.set(artist(s),(counts.get(artist(s)) || 0)+1)
      for(const [name,n] of [...counts].sort(([a],[b])=>locales(a,b))){
        if(!clean(name).includes(q) && !(name==='Charlie Brown Jr.' && 'cbjr'.includes(q)))continue
        const item=button(name,()=>show('all',name),'trackName artist')
        item.append(node('small',n+(n===1?' música':' músicas')))
        list.append(item)
      }
    }else{
      const data=filter==='recent'?recent.map(find).filter(Boolean):songs
      const ranked=data.filter(s=>(!byArtist || artist(s)===byArtist) && (filter!=='stars' || favorites.has(id(s))) && matches(s))
        .map(s=>({s,score:rank(s,q,tags[id(s)])})).filter(r=>r.score)
      const boost=s=>Number(favorites.has(id(s)))+Number(recent.includes(id(s)))
      if(filter!=='recent')ranked.sort((a,b)=>b.score-a.score || (q && boost(b.s)-boost(a.s)) || locales(a.s.name,b.s.name))
      const top=filter==='all' && !q?recent.map(find).filter(s=>s && matches(s)).slice(0,3):[]
      if(top.length){
        list.append(node('h4','Tocadas recentemente'))
        top.forEach(result)
      }
      if(ranked.length>top.length)list.append(node('h4',q?'Resultados · '+ranked.length:top.length?'Outras músicas':'Músicas · '+ranked.length))
      for(const {s} of ranked)if(!top.includes(s))result(s)
    }
    buttons=[...list.querySelectorAll('.trackName')]
    if(filter!=='queue'){
      if(!buttons.length)list.append(node('p',q || count?'Nenhum resultado. Tente outro termo ou filtro.':filter==='stars'?'Use a estrela ao lado da música para favoritar.':'As músicas que você abrir aparecerão aqui.','empty'))
      buttons.forEach((btn,i)=>btn.id='choice-'+i)
      highlight(selected?Math.max(0,buttons.findIndex(b=>b.dataset.key===selected)):0)
    }
    if(preserve){
      const target=key?buttons.find(b=>b.dataset.key===key)?.parentElement.children[offset]:focused
      if(target?.isConnected)target.focus({preventScroll:true})
    }
    list.scrollTop=scroll
  }
  function show(tab,value=''){
    filter=tab
    byArtist=value
    input.value=value
    $('.searchBox').hidden=tab==='queue'
    filters.hidden=true
    filterBtn.ariaExpanded='false'
    render()
    if(tab!=='queue' && matchMedia('(pointer:fine)').matches)input.focus()
  }
  input.oninput=()=>{byArtist='';render()}
  input.onkeydown=e=>{
    if(e.isComposing)return
    if(e.key==='Escape'){e.preventDefault();dialog.close()}
    if(!buttons.length)return
    if(e.key==='Enter'){
      e.preventDefault()
      const btn=buttons[active]
      const add=btn.parentElement.querySelector('.addQueue')
      if(e.shiftKey && add)add.click()
      else btn.click()
    }
    if(['ArrowUp','ArrowDown'].includes(e.key)){
      e.preventDefault()
      highlight((active+(e.key==='ArrowUp'?-1:1)+buttons.length)%buttons.length)
      buttons[active].scrollIntoView({block:'nearest'})
    }
  }
  function open(tab){
    profiles.clear()
    clear()
    setupFilters()
    show(tab)
    dialog.showModal()
  }
  for(const tab of $('#filters').children)tab.onclick=()=>show(tab.value)
  $('#closeLib').onclick=()=>dialog.close()
  $('#luau').onclick=()=>open('queue')
  return {record,open:()=>open('all'),next,peek,refresh(){
    if(!dialog.open)return
    profiles.clear()
    if(!filters.contains(document.activeElement))setupFilters()
    if(list.contains(document.activeElement) && document.activeElement.matches('input'))return
    render(true)
  }}
}
