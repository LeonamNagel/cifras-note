import {artist,clean,id,rank,lyricLine,profile,overlap,sequence,fits,interleave,alike} from './luau.js'
import {styles,stylesOf,moods,moodsOf} from './estilos.js'
import {wasPlayed} from './tocadas.js'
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
  const storedSets=()=>reads(read,'sets').filter(set=>set && typeof set.name==='string' && Array.isArray(set.ids))
  const sets=storedSets()
  // As cifras chegam aos poucos. Até lá, uma lista vazia ainda não quer dizer nada.
  let complete=false
  let queue=[...new Set(reads(read,'queue'))], recent=reads(read,'recent')
  let filter='all',byArtist='',active,buttons,profiles=new Map()
  // No Modo Luau, uma parte por vez: a fila, os repertórios ou as sugestões.
  let part='queue',opened=null,adding=null,cleared=null
  // A lista de sugestões aberta e a ordem de cada uma, que não muda sozinha.
  let idea=null,order=new Map(),played=null
  // Conta como conhecida a favorita, a aprendida ou a já tocada neste login.
  const familiar=(key,data)=>data.favorite || data.status==='learned' ||
    (played??=new Set(reads(read,'history').filter(wasPlayed).map(p=>p.song))).has(key)
  // O sorteio de cada música fica guardado até misturar de novo. Assim a
  // lista não pula quando chega outra cifra ou quando um filtro muda.
  let shuffled=read('cifras:shuffle',false)===true,draw=new Map()
  const luck=s=>{
    if(!draw.has(id(s)))draw.set(id(s),Math.random())
    return draw.get(id(s))
  }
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
  // Reggae e praia e Rock nacional já foram climas. O que foi marcado assim conta como estilo.
  const styled=s=>{
    const {mood,style}=tags[id(s)] || {}
    return [...new Set([...stylesOf(s),style,styles.includes(mood) && mood].filter(v=>v && typeof v==='string'))]
  }
  const mooded=s=>[...new Set([...moodsOf(s),tags[id(s)]?.mood].filter(m=>moods.includes(m)))]
  function get(s){
    const key=id(s)
    if(!profiles.has(key)){
      const data=profile(prepared(s))
      const {mood,style,energy}=tags[key] || {}
      profiles.set(key,Object.assign(data,{mood,style,energy,favorite:favorites.has(key),
        recent:recent.includes(key),status:read('cifras:practice:'+key,{}).status,
        styles:styled(s),moods:mooded(s)}))
      data.known=familiar(key,data)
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
  const banner=node('div','','addingTo')
  banner.hidden=true
  $('.searchBox').before(banner)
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
      style:['Estilo',...options(unique(songs.flatMap(s=>get(s).styles)))],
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
    filters.append(node('small','Dificuldade estimada pelas posições sugeridas e quantidade de acordes. Estilo e clima já vêm sugeridos e somam com o que você marcar.'))
  }
  function clear(){
    for(const key in criteria)delete criteria[key]
    for(const field of filters.querySelectorAll('select'))field.selectedIndex=0
  }
  function matches(s){
    const p=get(s)
    return Object.entries(criteria).every(([key,value])=>!value || (
      key==='count'?p.count>0 && p.count<=Number(value):
      key==='capo'?(p.capo?'yes':'no')===value:
      key==='style'?p.styles.includes(value):
      key==='mood'?p.moods.includes(value):p[key]===value))
  }
  function updateQueue(keys){
    queue=[...new Set(keys)]
    if(queue.length)cleared=null
    queueTab.textContent=queue.length?'Fila '+queue.length:'Fila'
    save('queue',queue)
    refresh()
  }
  function enqueue(keys){
    updateQueue([...queue,...keys.filter(key=>key!==id(current()))])
  }

  function toggle(set,key){
    set.ids=set.ids.includes(key)?set.ids.filter(k=>k!==key):[...set.ids,key]
    save('sets',sets)
  }
  function addSong(s,suffix='',choose=()=>play(s)){
    const row=node('div','','track')
    const open=button('',choose,'trackName')
    open.dataset.key=id(s)
    const name=node('b',s.name)
    const data=get(s)
    name.append(node('small',[artist(s),s.version,data.count && data.count+' ac.',data.capo && 'capo '+data.capo].filter(Boolean).join(' · ')))
    open.append(name,node('span',data.key?'Tom '+data.key:'','trackKey'))
    // Um texto é o verso achado pela busca. Uma lista são os acordes em comum.
    if(suffix && typeof suffix==='string')name.append(node('small','“'+suffix+'”','lyricHit'))
    else if(suffix?.length){
      const passage=node('small','','passage')
      for(const chord of suffix)passage.append(node('span',chord))
      name.append(passage)
    }
    row.append(open)
    list.append(row)
    return row
  }
  function favor(s){
    const marked=favorites.has(id(s))
    // Outra aba ou outro aparelho pode ter marcado mais: some, sem apagar.
    reads(read,'favorites').forEach(key=>favorites.add(key))
    if(marked)favorites.delete(id(s))
    else favorites.add(id(s))
    profiles.delete(id(s))
    save('favorites',[...favorites])
    refresh()
    return !marked
  }
  // Com next, o ＋ põe a música no começo da fila, logo depois da atual.
  function result(s,passage='',next=false){
    const pick=()=>{
      toggle(adding,id(s))
      update()
    }
    // Montando um repertório, o toque na música escolhe em vez de abrir.
    const row=adding?addSong(s,'',pick):addSong(s,passage)
    const star=button('',()=>{
      favor(s)
      if(filter==='stars')render(true)
      else update()
    },'star')
    const add=button('',()=>{
      if(adding)return pick()
      // Um aviso curto em cada toque: outro toque no ✓ desfaz.
      if(queue.includes(id(s))){
        updateQueue(queue.filter(key=>key!==id(s)))
        toast(s.name+' saiu da fila.')
      }else{
        if(next)updateQueue([id(s),...queue])
        else enqueue([id(s)])
        toast(s.name+' entrou na fila'+(queue.length>1?', na '+(queue.indexOf(id(s))+1)+'ª posição.':'.'))
      }
      update()
    },'addQueue')
    function update(){
      const marked=favorites.has(id(s))
      star.textContent=marked?'★':'☆'
      star.ariaPressed=String(marked)
      star.title=star.ariaLabel=(marked?'Remover dos favoritos · ':'Favoritar · ')+s.name
      if(adding){
        const inside=adding.ids.includes(id(s))
        add.textContent=inside?'✓':'＋'
        add.ariaPressed=String(inside)
        add.title=add.ariaLabel=(inside?'Tirar de “':'Pôr em “')+adding.name+'” · '+s.name
        announce()
        return
      }
      const queued=queue.includes(id(s))
      add.disabled=id(s)===id(current())
      add.textContent=add.disabled?'♪':queued?'✓':'＋'
      add.ariaPressed=String(queued)
      add.title=add.ariaLabel=(add.disabled?'Tocando · ':queued?'Remover da fila · ':next?'Tocar a seguir · ':'Adicionar à fila · ')+s.name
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
  function configure(){
    const key=id(current()),data=tags[key] || {}
    const form=node('dialog','','tagEditor')
    form.ariaLabel='Personalizar música'
    const fields={mood:select('Clima',[['','Sem marcação'],...options(moods)]),
      style:node('input'),alias:node('input'),
      energy:select('Energia',[['','Sem marcação'],['1','Tranquila'],['2','Moderada'],['3','Animada']])}
    form.append(node('h2',current().name))
    const given=[...stylesOf(current()),...moodsOf(current())]
    if(given.length)form.append(node('small','O app já põe em: '+given.join(', ')+'. O que você marcar aqui soma.'))
    for(const [key,label] of Object.entries({mood:'Clima',style:'Estilo musical',energy:'Energia',alias:'Apelidos para busca'})){
      const wrap=node('label',label)
      fields[key].value=data[key] || ''
      if(fields[key].tagName==='INPUT')fields[key].maxLength=80
      wrap.append(fields[key])
      form.append(wrap)
    }
    if(!fields.style.value && styles.includes(data.mood))fields.style.value=data.mood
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

  function announce(){
    banner.hidden=!adding
    if(!adding)return
    banner.firstChild.textContent='Escolha as músicas de “'+adding.name+'” · '+adding.ids.length
  }
  banner.append(node('span'),button('Pronto',()=>{
    opened=adding
    luauPart('sets')
  },'primary'))
  function luauPart(name){
    part=name
    show('queue')
  }
  // Uma lista em que dá para mudar a ordem e tirar músicas.
  function ordered(keys,change,from,start){
    keys.forEach((key,i)=>{
      const s=find(key),name=s?.name || key
      const previous=i?find(keys[i-1]):null
      const shared=s?overlap(i?previous && get(previous):start,get(s)):[]
      const passage=shared.length?shared:s && get(s).chords.slice(0,4)
      const row=s?addSong(s,passage):node('div','Indisponível · '+key,'track missing')
      if(!s)list.append(row)
      else if(shared.length)row.querySelector('.passage').prepend(node('span','Medley ·'))
      const move=delta=>{
        const next=[...keys]
        ;[next[i+delta],next[i]]=[next[i],next[i+delta]]
        change(next)
        render(true)
      }
      const up=button('↑',()=>move(-1),'', 'Subir · '+name)
      const down=button('↓',()=>move(1),'', 'Descer · '+name)
      up.disabled=i===0
      down.disabled=i===keys.length-1
      row.append(up,down,button('×',()=>{
        change(keys.filter(k=>k!==key))
        render(true)
      },'','Tirar '+from+' · '+name))
    })
  }
  function luau(){
    const now=current()
    const start=profile(now)
    start.energy=tags[id(now)]?.energy
    const parts=node('div','','parts')
    for(const [name,label] of [['queue','Na fila · '+queue.length],['sets','Repertórios · '+sets.length],['ideas','Sugestões']]){
      const tab=button(label,()=>{opened=idea=null;luauPart(name)})
      tab.ariaPressed=String(part===name)
      parts.append(tab)
    }
    list.append(parts)
    if(part==='sets')opened?openedSet(opened):allSets(now)
    else if(part==='ideas')idea?openedIdea(now,start):allIdeas(now,start)
    else upNext(now,start)
  }
  function upNext(now,start){
    list.append(node('h4','Tocando · '+now.name))
    const controls=node('div','','luauTools')
    if(queue.length){
      const go=button('Tocar próxima',next,'primary')
      go.disabled=!peek()
      controls.append(go,button('Pular',()=>{updateQueue(queue.slice(1));render()}))
    }
    controls.append(button('Adicionar músicas',()=>show('all')))
    if(queue.length)controls.append(button('Limpar fila',()=>{
      const all=queue
      updateQueue([])
      cleared=all
      render()
    }))
    list.append(controls)
    if(cleared){
      const undo=node('div','','luauTools undo')
      undo.append(node('span','Fila vazia. '+cleared.length+(cleared.length===1?' música saiu.':' músicas saíram.')),
        button('Desfazer',()=>{updateQueue(cleared.filter(key=>key!==id(current())));cleared=null;render()}))
      list.append(undo)
    }else if(!queue.length)list.append(node('p','A fila é o que toca a seguir. Cada música sai dela ao ser aberta.','empty'))
    ordered(queue,updateQueue,'da fila',start)
  }
  function allSets(now){
    list.append(node('small','Listas com nome, para usar outro dia. Toque em uma para ver e mudar as músicas.'))
    for(const set of sets){
      const row=node('div','','track')
      const open=button('',()=>{opened=set;render()},'trackName')
      const name=node('b',set.name)
      name.append(node('small',set.ids.length+(set.ids.length===1?' música':' músicas')))
      open.append(name)
      const put=button('Pôr na fila',()=>{enqueue(set.ids);luauPart('queue')},'addQueue','Pôr na fila · '+set.name)
      put.disabled=!set.ids.length
      row.append(open,put)
      list.append(row)
    }
    list.append(node('h4','Novo repertório'))
    const create=(ids,then)=>{
      const value=setName.value.trim()
      if(!value || sets.some(s=>clean(s.name)===clean(value))){
        setName.setCustomValidity('Use um nome novo para o repertório.')
        setName.reportValidity()
        return
      }
      const set={name:value,ids}
      sets.push(set)
      save('sets',sets)
      setName.value=''
      then(set)
    }
    const tools=node('div','','luauTools')
    tools.append(setName,button('Escolher músicas',()=>create([],pickFor)))
    if(queue.length)tools.append(button('Salvar a fila',()=>create([...new Set(include.checked?[id(now),...queue]:queue)],set=>{opened=set;render()})))
    list.append(tools)
    if(queue.length){
      const label=node('label','Ao salvar a fila, incluir a música atual no início','includeCurrent')
      label.prepend(include)
      list.append(label)
    }
  }
  function pickFor(set){
    adding=set
    show('all')
  }
  function openedSet(set){
    list.append(node('h4',set.name+' · '+set.ids.length))
    const tools=node('div','','luauTools')
    const put=button('Pôr na fila',()=>{enqueue(set.ids);luauPart('queue')},'primary')
    put.disabled=!set.ids.length
    tools.append(button('← Voltar',()=>{opened=null;render()}),put,button('Adicionar músicas',()=>pickFor(set)),
      button('Excluir',()=>{
        if(!confirm('Excluir o repertório “'+set.name+'”?'))return
        sets.splice(sets.indexOf(set),1)
        save('sets',sets)
        opened=null
        render()
      },'','Excluir o repertório '+set.name))
    list.append(tools)
    if(!set.ids.length)list.append(node('p','Nenhuma música ainda.','empty'))
    ordered(set.ids,keys=>{set.ids=keys;save('sets',sets)},'do repertório')
  }
  // As músicas de cada lista. A mistura é uma seleção, as outras vêm inteiras.
  const connecting=name=>name==='similar' || name==='medley'
  function tracksFor(name,start){
    const data=songs.map(get).filter(t=>t.id!==start.id)
    if(name==='similar')return alike(start,data).map(r=>r.track)
    return name==='mix'?data:data.filter(t=>fits(t,name,start))
  }
  function allIdeas(now,start){
    const extra=unique(songs.flatMap(s=>get(s).styles)).filter(name=>!styles.includes(name))
    const groups=[
      ['Combinar com '+now.name,[['similar','Progressões parecidas'],['medley','Medley, mesma passagem']]],
      ['Para a roda',[['mix','Mistura da casa'],...options(moods),['easy','Só as fáceis'],['known','As que eu já toco'],['favorites','Favoritas']]],
      ['Por estilo',options([...styles,...extra])]
    ]
    for(const [title,lists] of groups){
      const rows=[]
      for(const [name,label] of lists){
        const tracks=tracksFor(name,start)
        // Uma lista sem nada não ajuda ninguém.
        if(!tracks.length)continue
        const count=new Map()
        for(const t of tracks)count.set(t.artist,(count.get(t.artist) || 0)+1)
        const top=[...count].sort((a,b)=>b[1]-a[1]).slice(0,3).map(([artist])=>artist)
        const row=node('div','','track')
        const open=button('',()=>{idea={name,label,song:start.id};render()},'trackName')
        const text=node('b',label)
        text.append(node('small',name==='similar'?'Mesma sequência de acordes, em qualquer tom':
          name==='medley'?'O fim desta é o começo da outra':name==='mix'?'Um pouco de tudo, pronta para tocar':top.join(', ')))
        open.append(text,node('span',name==='mix'?'30':String(tracks.length),'trackKey'))
        row.append(open)
        rows.push(row)
      }
      if(rows.length)list.append(node('h4',title),...rows)
    }
    const tools=node('div','','luauTools')
    tools.append(button('Marcar clima e estilo de '+now.name,configure))
    list.append(tools)
  }
  function openedIdea(now,start){
    const {name,label}=idea,link=connecting(name)
    // Quem abriu outra música vê o que combina com ela.
    if(idea.song!==start.id){order.delete(name);idea.song=start.id}
    const tracks=new Map(tracksFor(name,start).map(t=>[t.id,t]))
    if(!order.has(name))order.set(name,(name==='mix'?sequence(start,[...tracks.values()],'mix',30):
      link?[...tracks.values()]:interleave([...tracks.values()],start)).map(t=>t.id))
    const keys=order.get(name).filter(key=>tracks.has(key))
    // O que entrou depois, como uma cifra que acabou de carregar, vai para o fim.
    if(name!=='mix')keys.push(...[...tracks.keys()].filter(key=>!keys.includes(key)))
    list.append(node('h4',label+' · '+keys.length))
    const tools=node('div','','luauTools')
    const some=link?keys.slice(0,8):keys
    const put=button(link && keys.length>8?'Pôr as 8 primeiras na fila':'Pôr todas na fila',()=>{enqueue(some);luauPart('queue')},'primary')
    put.disabled=!keys.length
    tools.append(button('← Voltar',()=>{idea=null;render()}),put)
    if(!link)tools.append(button('Misturar',()=>{
      order.set(name,(name==='mix'?sequence(null,[...tracks.values()],'random',30):interleave([...tracks.values()])).map(t=>t.id))
      render()
    }))
    if(keys.length)tools.append(button('Salvar como repertório',()=>{
      const title=link?label+' · '+now.name:label
      let free=title
      for(let n=2;sets.some(s=>clean(s.name)===clean(free));n++)free=title+' '+n
      opened={name:free,ids:[...keys]}
      sets.push(opened)
      save('sets',sets)
      idea=null
      luauPart('sets')
    }))
    list.append(tools)
    if(name==='similar'){
      const found=alike(start,[...tracks.values()])
      for(const [title,group] of [['Mesma sequência, já no mesmo tom','ready'],
        ['Mesma sequência, em outro tom ou capo','moved'],['Passagens em comum','passage']]){
        const part=found.filter(r=>r.group===group)
        if(part.length)list.append(node('h4',title+' · '+part.length))
        for(const {track,names} of part)result(find(track.id),names,true)
      }
    }else for(const key of keys)result(find(key),name==='medley'?overlap(start,tracks.get(key)):'',link)
    if(name==='medley')list.append(node('small','Confira o ritmo antes de emendar.'))
  }
  // Misturar de novo sorteia outra ordem. A escolha fica para a próxima vez.
  function mixing(title){
    const bar=node('div','','luauTools sorting')
    const set=on=>{
      shuffled=on
      draw.clear()
      save('shuffle',on)
      render()
      list.querySelector('.sorting button')?.focus({preventScroll:true})
    }
    bar.append(node('h4',title),button(shuffled?'Misturar de novo':'Misturar',()=>set(true)))
    if(shuffled)bar.append(button('A a Z',()=>set(false),'','A a Z, voltar à ordem alfabética'))
    list.append(bar)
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
    $('#total').textContent=complete?songs.length+' músicas':'Carregando músicas…'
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
      const sortable=filter!=='recent' && (!q || !!byArtist)
      const random=shuffled && sortable
      if(random)ranked.sort((a,b)=>luck(a.s)-luck(b.s))
      else if(filter!=='recent')ranked.sort((a,b)=>b.score-a.score || (q && boost(b.s)-boost(a.s)) || locales(a.s.name,b.s.name))
      const top=filter==='all' && !q && !random?recent.map(find).filter(s=>s && matches(s)).slice(0,3):[]
      if(sortable && ranked.length>1)mixing('Músicas · '+ranked.length)
      if(top.length){
        list.append(node('h4','Tocadas recentemente'))
        for(const s of top)result(s)
      }
      if(ranked.length>top.length && (top.length || !sortable || ranked.length===1))list.append(node('h4',top.length?'Outras músicas':(q?'Resultados · ':'Músicas · ')+ranked.length))
      // Achada pela letra, a música mostra o verso que tem o que foi buscado.
      for(const {s,score} of ranked)if(!top.includes(s))result(s,q && [6,4,2].includes(score)?lyricLine(s,q):'')
    }
    buttons=[...list.querySelectorAll('.trackName')]
    if(filter!=='queue'){
      if(!buttons.length)list.append(node('p',!complete?'Carregando músicas…':q || count?'Nenhum resultado. Tente outro termo ou filtro.':filter==='stars'?'Use a estrela ao lado da música para favoritar.':'As músicas que você abrir aparecerão aqui.','empty'))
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
    if(tab==='queue')adding=null
    announce()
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
    // Com algo digitado, o primeiro Esc só limpa a busca.
    if(e.key==='Escape'){
      e.preventDefault()
      if(input.value){input.value='';byArtist='';render()}
      else dialog.close()
      return
    }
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
  function open(tab,prepare){
    played=null
    order.clear()
    idea=null
    profiles.clear()
    clear()
    setupFilters()
    part='queue'
    opened=adding=null
    prepare?.()
    show(tab)
    // No toque, o teclado cobriria a lista antes de alguém pedir a busca.
    input.autofocus=matchMedia('(pointer:fine)').matches
    dialog.showModal()
  }
  // Ajustes que chegaram da nuvem ou de outra aba com o app já aberto. Sem
  // reler, a próxima mudança daqui gravaria a lista antiga por cima.
  function reload(){
    favorites.clear()
    reads(read,'favorites').forEach(key=>favorites.add(key))
    queue=[...new Set(reads(read,'queue'))]
    recent=reads(read,'recent')
    sets.splice(0,sets.length,...storedSets())
    const same=set=>set && (sets.find(x=>x.name===set.name) || null)
    opened=same(opened)
    adding=same(adding)
    profiles.clear()
    if(dialog.open)render(true)
    refresh()
  }
  addEventListener('cifras:chegou',reload)
  addEventListener('storage',e=>{if(['favorites','queue','recent','sets'].some(key=>e.key==='cifras:'+key))reload()})
  for(const tab of $('#filters').children)tab.onclick=()=>tab===queueTab?luauPart('queue'):show(tab.value)
  $('#closeLib').onclick=()=>dialog.close()
  $('#luau').onclick=()=>open('queue')
  // O que a tela de início mostra e abre.
  const status=key=>({favorite:favorites.has(key),status:read('cifras:practice:'+key,{}).status})
  return {record,favor,favorite:s=>favorites.has(id(s)),open:()=>open('all'),next,peek,play,
    queue:()=>queue,recent:()=>recent,sets:()=>sets,stylesOf:styled,moodsOf:mooded,
    known:key=>familiar(key,status(key)),fresh(){played=null},
    openIdea:(name,label=name)=>open('queue',()=>{part='ideas';idea={name,label,song:id(current())}}),
    // Sem repertório escolhido, quem abriu quer montar um: o nome já espera.
    openSet(set=null){
      open('queue',()=>{part='sets';opened=set})
      if(!set && setName.isConnected)setName.focus()
    },
    refresh(done=false){
    complete||=done
    if(!dialog.open)return
    profiles.clear()
    if(!filters.contains(document.activeElement))setupFilters()
    if(list.contains(document.activeElement) && document.activeElement.matches('input'))return
    render(true)
  }}
}
