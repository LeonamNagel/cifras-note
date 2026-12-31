import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import vm from 'node:vm'
import {restore} from '../app/storage.js'

const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8')
const css=read('app/style.css')
const block=start=>Object.fromEntries([...css.slice(css.indexOf(start)).split('}')[0].matchAll(/--([\w-]+):(#[\da-f]{3,8})/g)].map(m=>[m[1],m[2]]))
const themes={dark:block(':root{'),light:block(':root[data-theme=light]{')}
function light(hex){
  const full=hex.length===4?[...hex.slice(1)].map(c=>c+c).join(''):hex.slice(1)
  const [r,g,b]=[0,2,4].map(i=>parseInt(full.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
  return .2126*r+.7152*g+.0722*b
}
const contrast=(a,b)=>{const [x,y]=[light(a),light(b)].sort((m,n)=>n-m);return (x+.05)/(y+.05)}

test('os dois temas definem as mesmas cores e mantêm o contraste',()=>{
  assert.deepEqual(Object.keys(themes.light).sort(),Object.keys(themes.dark).sort())
  for(const [name,c] of Object.entries(themes))for(const [front,back,min] of [
    ['text','bg',12],['gold','bg',5],['text','mark',7],['gold','mark',5],['text','verse',7],['gold','verse',5],['on-gold','gold',5],
    ['muted','bg',4.5],['muted','bar',4.5],['muted','surface',4.5],['muted','raised',4.5],
    ['live','live-bg',4.5],['alert','surface',4.5],['danger','bar',4.5]
  ])assert.ok(contrast(c[front],c[back])>=min,name+': '+front+' sobre '+back)
})

function run(saved){
  const store=new Map(saved===undefined?[]:[['cifras:theme',saved]])
  const button={setAttribute(k,v){this[k]=v},teclado:false,soltou:0,matches(){return this.teclado},blur(){this.soltou++}},meta={},root={dataset:{}}
  let ready
  vm.runInNewContext(read('app/theme.js'),{
    localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},
    document:{documentElement:root,querySelector:()=>meta,querySelectorAll:()=>[button],addEventListener:(_,f)=>ready=f}
  })
  return {store,button,meta,root,ready}
}
test('o tema começa escuro, alterna e persiste',()=>{
  for(const bad of [undefined,'light','"azul"'])assert.equal(run(bad).root.dataset.theme,'dark')
  const page=run()
  page.ready()
  assert.equal(page.button['aria-label'],'Usar tema claro')
  page.button.onclick()
  assert.equal(page.root.dataset.theme,'light')
  assert.equal(page.meta.content,themes.light.bar)
  assert.equal(page.button.title,'Usar tema escuro')
  assert.equal(run(page.store.get('cifras:theme')).root.dataset.theme,'light')
  // O mouse solta o foco. Pelo teclado, ele fica no botão.
  assert.equal(page.button.soltou,1)
  page.button.teclado=true
  page.button.onclick()
  assert.equal(page.button.soltou,1)
  assert.equal(page.root.dataset.theme,'dark')
})
test('o backup aceita só os temas conhecidos',()=>{
  const store=new Map()
  const storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}
  const backup=v=>({format:'cifras-note-1',entries:{'cifras:theme':v}})
  restore(backup('light'),storage)
  assert.equal(store.get('cifras:theme'),'"light"')
  assert.throws(()=>restore(backup('azul'),storage))
})
test('todo recurso do cache existe',()=>{
  const files=read('sw.js').match(/resources=\[([\s\S]*?)\]/)[1].match(/'([^']+)'/g).map(x=>x.slice(1,-1))
  for(const file of files)assert.ok(existsSync(new URL('../'+file,import.meta.url)),file)
  for(const file of ['app/theme.js','app/guia.css','app/gravador.js'])assert.ok(files.includes(file))
})
