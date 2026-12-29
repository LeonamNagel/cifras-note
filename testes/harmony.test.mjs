import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync,existsSync} from 'node:fs'
import {parse} from '../app/parser.js'
import {transpose,arrange,chordList,tones,positions,suggestions,easyCapo} from '../app/harmony.js'
import {formas} from '../app/formas.js'
import {alternatives} from '../app/alternatives.js'

test('transposição mantém alterações, baixos, notação e enarmonias',()=>{
  assert.equal(transpose('G#m7(5-)/B',2,true),'Bbm7(5-)/Db')
  assert.equal(transpose('C7M(9)/G',-1),'B7M(9)/F#')
  assert.equal(transpose('F#7(4/9)',3),'A7(4/9)')
  assert.equal(transpose('A4/7',1,true),'Bb4/7')
  assert.equal(transpose('E♭m/B♭',2),'Fm/C')
  assert.equal(transpose('Bb7M/F',12),'Bb7M/F')
  assert.equal(transpose('Em7/G',-14),'Dm7/F')
  assert.equal(transpose('C7(b13)/E',2),'D7(b13)/F#')
})

test('capotraste troca a digitação sem mudar o tom real, a letra ou a fonte',()=>{
  const source={key:'F#',shape:'D',capo:4,sections:parse('[Intro] D A (2x)\n\n[D]Sol a [A/C#]pino')}
  const original=structuredClone(source)
  assert.deepEqual(chordList(source),['D','A','D','A','D','A/C#'])
  assert.equal(arrange(source).capo,4)
  const withCapo=arrange(source,{capo:2})
  assert.equal(withCapo.shape,'E')
  assert.equal(withCapo.key,'F#')
  assert.equal(withCapo.sections[1].lines[0],'[E]Sol a [B/D#]pino')
  const higher=arrange(source,{shift:1,capo:0})
  assert.equal(higher.shape,'G')
  assert.equal(higher.key,'G')
  assert.deepEqual(chordList(higher),['G','D','G','D','G','D/F#'])
  assert.deepEqual(source,original)
})

test('capo fácil troca pestanas por acordes básicos e mantém o tom',()=>{
  const make=(key,line,extra)=>arrange({key,sections:parse(line+'\n[A]La la la'.replace('A',line.split(' ')[0])),...extra})
  const hard=make('C#','C# G# A#m F#')
  const capo=easyCapo(hard)
  const easy=arrange({key:'C#',sections:hard.sections},{capo})
  assert(capo>=1 && capo<=5)
  assert.equal(easy.key,'C#')
  assert.equal(transpose(easy.shape,capo),'C#')
  const bars=s=>new Set(chordList(s).filter(c=>positions(c)[0].barre)).size
  assert(bars(easy)<bars(hard))
  // Sem pestana não há o que melhorar, mesmo com o capo da fonte.
  assert.equal(easyCapo(make('G','G D Em C')),0)
  assert.equal(easyCapo(make('A','G D Em C',{shape:'G',capo:2})),2)
  assert.equal(easyCapo(make('C#','C# G# F#',{specialTuning:'D A D G A D'})),0)
})

test('a afinação da fonte não é confundida com capotraste',()=>{
  const source={key:'Eb',shape:'E',sections:[],loop:'E Am'}
  const song=arrange(source,{shift:1})
  assert.equal(song.key,'E')
  assert.equal(song.shape,'F')
  assert.equal(song.loop,'F Bbm')
  assert.equal(song.tuningOffset,-1)
  assert.equal(song.capo,0)
})

test('sugestão reduz pestanas preservando o som',()=>{
  const song=arrange({key:'B',sections:parse('[Intro] B F# G#m E')})
  const tips=suggestions(song)
  assert(tips.length)
  assert(tips[0].bars<3)
  assert.equal(transpose(tips[0].shape,tips[0].capo),'B')
})

test('extensões distintas e acordes desconhecidos não recebem substitutos',()=>{
  assert.deepEqual(tones('C9').notes,new Set([0,2,4,7]))
  assert.deepEqual(tones('C7(9)').notes,new Set([0,2,4,7,10]))
  assert.deepEqual(tones('Dm7(5-)').notes,new Set([2,5,8,0]))
  assert.deepEqual(tones('F7M/C').notes,new Set([5,9,0,4]))
  assert.deepEqual(tones('C/D').notes,new Set([0,4,7,2]))
  assert.deepEqual(positions('C123'),[])
})

