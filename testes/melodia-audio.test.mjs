import test from 'node:test'
import assert from 'node:assert/strict'
import {notesOf,buildAudio,songOf} from '../ferramentas/melodia-audio.mjs'
import {playable} from '../app/parser.js'

const hz=midi=>440*2**((midi-69)/12)
// Uma gravação de mentira: cada verso com quatro notas e o acorde por baixo.
function recording(move=0){
  const altura=[],volume=[],palavras=[],harmonia=[],baixo=[]
  const chords=[[0,4,7],[7,11,2],[9,0,4],[5,9,0]],words=['lua','sol','mar','rio','flor','vento','pedra','fogo','terra','nuvem','chuva','areia','campo','folha','noite','tarde']
  // Três voltas, para haver voz suficiente.
  words.push(...words,...words)
  words.forEach((word,i)=>{
    const chord=chords[Math.floor(i/4)%4]
    palavras.push([' '+word,i*.5+.02,i*.5+.4])
    for(let k=0;k<50;k++){
      const on=k<42
      // Um tremor de um quarto de tom não pode virar outra nota.
      altura.push(on?hz(60+chord[i%16%3]+move+.25*Math.sin(k)):0)
      volume.push(on?.1:0)
    }
    for(let k=0;k<5;k++){
      harmonia.push(Array.from({length:12},(_,n)=>chord.some(c=>(c+move+12)%12===n)?1:.05))
      baixo.push(Array.from({length:12},(_,n)=>(chord[0]+move+12)%12===n?1:.05))
    }
  })
  return {passo:.01,altura,volume,certeza:altura.map(v=>v?.9:.1),palavras,passoHarmonia:.1,harmonia,baixo}
}
const version={variant:'main',key:'C',capo:0,shape:null,
  sections:playable(('C\nlua sol mar rio\nG\nflor vento pedra fogo\nAm\nterra nuvem chuva areia\nF\ncampo folha noite tarde\n').repeat(3))}

test('a voz que treme continua sendo uma nota só',()=>{
  assert.equal(notesOf(recording()).length,48)
})
test('a gravação em outro tom é trazida para o tom da cifra',()=>{
  for(const move of [0,3,-2]){
    const {error,melody}=buildAudio(recording(move),[version])
    assert.equal(error,undefined)
    assert.equal(melody.shift.main,-move || 0)
    assert.deepEqual(melody.lines.luasolmarrio[0].map(n=>n[2]-move),[60,64,67,60])
  }
})
test('outra letra ou nenhuma voz não vira melodia',()=>{
  const other={...recording(),palavras:[[' qualquer',0,1],[' coisa',1,2]]}
  assert.ok(buildAudio(other,[version]).error)
  assert.ok(buildAudio({...recording(),volume:Array(2400).fill(0)},[version]).error)
})
test('o nome do arquivo encontra a música com artista',()=>{
  const list=[{slug:'a/sozinho',artist:'Peninha',name:'Sozinho'},{slug:'b/sozinho-na-cidade',artist:'Peninha',name:'Sozinho na Cidade'}]
  assert.equal(songOf('Peninha - Sozinho (Ao Vivo).mp3',list).slug,'a/sozinho')
  assert.equal(songOf('Peninha - Sozinho na Cidade.mp3',list).slug,'b/sozinho-na-cidade')
  assert.equal(songOf('Sozinho.mp3',list),null)
})
