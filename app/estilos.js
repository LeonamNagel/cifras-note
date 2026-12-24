// Estilo de cada artista do catálogo, para as sugestões e os filtros. Um
// artista pode ter mais de um. A marcação feita pela pessoa na música soma.
const byStyle={
  'Reggae e praia':['Armandinho','Bob Marley','Cidade Negra','Dazaranha','Jack Johnson','Jason Mraz','Maneva','Maskavo','Natiruts','Planta e Raiz','Ponto De Equilibrio'],
  'Rock nacional':['Acústicos & Valvulados','Barão Vermelho','Biquini Cavadão','CPM 22','Cachorro Grande','Cazuza','Charlie Brown Jr.','Cidadão Quem','Cássia Eller','Duca Leindecker','Engenheiros do Hawaii','Frejat','Humberto Gessinger','Kiko Zambianchi','Legião Urbana','Lobão','Nando Reis','Nenhum de Nós','O Rappa','O Surto','Os Mutantes','Os Paralamas do Sucesso','Pouca Vogal','Raimundos','Raul Seixas','Rita Lee','Skank','Titãs'],
  'Rock gaúcho':['Acústicos & Valvulados','Cachorro Grande','Cidadão Quem','Duca Leindecker','Engenheiros do Hawaii','Humberto Gessinger','Nenhum de Nós','Pouca Vogal'],
  'Pop nacional':['Gabriel O Pensador','Kid Abelha','Leoni','Lulu Santos','Nando Reis','Papas da Língua','Skank'],
  'MPB':['Alceu Valença','Cássia Eller','Elba Ramalho','Gilberto Gil','Gilsons','Jorge Ben Jor','Seu Jorge','Tim Maia','Tribalistas'],
  'Samba e pagode':['Adoniran Barbosa','Belo','Raça Negra','Só Pra Contrariar (SPC)'],
  'Forró e xote':['Bicho de Pé','Dominguinhos','Falamansa','João Gomes'],
  'Axé':['Banda Eva','Ivete Sangalo'],
  'Rock internacional':['3 Doors Down','4 Non Blondes','Aerosmith','Arctic Monkeys','Audioslave','Black Sabbath','Blink-182','Bon Jovi','Coldplay','Creed','Creedence Clearwater Revival','Eagles','Evanescence','Foo Fighters','Franz Ferdinand','Goo Goo Dolls','Green Day',"Guns N' Roses",'Hoobastank','Interpol','Iron Maiden','Jet','Kaiser Chiefs','Kings of Leon','Led Zeppelin','Lifehouse','Limp Bizkit','Linkin Park','Metallica','Nirvana','Oasis','Ozzy Osbourne','Pearl Jam','Pink Floyd','Puddle of Mudd','Queen','R.E.M.','Radiohead','Red Hot Chili Peppers','Scorpions','Simple Plan','Snow Patrol','System of a Down','The Beatles','The Calling','The Cranberries','The Killers','The Kooks','The Offspring','The Police','The Strokes','The Verve','The White Stripes','Travis','Two Door Cinema Club','U2','Yeah Yeah Yeahs'],
  'Pop internacional':['Avril Lavigne','Ben E. King','Ben Harper','Ed Sheeran','Foster the People','Jack Johnson','James Blunt','Jason Mraz','Keane','MGMT']
}
// Músicas que fogem do estilo do artista.
const extra={
  'ivete-sangalo/flor-do-reggae':['Reggae e praia'],
  'skank/vamos-fugir':['Reggae e praia'],
  'raimundos/reggae-do-manero':['Reggae e praia'],
  'gilberto-gil/a-novidade':['Reggae e praia'],
  'os-paralamas-do-sucesso/a-novidade':['Reggae e praia'],
  'o-rappa/me-deixa':['Reggae e praia'],
  'gilberto-gil/esperando-na-janela':['Forró e xote'],
  'elba-ramalho/bate-coracao':['Forró e xote'],
  'elba-ramalho/banho-de-cheiro':['Forró e xote'],
  'elba-ramalho/ai-que-saudade-de-oce':['Forró e xote']
}
export const styles=Object.keys(byStyle)
const artists=new Map()
for(const [style,names] of Object.entries(byStyle))for(const name of names)artists.set(name,[...(artists.get(name) || []),style])
export const known=name=>artists.has(name)
export const stylesOf=song=>[...new Set([...(artists.get(song.artist) || []),...(extra[song.slug] || [])])]