const extensions={
  'C4(6)':[0,5,7,9], 'C13':[0,4,7,9], 'C(b13)':[0,4,7,8], 'C7(b13)':[0,4,7,8,10],
  'C2(7)':[0,2,7,10], 'C2(7M)':[0,2,7,11], 'C7M(2)':[0,2,7,11],
  'C6(11+)':[0,4,6,7,9], 'C7+/9':[0,2,4,7,11],
  'C7/9-':[0,1,4,7,10], 'C7(2)':[0,2,4,7,10], 'C7(11+)':[0,4,6,7,10], 'C7/5-':[0,4,6,10],
  'C7(5+)':[0,4,8,10], 'C4(7/9)':[0,2,5,7,10],
  'C4(9)':[0,2,5,7], 'C5(6/9)':[0,2,7,9], 'C4+(7M)':[0,4,6,7,11],
  'C7(9-)':[0,1,4,7,10], 'C7(11)':[0,4,5,7,10], 'C7(9/11)':[0,2,4,5,7,10],
  'C7(13)':[0,4,7,9,10], 'C7(13-)':[0,4,7,8,10], 'C7M(13)':[0,4,7,9,11],
  'Cm7(6)':[0,3,7,9,10], 'Cm7(13)':[0,3,7,9,10],
  'Cm5-/7':[0,3,6,10], 'Cm7/5-':[0,3,6,10], 'Cm7/11':[0,3,5,7,10], 'Cm7(9+)':[0,3,7,10],
  'C7(#5)':[0,4,8,10], 'C7/5+':[0,4,8,10], 'C7M(5+)':[0,4,8,11], 'Cm5+':[0,3,8],
  'C7/13':[0,4,7,9,10], 'C7(9/13)':[0,2,4,7,9,10], 'C7(9-/13-)':[0,1,4,7,8,10], 'C7(4/13)':[0,5,7,9,10],
  'CM7/9':[0,2,4,7,11], 'Cm7M(9)':[0,2,3,7,11], 'Cm7+(9)':[0,2,3,7,11], 'C6(9-)':[0,1,4,7,9], 'C4(6/9)':[0,2,5,7,9], 'C9-':[0,1,4,7],
  'C5+(9/11)':[0,2,4,5,8], 'Cm6-(11)':[0,3,5,7,8], 'Cm(13-)':[0,3,7,8],
  'C11(13)':[0,4,5,7,9], 'C6(4)':[0,4,5,7,9], 'C6(9/11)':[0,2,4,5,7,9], 'C5+(9)':[0,2,4,8], 'C5(11)':[0,5,7],
  'C5(7/11)':[0,5,7,10], 'C5-':[0,4,6], 'C5-(9/13)':[0,2,4,6,9],
  'Caug6':[0,4,8,9], 'C5+(6)':[0,4,8,9], 'Cm(maj7)':[0,3,7,11]
}
// Grafias ambíguas na fonte ou com seis notas, sem forma em todo tom. O app mostra o nome, sem inventar um desenho.
const ambiguous=new Set(['Gm7/7','Bm7/4m','D-','D#m5','C#m5','Bm5','F7M(2/4+)'])
test('tensões, suspensões e alterações do luau mantêm seus intervalos',()=>{
  for(const [chord,notes] of Object.entries(extensions)){
    assert.deepEqual(tones(chord).notes,new Set(notes),chord)
    assert.equal(transpose(chord,2),'D'+chord.slice(1))
  }
})

test('acordes grandes oferecem primeiro a forma fácil e avisam a nota omitida',()=>{
  const [easy]=positions('D7M(9)')
  assert.deepEqual(easy.frets,[-1,-1,0,2,2,0])
  assert.equal(easy.omitted,'3ª')
  // Tríades, tétrades e a sétima menor não perdem a terça.
  for(const chord of ['D','D7M','Dm7','D9'])assert.deepEqual(tones(chord).optional,[],chord)
  assert.deepEqual(tones('D7(9)').optional.map(o=>o.label),['5ª'])
})

const tuning=[40,45,50,55,59,64]
test('desenho conferido vem primeiro, soa o acorde e acompanha o tom e o capo',()=>{
  for(const [path,grips] of Object.entries(formas)){
    const chords=Object.keys(grips).filter(c=>!c.includes('>'))
    const source={key:'Am',grips,sections:[{title:'',lines:[],chords:chords.join(' ')}]}
    for(let shift=-11;shift<=11;shift++)for(const capo of [0,2,5]){
      const song=arrange(source,{shift,capo})
      chordList(song).forEach((c,i)=>{
        const list=positions(c,song),[{frets,fingers,omitted}]=list
        const where=path+' '+c+' '+frets
        const pitches=frets.flatMap((f,s)=>f<0?[]:[f+tuning[s]])
        assert.equal(Math.min(...pitches)%12,tones(c).bass,where)
        // Só a terça ou a quinta podem faltar, e a tela avisa.
        const missing=[...tones(c).notes].filter(n=>!pitches.some(p=>p%12===n)).map(n=>(n-tones(c).root+12)%12)
        assert(pitches.every(p=>tones(c).notes.has(p%12)),where)
        assert.equal(omitted || '',missing.map(n=>n===7?'5ª':n===3||n===4?'3ª':'?').join(' e a '),where)
        frets.forEach((f,s)=>assert.equal(f>0,!!fingers[s],where))
        assert(Math.max(...fingers)<=4,where)
        if(shift===capo)assert.deepEqual(frets,grips[chords[i]].frets,where)
        assert.equal(new Set(list.map(s=>s.frets.join())).size,list.length,where)
      })
    }
  }
  // A forma que depende do acorde anterior só vale depois dele, em qualquer tom.
  const loving=arrange({key:'E',grips:formas['the-beatles/all-my-loving'],sections:[]},{})
  assert.deepEqual(positions('E',loving,'C#m7M')[0].frets,[0,-1,6,4,5,4])
  assert.deepEqual(positions('E',loving,'C#m7M')[0].barre,{from:3,to:5,fret:4})
  assert.deepEqual(positions('E',loving,'B')[0].frets,[0,2,2,1,0,0])
  assert.deepEqual(positions('E',loving)[0].frets,[0,2,2,1,0,0])
  const higher=arrange({key:'E',grips:formas['the-beatles/all-my-loving'],sections:[]},{shift:1})
  assert.deepEqual(positions('Dm7M',higher)[0].frets,[-1,5,7,6,6,5])
  assert(positions('F',higher,'Dm7M').length)
  // Uma música sem desenho próprio continua com a forma automática.
  assert.deepEqual(positions('Am7',{})[0].frets,[-1,0,2,0,1,0])
})

