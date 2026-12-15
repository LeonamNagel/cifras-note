// Os caminhos são relativos ao Cifra Club. A progressão local substitui o loop da música.
export const songs = [
  {
    name: 'Desenho de Deus', artist: 'Armandinho', key: 'A',
    slug: 'armandinho/desenho-de-deus',
    sections: [
      {title: 'Introdução', chords: 'A7M D7M', times: 2, lines: []},
      {title: 'Refrão', chords: 'A7M D7M', times: 2,
        lines: ['Quando Deus te desenhou', 'Ele tava namorando']},
      {title: 'Refrão · final', chords: 'C#m7 Bm7', times: 2,
        lines: ['Na beira do…'], exception: 'Na segunda volta, feche com E9.'},
      {title: 'Interlúdio', chords: 'A7M D7M', times: 2, lines: []},
      {title: 'Refrão', chords: 'A7M D7M', times: 2,
        lines: ['Quando Deus te desenhou', 'Ele tava namorando']},
      {title: 'Refrão · final', chords: 'C#m7 Bm7', times: 2,
        lines: ['Na beira do…'], exception: 'Na segunda volta, feche com E9.'}
    ]
  },
  {
    name: 'Semente', artist: 'Armandinho', key: 'A',
    slug: 'armandinho/semente', loop: 'A E F#m D',
    sections: [
      {title: 'Refrão', times: 2, lines: ['Semente, semente, semente, semente, [E]semente…']},
      {title: 'Verso 1', lines: ['De onde [A]veio…']},
      {title: 'Verso 2', lines: ['Eu sou…']}
    ]
  },
  {
    name: 'Outra Vida', artist: 'Armandinho', key: 'Dm',
    slug: 'armandinho/outra-vida',
    sections: [
      {title: 'Introdução', chords: 'Dm', lines: []},
      {title: 'Primeira parte', chords: 'Dm Am7', lines: ['Talvez não seja…']},
      {title: 'Primeira parte · final', chords: 'Bb7M Am7', times: 3,
        lines: ['Então a…'], exception: 'Feche com Gm7 e C7.'},
      {title: 'Segunda parte', chords: 'Dm Am7', lines: ['Talvez não seja…']},
      {title: 'Segunda parte · final', chords: 'Bb7M Am7', times: 3,
        lines: ['Sem ter…'], exception: 'Feche com Gm7, C7 e Dm.'},
      {title: 'Refrão', chords: 'Am7 Bb7M Am7', lines: ['Uebaruieio…', 'Sou pescador…'],
        note: 'Repita o par Bb7M e Am7 mais duas vezes.'},
      {title: 'Refrão · final', chords: 'Gm7 C7 Dm', lines: [], note: 'Resolva em Dm.'}
    ]
  },
  {
    name: 'Lembrei de Nós', artist: 'João Gomes', version: 'com Mestrinho e Jota.pê', key: 'E',
    slug: 'joao-gomes/lembrei-de-nos-part-mestrinho-e-jota-pe', loop: 'E G#m A Am',
    sections: [
      {title: 'Introdução', times: 1, lines: []},
      {title: 'Verso', times: 2, lines: ['Quando o Sol vai…']},
      {title: 'Refrão', times: 2, lines: ['Você é meu norte…']},
      {title: 'Interlúdio', times: 1, lines: []},
      {title: 'Retorno', lines: [], note: 'Verso 2× → refrão 4×'},
      {title: 'Última resposta', times: 1, lines: [], exception: 'Mais uma volta e termine em E.'}
    ]
  },
  {
    name: 'Arriadim Por Tu', artist: 'João Gomes', version: 'Dominguinho', key: 'G',
    slug: 'joao-gomes/arriadim-por-tu-dominguinho', loop: 'G7M F#7 Bm D',
    sections: [
      {title: 'Introdução', chords: 'D G7M F#7 Bm7', times: 2, lines: []},
      {title: 'Verso', times: 2, lines: ['Moça do cabelo…']},
      {title: 'Pré-refrão', times: 2, lines: ['Era só…']},
      {title: 'Refrão', times: 4, lines: ['Arriadin por tu…']},
      {title: 'Final', chords: 'D G7M F#7 Bm7', times: 2, lines: [],
        exception: 'Na segunda volta, troque Bm7 por Bm.'}
    ]
  },
  {
    name: 'Beija Flor', artist: 'João Gomes', version: 'com Mestrinho e Jota.Pê', key: 'B',
    slug: 'joao-gomes/beija-flor-part-mestrinho-e-jota-pe', loop: 'B D#7 G#m E/G',
    sections: [
      {title: 'Introdução', times: 2, lines: []},
      {title: 'Verso 1', times: 4, lines: ['E aqui dentro…']},
      {title: 'Refrão', times: 4, lines: ['Voa mais que eu…']},
      {title: 'Interlúdio', times: 2, lines: []},
      {title: 'Verso 2', times: 4, lines: ['E não quer…']},
      {title: 'Retorno', lines: [], note: 'Refrão 4× → interlúdio 2×'},
      {title: 'Refrão final', times: 4, lines: [], exception: 'Resolva em B na última palavra.'}
    ]
  },
  {
    name: 'Outra Noite Que Se Vai', artist: 'Armandinho', key: 'Em',
    slug: 'armandinho/outra-noite-que-se-vai',
    sections: [
      {title: 'Introdução', chords: 'G Em7 Em7M Em7 C9 Cm', lines: []},
      {title: 'Versos 1 e 2', chords: 'G7M Em7', times: 4, lines: ['E outra noite…'],
        exception: 'Feche cada verso com C → Cm.'},
      {title: 'Refrão', chords: 'G Bm C Cm', times: 2, lines: ['Então me diz…']},
      {title: 'Verso 3', chords: 'G7M Em7', times: 4, lines: [], exception: 'Feche com C → Cm.'},
      {title: 'Segundo refrão', chords: 'G Bm C Cm', times: 2, lines: [],
        exception: 'G7 na 1ª volta, G na 2ª. Feche em G7M.'},
      {title: 'Retorno', lines: [], note: 'Solo como verso → verso 3 → refrão 2× → G7M'},
      {title: 'Final', chords: 'G Em7 Em7M Em7 C Cm', times: 2, lines: [],
        note: 'Use C no lugar do C9 da intro.'}
    ]
  },
  {
    name: 'Natiruts Reggae Power', artist: 'Natiruts', key: 'F#m',
    slug: 'natiruts/natiruts-reggae-power', loop: 'F#m C#m7 Bm7 E',
    sections: [
      {title: 'Introdução', times: 2, lines: []},
      {title: 'Verso 1', times: 1, lines: ['Quando a noite…']},
      {title: 'Virada', chords: 'F#m C#m7', lines: [], exception: 'Volte direto a F#m.'},
      {title: 'Refrão', times: 4, lines: ['Natiruts reggae power chegou…']},
      {title: 'Verso 2', times: 2, lines: ['Sintonize…']},
      {title: 'Ponte', times: 4, lines: ['Não chora…']},
      {title: 'Refrão final', times: 8, lines: [], note: 'Marque os acentos após as voltas 2, 6 e 8.'}
    ]
  }
]
