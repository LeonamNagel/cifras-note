// Desenhos conferidos à mão, para as músicas em que a forma que se toca não é
// a que o app escolheria. Vêm antes das formas automáticas.
// Casas e dedos da 6ª à 1ª corda. x é corda abafada, 0 é solta e sem dedo.
// 'A>B' é a forma de B só quando ele vem logo depois de A, na mesma linha.
const read=text=>[...text].map(c=>c==='x'?-1:Number(c))
const drawings=list=>Object.fromEntries(Object.entries(list).map(([chord,[frets,fingers]])=>
  [chord,{frets:read(frets),fingers:read(fingers)}]))

export const formas={
  // Da videoaula do Cifra Club, 8Za8EcuMrUE. Quase todos são o baixo e mais três
  // cordas, com a mesma mão andando pelo braço.
  'cazuza/eu-preciso-dizer-que-eu-te-amo':drawings({
    'Am7':['5x55xx','203400'],'G#4+(7M)':['4x553x','203410'],'E/G#':['4x245x','201340'],
    'Fm6':['1x011x','200340'],'Bb7(9)':['x1011x','020340'],'C7M':['8x998x','103420'],
    'C6(9)':['8x778x','201130'],'Gm':['3x033x','200340'],'G#6':['4x354x','201430'],
    'A#6':['6x576x','201430'],'C7M(9)':['x3243x','021430'],'F7M':['1x221x','103420'],
    'Dm7(9)':['x5355x','021340'],'G7(13)':['3x345x','102340']}),
  // O mesmo desenho do Cifra Club: Am7 com mais um dedo no baixo.
  'cazuza/eu-preciso-dizer-que-eu-te-amo/simplificada':drawings({
    'Am7/G#':['402010','302010']}),
  // Sem pestana. Fm6, Bb7(9) e Gm são a mesma mão. G#5 e A#5 também.
  'cazuza/eu-preciso-dizer-que-eu-te-amo/simplificada--facil':drawings({
    'Am7/G#':['402010','302010'],'Fm6':['1x011x','200340'],'Bb7(9)':['x1011x','020340'],
    'Gm':['3x033x','200340'],'G#5':['466xxx','134000'],'A#5':['688xxx','134000']}),
  // Da videoaula do Cifra Club, nXmSVU6RQXQ: Lá aberto e o resto com pestana.
  'tim-maia/gostava-tanto-de-voce':drawings({
    'A7M':['x02120','002130'],'E7(4/9)':['x77777','011111'],
    'Bm7':['x24232','013121'],'C#m7':['x46454','013121']}),
  // Só a corda sol anda: 6, 5, 4. A pestana e os outros dedos ficam. No C#m7M,
  // o dedo 2 deita e segura as cordas sol e si.
  'the-beatles/all-my-loving':drawings({
    'C#m':['x46654','013421'],'C#m7M':['x46554','013221'],'C#m7M>E':['0x6454','003121']}),
  // A mesma descida com capo na 2ª casa, e o D sai aberto.
  'the-beatles/all-my-loving/simplificada':drawings({
    'Bm':['x24432','013421'],'Bm7M':['x24332','013221']})
}