test('a versão fácil do Cazuza não tem pestana nem pede capo',()=>{
  const path='cazuza/eu-preciso-dizer-que-eu-te-amo/simplificada--facil'
  const file=new URL('../cifras/'+path.replaceAll('/','--')+'.txt',import.meta.url)
  if(!existsSync(file))return
  const song=arrange({...alternatives[path],grips:formas[path],sections:parse(readFileSync(file,'utf8'))})
  const used=new Set(chordList(song))
  for(const c of used){
    const [shape]=positions(c,song)
    assert(!shape.barre && Math.max(...shape.frets)<=8,c)
  }
  assert(Object.keys(formas[path]).every(c=>used.has(c)))
  assert.equal(easyCapo(song),0)
})

test('diagramas soam as notas da cifra com o baixo correto e até quatro dedos',()=>{
  const path=new URL('../cifras/',import.meta.url)
  const files=existsSync(path)?readdirSync(path).filter(name=>name.endsWith('.txt')):[]
  const names=new Set(['Am','F','A7M','Bm7','F#m7(5-)','C9/E','E/G','B9(11+)',...Object.keys(extensions)])
  for(const name of files){
    const sections=parse(readFileSync(new URL(name,path),'utf8'))
    const chords=chordList({sections})
    assert(chords.length,name)
    for(const c of chords)if(!ambiguous.has(c))names.add(c)
  }
  for(const name of names){
    const spec=tones(name)
    assert(spec,name)
    for(let delta=0;delta<12;delta++){
      const c=transpose(name,delta)
      const list=positions(c)
      assert(list.length>=2,c)
      assert(list.some(s=>!s.omitted),c)
      for(const {frets,fingers,barre,omitted} of list){
        const pitches=frets.flatMap((f,i)=>f<0?[]:[f+tuning[i]])
        assert.equal(Math.min(...pitches)%12,(spec.bass+delta)%12,c)
        // Só a terça ou a quinta podem faltar, uma por vez e com aviso.
        const missing=omitted && [...tones(c).notes].find(n=>({3:'3ª',4:'3ª',7:'5ª'})[(n-tones(c).root+12)%12]===omitted)
        assert.equal(missing!==undefined,!!omitted,c)
        assert.deepEqual(new Set(pitches.map(n=>n%12)),
          new Set([...spec.notes].map(n=>(n+delta)%12).filter(n=>n!==missing)),c)
        assert(Math.max(...fingers)<=4,c)
        frets.forEach((f,i)=>assert.equal(f>0,!!fingers[i],c))
        if(barre)assert(frets.slice(barre.from,barre.to+1).every(n=>n>=barre.fret),c)
      }
    }
  }
  console.log(files.length+' arquivos, '+names.size+' acordes, 12 tonalidades')
})

test('a mesma nota em outra grafia abre no mesmo desenho, e o usual vem primeiro',()=>{
  const first=c=>positions(c)[0].frets.map(f=>f<0?'x':f).join('')
  for(const c of ['C7M','C7+','Cmaj7'])assert.equal(first(c),'x32000',c)
  assert.equal(first('A7+'),first('A7M'))
  assert.equal(first('F7+'),'xx3210')
  const usual={D9:'xx0230',A9:'x02200',B9:'x24422','D7(9)':'x5455x','Dm7(9)':'x5355x',G5:'355xxx',
    'E/G#':'422100',Am7:'x02010',Bm7:'x20202','G#4+(7M)':'4x553x','Bb7(9)':'x1011x',F:'133211'}
  for(const [c,frets] of Object.entries(usual))assert.equal(first(c),frets,c)
  assert.equal(positions('D9')[0].omitted,'3ª')
})

test('a abertura de Rosa Norte traz os acordes do refrão',()=>{
  const file=new URL('../cifras/armandinho--rosa-norte.txt',import.meta.url)
  if(!existsSync(file))return
  const lines=parse(readFileSync(file,'utf8')).flatMap(s=>s.lines)
  const chords=start=>lines.filter(l=>l.replace(/\[[^\]]*\]/g,'').startsWith(start)).map(l=>l.match(/\[[^\]]*\]/g)?.join(' '))
  for(const start of ['Quero teu amor','E ao entrar no mar']){
    const [opening,...rest]=chords(start)
    assert(opening && rest.includes(opening),start)
  }
})
