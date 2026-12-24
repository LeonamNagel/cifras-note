// O reconhecedor de voz ouve um idioma por vez. Ouvir inglês em português perde
// quase todos os versos, então o idioma sai da letra quando ninguém escolheu.
const portuguese=new Set('que não nao eu você voce de do da um uma pra para meu minha com se é por mas em no na os as quando tudo mais'.split(' '))
const english=new Set("the you and i to my it in is of that your i'm don't all be on we for with so but when can just know".split(' '))
// Verso repetido conta uma vez, e o na na na de um coro não é português.
export function detectLanguage(lines){
  let balance=0,last=''
  for(const word of [...new Set(lines)].join(' ').toLowerCase().replaceAll('’',"'").match(/[\p{L}']+/gu) || []){
    if(word===last)continue
    last=word
    if(portuguese.has(word))balance--
    if(english.has(word))balance++
  }
  return balance>0?'en-US':'pt-BR'
}
