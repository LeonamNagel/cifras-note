import {test} from 'node:test'
import assert from 'node:assert/strict'
import {plain,lineNotes,stride,sounding,keyboard,noteName,isBlack,frequency,harmonyOf,voicing} from '../app/melodia.js'
import {places,build,distance,alignShift} from '../ferramentas/melodias.mjs'
import {readMidi} from '../ferramentas/midi.mjs'

// Um karaokê mínimo: "lá lá" repetido, com baixo e voz em canais próprios.
function karaoke(syllables,up=0){
  const bytes=[]
  const events=[]
  syllables.forEach(([text,midi,bass],i)=>{
    const t=i*96
    events.push([t,0,[0xff,5,text.length,...Buffer.from(text,'latin1')]])
    events.push([t,1,[0x90,midi+up,90]],[t+80,0,[0x80,midi+up,0]])
    events.push([t,1,[0x91,bass+up,90]],[t+90,0,[0x81,bass+up,0]])
  })
  events.sort((a,b)=>a[0]-b[0] || a[1]-b[1])
  let last=0
  for(const [t,,data] of events){bytes.push(t-last,...data);last=t}
  bytes.push(0,0xff,0x2f,0)
  const head=Buffer.alloc(22)
  head.write('MThd');head.writeUInt32BE(6,4);head.writeUInt16BE(1,10);head.writeUInt16BE(96,12)
  head.write('MTrk',14);head.writeUInt32BE(bytes.length,18)
  return Buffer.concat([head,Buffer.from(bytes)])
}

test('a chave do verso ignora acordes, acentos e pontuação',()=>{
  assert.equal(plain('[Em]Não é [C]só, vá!'),'naoesova')
})

test('nomes, teclas pretas e frequência',()=>{
  assert.equal(noteName(60),'Dó')
  assert.equal(noteName(66),'Fá♯')
  assert(isBlack(61) && !isBlack(64))
  assert.equal(frequency(69),440)
})

test('a repetição usa a melodia dela e, na falta, a última',()=>{
  const melody={lines:{la:[[[0,1,60,'la']],[[0,1,62,'la']]]}}
  const texts=['Lá','[C]lá','outro','lá']
  assert.equal(lineNotes(melody,texts,0)[0][2],60)
  assert.equal(lineNotes(melody,texts,1)[0][2],62)
  assert.equal(lineNotes(melody,texts,3)[0][2],62)
  assert.equal(lineNotes(melody,texts,2),null)
  assert.equal(lineNotes(melody,['…'],0),null)
})

test('o verso seguinte entra no tempo da gravação, sem silêncio longo',()=>{
  const melody={starts:{a:[10],b:[14],c:[60],d:[2]}},texts=['a','b','c','d','e']
  assert.equal(stride(melody,texts,0,1,3),4)
  assert.equal(stride(melody,texts,1,2,3),5.5)
  assert.equal(stride(melody,texts,2,3,3),3.35)
  assert.equal(stride(melody,texts,3,4,3),3.35)
  assert.equal(stride({},texts,0,1,3),3.35)
})

test('o tom muda as notas e o capo não',()=>{
  const melody={shift:{main:-1}}
  const play=song=>sounding([[0,1,60,'la']],melody,{variant:'main',...song})[0].midi
  assert.equal(play({shift:0,capo:0}),59)
  assert.equal(play({shift:3,capo:0}),62)
  assert.equal(play({shift:3,capo:5}),62)
  assert.equal(sounding([[0,1,60,'la']],melody,{variant:'simplificada',shift:0},-1)[0].midi,47)
})

test('o teclado começa e termina em tecla branca e cobre o verso',()=>{
  for(let m=50;m<75;m++){
    const {low,high}=keyboard([{midi:m},{midi:m+7}])
    assert(low<=m && high>=m+7 && high-low>=19 && !isBlack(low) && !isBlack(high))
  }
})

