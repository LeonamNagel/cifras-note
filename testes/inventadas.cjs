// Cifras e melodias não estão no GitHub. Sem elas, os testes de tela usam
// músicas com letra e melodia inventadas, só no tom e no tamanho certos.
const words='barco,vento,ponte,lua,rede,morro,trem,folha,canto,porto'.split(',')
// Cada verso é diferente dos outros: a melodia o encontra pelo texto.
const verse=i=>[words[i%10],words[(i/10|0)+3],words[(i*3+1)%10],words[(i*7+2)%10]]
const songs={
  'engenheiros-do-hawaii--3x4':{chords:['E','B','C#m','A'],lines:16},
  'the-beatles--hey-jude':{chords:['F','C','Bb','Gm'],lines:16},
  'legiao-urbana--tempo-perdido':{chords:['Em','C','G','D'],lines:34,melody:true},
  'legiao-urbana--eduardo-monica':{chords:['E','A','B','C#m'],lines:30,melody:true},
  'cassia-eller--malandragem':{chords:['Dm','Bb','F','C'],lines:30,melody:true},
  'legiao-urbana--pais-filhos':{chords:['G','C','D','Em'],lines:30,melody:true},
  'skank--vamos-fugir':{chords:['F#m','D','A','E'],lines:30,melody:true}
}
const sheet=({chords,lines})=>Array.from({length:lines},(_,i)=>{
  const [a,b,c,d]=verse(i)
  return (i%8?'':(i?'\n':'')+'[Parte '+(i/8+1)+']\n\n')+'['+chords[i%4]+']'+a+' '+b+' ['+chords[(i+1)%4]+']'+c+' '+d+'\n'
}).join('')
function tune({lines}){
  const table={},starts={}
  for(let i=0;i<lines;i++){
    const key=verse(i).join('')
    table[key]=[verse(i).map((word,n)=>[n*.5,.45,60+[0,2,4,7,9][(i+n)%5],word+' '])]
    starts[key]=[i*3]
  }
  return {shift:{main:0},lines:table,starts}
}

// Abre a página como o teste pediu. As músicas inventadas só entram quando o
// servidor não tem as de verdade.
exports.openPage=async(browser,url,options)=>{
  const have=await Promise.all(['cifras/engenheiros-do-hawaii--3x4.txt','melodias/indice.json'].map(path=>fetch(new URL(path,url)).then(r=>r.ok)))
  // Os testes de leitura começam na música, sem passar pela tela de início.
  const straight=async page=>{
    if(!options?.home)await page.addInitScript(()=>sessionStorage.setItem('cifras:tela','musica'))
    return page
  }
  const {home,...rest}=options || {}
  if(have.every(Boolean))return straight(await browser.newPage(rest))
  if(have.some(Boolean))throw Error('Faltam só as cifras ou só as melodias. Confira as pastas antes de testar.')
  console.log('Sem cifras/ e melodias/: usando músicas inventadas.')
  // O service worker pediria os arquivos por fora destas rotas.
  const page=await browser.newPage({...rest,serviceWorkers:'block'})
  for(const [name,song] of Object.entries(songs)){
    await page.route('**/cifras/'+name+'.txt',route=>route.fulfill({contentType:'text/plain; charset=utf-8',body:sheet(song)}))
    if(song.melody)await page.route('**/melodias/'+name+'.json',route=>route.fulfill({json:tune(song)}))
  }
  await page.route('**/melodias/indice.json',route=>route.fulfill({json:Object.keys(songs).filter(name=>songs[name].melody)}))
  return straight(page)
}
