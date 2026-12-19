import test from 'node:test'
import assert from 'node:assert/strict'
import {parse,playable,isChord} from '../app/parser.js'
import {arrange} from '../app/harmony.js'

test('parêntese externo incompleto não rouba o fechamento da extensão',()=>{
  assert.equal(parse('( F5(7M/9)')[0].chords,'F5(7M/9)')
  assert.equal(parse('( D7(9) C/E )')[0].chords,'D7(9) C/E')
  assert.equal(isChord('F5(7M/9'),false)
})
test('mantém a saída fora de duas repetições instrumentais distintas',()=>{
  const parts=parse('Intro: C G (2x)\n D A\n Em B (3x)\n( A D ) (2x)')
  assert.deepEqual(parts.map(s=>[s.chords,s.times]),[['C G',2],['D A',undefined],['Em B',3],['A D',2]])
})
test('a limpeza tipográfica respeita a coluna da sílaba na fonte',()=>{
  const [s]=parse('A      D   G\nVo___ar    longe')
  assert.deepEqual(s.lines,['[A]Voar [D][G]longe'])
  assert.deepEqual(parse('A    D\nVo___ar')[0].lines,['[A]Vo[D]ar'])
})
test('legendas de tablatura e numeração saem e a harmonia da base fica',()=>{
  const parts=parse('[Intro]\n[1º Violão]\nViolão 2\nEm    H.N......\nE|---5--|\nP.M . .\n1\nE|---5--|\n(tabs)\nParte 6 de 6 (Variação)\nRiif 1\n[Guitarra] 1]\nE|----|\n(enquanto faz o riff toca os acordes C G/B )')
  assert.deepEqual(parts.map(s=>[s.title,s.chords,s.lines]),[['Intro · 1º Violão','Em',[]],['Base','C G/B',[]]])
})
test('títulos, repetições e solos saem da letra, preservando refrão e palavras cantadas',()=>{
  const parts=parse('Base Solo 1: C G (4x)\n\n(segunda voz)\n\nInterlúdio 2\n(Metais)\nG A\n\n(solo sobre F# )\n\n(base do solo) Am C\n\nRefrão Final:\nSolo para dançar\n\nRepete intro')
  assert.equal(parts[0].times,4)
  assert.deepEqual(parts.map(s=>s.chords),['C G',undefined,'G A','F#','Am C',undefined,undefined])
  assert.equal(parts[2].title,'Interlúdio 2 · Metais')
  assert.deepEqual(parts.flatMap(s=>s.lines),['(segunda voz)','Solo para dançar'])
  assert.equal(parts.at(-1).title,'Repete intro')
})
test('afinação e capo são notas da fonte e apenas a progressão muda de tom',()=>{
  const sections=parse('Afinação: Db Ab Db Gb Bb Eb\n(capo 2ª casa)\nOBS: repetir (A F#)\n\nC\nAmanhã')
  const result=arrange({key:'F#',capo:2,sections},{capo:0})
  assert.equal(result.sections[0].note,'Afinação: Db Ab Db Gb Bb Eb')
  assert.equal(result.sections[1].note,'(capo 2ª casa)')
  assert.equal(result.sections[2].chords,'B G#')
  assert.deepEqual(result.sections.flatMap(s=>s.lines),['[D]Amanhã'])
})
test('preserva a sílaba depois de marcações e extrai a base das tablaturas',()=>{
  const sections=parse('[Dedilhado - Intro]\nE|--0-1--|\n p i m a\nG  Riff   C*\nVento que vem\n\n(Pausa)  D7\nPerto de mim')
  assert.deepEqual(sections.flatMap(s=>s.lines),['[G]Vento que [C]vem','Perto de [D7]mim'])
})
test('repetição de verso, grupo instrumental e saída mantêm escopos distintos',()=>{
  const sections=parse('Solo: (G,C)2x D7(9) G\n\nC\nChove\nG   C\nSol vem (3x).\nPassa o vento\n\nFinal ( G,C,G) 2×')
  assert.deepEqual(sections.map(s=>[s.chords,s.times]),[['G C',2],['D7(9) G',undefined],[undefined,undefined],[undefined,3],[undefined,undefined],['G C G',2]])
  assert.deepEqual(sections.flatMap(s=>s.lines),['[C]Chove','[G]Sol [C]vem','Passa o vento'])
})

test('a entrada antes da voz distingue recuo comum, troca interna e saída',()=>{
  const sections=parse('Gm\n   Vento sopra\n  Gm\n  Vento sopra\nC  Dm  C\nVento')
  assert.deepEqual(sections[0].lines,['[Gm] Vento sopra','[Gm]Vento sopra','[C]Ven[Dm]to[C]'])
  assert.equal(arrange({key:'Gm',sections},{shift:2}).sections[0].lines[0],'[Am] Vento sopra')
})

test('para tocar, saem a tablatura, os riffs e os acordes que eram legenda dela',()=>{
  const tab='E|--0-1--|\nB|--2----|'
  const parts=playable('[Intro] G D\n\n[Tab - Intro]\n\nParte 1 de 2\n  G\n'+tab+'\n\nParte 2 de 2\n  D\n'+tab+
    '\n\n[Primeira Parte]\n\n[Tab - Primeira Parte]\n\n  Em\n'+tab+'\n  ↓ ↓ ↑\n\nG      D\nSol na areia\n\nRiff 1\n\n[Solo]\n\n  C\n'+tab+'\n\n  Am\n'+tab+'\n\n[Final]\n\nG\n\nD  G')
  assert.deepEqual(parts.map(s=>[s.title,s.chords,s.lines]),[
    ['Intro','G D',[]],['Primeira Parte',undefined,['[G]Sol na [D]areia']],
    ['Solo','C Am',[]],['Final','G',['D G']]
  ])
})
test('a limpeza para tocar não mexe em cifra sem tablatura nem em verso',()=>{
  const raw='[Verso]\nG     D\nAs cordas do violão\n\nEm  C\n\n[Refrão] 2x\n[G]Canta, guitarra'
  assert.deepEqual(playable(raw),parse(raw))
})