test('cada acorde entra na sílaba dele e o anterior segue até lá',()=>{
  const notes=[['To',0],['dos ',.5],['di',1],['as',1.5]].map(([text,at])=>({text,at,long:.5}))
  const show=(line,before)=>harmonyOf(line,notes,before).map(c=>[c.chord,c.at,c.long])
  // O último soa pelo menos um segundo.
  assert.deepEqual(show('Todos [C]di[G]as','Em'),[['Em',0,1],['C',1,.5],['G',1.5,1]])
  assert.deepEqual(show('[C]Todos dias','Em'),[['C',0,2]])
  assert.deepEqual(show('[C]Todos dias [G] [D]'),[['C',0,2],['G',2,1],['D',3,1]])
  assert.deepEqual(show('[C][G]Todos [D]dias'),[['C',0,.5],['G',.5,.5],['D',1,1]])
  assert.deepEqual(show('Todos dias'),[])
})

test('a harmonia soa no tom real, com ou sem capo',()=>{
  const pcs=v=>[...new Set(v.notes.map(n=>n%12))].sort((a,b)=>a-b)
  const open=voicing('G/B',{capo:0}),held=voicing('E/G#',{capo:3})
  assert.deepEqual(open,held)
  assert.equal(open.bass%12,11)
  assert.deepEqual(pcs(open),[2,7,11])
  assert.equal(voicing('Xyz',{}),null)
})

test('o verso é achado com erro de digitação e em cada repetição',()=>{
  const text='abertura'+'todososdias'+'meio'+'todozosdias'
  assert.deepEqual(places('todososdias',text).map(p=>p.start),[8,23])
  assert.deepEqual(places('versoausente',text),[])
})

test('karaokê em outro tom volta para o tom da cifra',()=>{
  const line=[['Sol ',67,48],['na ',64,48],['a',65,53],['rei',69,53],['a ',65,53],['bran',71,55],['ca ',74,55],['e ',67,48]]
  const song=[{variant:'main',key:'C',shape:'C',capo:0,sections:[{title:'Verso',lines:['[C]Sol na a[F]reia br[G]anca [C]e']}]}]
  for(const up of [0,3,-2]){
    const result=build(readMidi(karaoke(Array(6).fill(line).flat(),up)),song)
    assert.equal(result.melody.shift.main+up,0)
    const notes=result.melody.lines[plain('Sol na areia branca e')][0]
    assert.deepEqual(notes.map(n=>n[2]-up),line.map(n=>n[1]))
    assert.deepEqual(notes.map(n=>n[3]).join(''),'Sol na areia branca e ')
  }
})

test('arquivo sem letra é recusado',()=>{
  assert.match(build(readMidi(karaoke([['a',60,40]])),[]).error,/sem letra/)
  assert.throws(()=>readMidi(Buffer.from('<html>')),/MIDI/)
})

test('cada versão da cifra recebe o tom em que ela soa',()=>{
  const verses=(a,b,c)=>['['+a+']Sol na areia ['+b+']branca','['+c+']Vento no co['+a+']queiro']
  const version=(variant,chords,extra)=>({variant,key:chords[0],capo:0,...extra,sections:[{title:'Verso',lines:verses(...chords)}]})
  const main=version('main',['C','F','G'])
  // O tom escrito mente de propósito: quem manda são os acordes.
  const higher=version('mais-alta',['D','G','A'],{key:'C'})
  const capo=version('com-capo',['A','D','E'],{key:'C',shape:'A',capo:3})
  const other={...version('outra',['C','F','G']),sections:[{title:'Verso',lines:['Letra sem acorde nenhum']}]}
  assert.equal(distance(main,higher),2)
  assert.equal(distance(main,capo),0)
  assert.equal(distance(main,other),null)
  assert.deepEqual(alignShift({main:-1,'mais-alta':-1,'com-capo':4,outra:-1},[main,higher,capo,other]),
    {main:-1,'mais-alta':1,'com-capo':-1,outra:-1})
})
