import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parse} from '../app/parser.js'
import {inspectSong,compareVersions} from '../app/quality.js'

const raw='[Intro] G D/F# (2x)\n\n[Verso]\nG    C7M(9)\nRoda devagar\n[D/F#]Sigo pe[G]lo chão'
const make=(text=raw)=>({key:'A',shape:'G',capo:2,raw:text,sections:parse(text)})
const codes=s=>inspectSong(s).issues.map(i=>i.code)

test('audita baixo, extensão, capo e sílabas sem divulgar texto ou presumir alcance vocal',()=>{
  const report=inspectSong(make())
  assert.deepEqual(report.issues,[])
  assert.equal(report.metrics.anchors,4)
  assert.equal(report.metrics.chords,6)
  assert.equal(report.checks.vocal,'PENDENTE')
  assert(!JSON.stringify(report).includes('devagar'))
})

test('um deslocamento de uma letra falha mesmo preservando palavras e acordes',()=>{
  const song=make()
  song.sections[1].lines[0]='[G]Roda d[C7M(9)]evagar'
  assert.deepEqual(codes(song),['anchors'])
})
test('distingue perda de inversão, de palavras, de repetição e de seção',()=>{
  const song=make()
  song.sections[0].chords='G D'
  song.sections[0].times=3
  song.sections[1].title='Nova'
  song.sections[1].lines[1]='[D/F#]Sigo pe[G]lo'
  assert.deepEqual(codes(song).sort(),['chords','lyrics','repeats','structure'])
})
test('não atribui a capo duplo ou afinação especial uma aprovação automática',()=>{
  assert(codes({...make(),capo:4}).includes('capo'))
  assert(codes(make('(capo 3ª casa)\n'+raw)).includes('capo'))
  assert(codes(make('[Intro] D C\n\nUma nota nova')).includes('key'))
})
test('ignora digitação da tablatura mas detecta cifra cortada e marcação residual',()=>{
  assert.deepEqual(codes(make(raw+'\n\n[Solo]\nE|---5--|\nA|---6--|')),[])
  assert(codes(make(raw+'\n\nG7(9')).includes('chords'))
  const song=make()
  song.sections[1].lines.push('[Riff 1]')
  assert(codes(song).includes('voice'))
})
test('edições em outros tons são comparadas a partir da forma de cada uma',()=>{
  const alt=(key,chords)=>({key,sections:[{title:'Intro',lines:[],chords}]})
  assert.deepEqual(compareVersions(make(),alt('D','D G A')),[])
  assert.equal(compareVersions(make(),alt('D','D F C'))[0].code,'version-key')
})
test('afinação declarada entra uma vez na soma da forma com o capo',()=>{
  const song={...make('F#m E5 D7M\n\n[F#m]Amanhã eu vou'),key:'Gm',shape:'F#m',capo:2,tuning:-1}
  assert.deepEqual(codes(song),[])
  assert(codes({...song,capo:0}).includes('capo'))
})
test('preserva os limites das palavras enquanto remove o espaço de alinhamento',()=>{
  const song=make()
  song.sections[1].lines[0]='[G]Roda[C7M(9)]devagar'
  assert(codes(song).includes('lyrics'))
})
test('afinação especial declarada nos metadados pede revisão e desativa sugestões',()=>{
  const report=inspectSong({...make(),specialTuning:'D A D G A D'})
  assert.equal(report.checks.capo,'REVISÃO')
  assert.equal(report.recommendation,null)
})
test('verifica as posições após o riff e a contagem das saídas instrumentais',()=>{
  const song=make('(intro 2x) G C\n\nG  Riff   C*\nVento que vem\n\nSolo: (G,C)2x D7(9) G')
  assert.deepEqual(codes(song),[])
  song.sections[1].lines[0]='[G]Vento [C]que vem'
  song.sections[2].times=3
  assert.deepEqual(codes(song),['anchors','repeats'])
})

test('audita uma entrada instrumental mesmo sem deslocamento na contagem de letras',()=>{
  const song=make('G\n   Vento sopra')
  assert.deepEqual(codes(song),[])
  song.sections[0].lines[0]='[G]Vento sopra'
  assert.deepEqual(codes(song),['anchors'])
})
