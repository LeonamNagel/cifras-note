// Estilo de cada artista do catálogo, para as sugestões e os filtros. Um
// artista pode ter mais de um. A marcação feita pela pessoa na música soma.
const byStyle={
  'Reggae e praia':['Armandinho','Bob Marley','Cidade Negra','Dazaranha','Jack Johnson','Jason Mraz','Maneva','Maskavo','Natiruts','Planta e Raiz','Ponto De Equilibrio'],
  'Rock nacional':['Acústicos & Valvulados','Barão Vermelho','Biquini Cavadão','CPM 22','Cachorro Grande','Cazuza','Charlie Brown Jr.','Cidadão Quem','Cássia Eller','Duca Leindecker','Engenheiros do Hawaii','Frejat','Humberto Gessinger','Kiko Zambianchi','Legião Urbana','Lobão','Los Hermanos','Nando Reis','Nenhum de Nós','O Rappa','O Surto','Os Mutantes','Os Paralamas do Sucesso','Pouca Vogal','Raimundos','Raul Seixas','Rita Lee','Skank','Titãs'],
  'Rock gaúcho':['Acústicos & Valvulados','Cachorro Grande','Cidadão Quem','Duca Leindecker','Engenheiros do Hawaii','Humberto Gessinger','Nenhum de Nós','Pouca Vogal'],
  'Pop nacional':['Gabriel O Pensador','Kid Abelha','Leoni','Lulu Santos','Nando Reis','Papas da Língua','Skank'],
  'MPB':['Alceu Valença','Cássia Eller','Elba Ramalho','Gilberto Gil','Gilsons','Jorge Ben Jor','Los Hermanos','Rubel','Seu Jorge','Tim Maia','Tribalistas'],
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

// Clima de cada música, escolhido à mão. Uma música pode ter mais de um, e a
// marcação feita pela pessoa soma. Cada linha traz o artista e os nomes dela.
const byMood={
  'Todo mundo canta':`
    los-hermanos: anna-julia ultimo-romance o-vencedor a-flor sentimental
    armandinho: desenho-de-deus semente outra-vida
    natiruts: presente-de-um-beija-flor liberdade-pra-dentro-da-cabeca quero-ser-feliz-tambem voce-me-encantou-demais
    nando-reis: all-star por-onde-andei relicario
    os-paralamas-do-sucesso: meu-erro oculos lanterna-dos-afogados aonde-quer-que-eu-va
    skank: vamos-fugir vou-deixar garota-nacional jackie-tequila te-ver sutilmente e-uma-partida-de-futebol
    charlie-brown-jr: proibida-pra-mim ceu-azul so-os-loucos-sabem dias-de-luta-dias-de-gloria zoio-de-lula
    maskavo: um-anjo-do-ceu
    planta-e-raiz: com-certeza
    falamansa: xote-dos-milagres rindo-toa xote-da-alegria
    nenhum-de-nos: camila o-astronauta-de-marmore
    dominguinhos: eu-so-quero-um-xodo
    alceu-valenca: la-belle-du-jour morena-tropicana anunciacao
    elba-ramalho: banho-de-cheiro chao-de-giz
    o-rappa: pescador-de-ilusoes anjos minha-alma me-deixa
    tribalistas: velha-infancia ja-sei-namorar
    cazuza: exagerado o-tempo-nao-para codinome-beija-flor
    papas-na-lingua: eu-sei
    kid-abelha: como-eu-quero lagrimas-chuva pintura-intima na-rua-na-chuva-na-fazenda
    engenheiros-do-hawaii: infinita-highway- pra-ser-sincero o-papa-pop somos-quem-podemos-ser refrao-de-bolero
    titas: e-preciso-saber-viver sonifera-ilha enquanto-houver-sol epitafio marvin flores
    barao-vermelho: por-voce bete-balanco pro-dia-nascer-feliz puro-extase
    tim-maia: gostava-tanto-de-voce primavera nao-quero-dinheiro o-descobridor-dos-sete-mares me-de-motivo
    jorge-ben-jor: mas-que-nada pais-tropical taj-mahal chove-chuva
    lobao: me-chama vida-louca-vida
    frejat: amor-pra-recomecar segredos
    kiko-zambianchi: primeiros-erros
    leoni: garotos-ii-o-outro-lado so-pro-meu-prazer
    o-surto: a-cera
    banda-eva: pequena-eva beleza-rara arere
    so-pra-contrariar: depois-do-prazer essa-tal-liberdade que-se-chama-amor domingo
    raca-negra: cheia-de-manias e-tarde-demais cigana
    belo: perfume farol-das-estrelas
    gilberto-gil: palco esperando-na-janela andar-com-fe aquele-abraco
    cpm-22: um-minuto-para-fim-do-mundo dias-atras tarde-de-outubro
    cidade-negra: onde-voce-mora a-estrada firmamento girassol
    legiao-urbana: tempo-perdido quase-sem-quere sera pais-filhos eduardo-monica faroeste-caboclo que-pais-e-esse geracao-coca-cola
    cassia-eller: malandragem o-segundo-sol por-enquanto
    lulu-santos: tempos-modernos toda-forma-de-amor como-uma-onda um-certo-alguem
    biquini-cavadao: vento-ventania janaina timidez
    ivete-sangalo: sorte-grande poeira quando-chuva-passar se-eu-nao-te-amasse-tanto-assim
    seu-jorge: burguesinha amiga-da-minha-mulher mina-do-condominio e-isso-ai carolina
    raimundos: mulher-de-fases a-mais-pedida i-saw-you-saying-that-you-say-that-you-saw
    raul-seixas: maluco-beleza cowboy-fora-da-lei metamorfose-ambulante medo-da-chuva gita tente-outra-vez sociedade-alternativa
    rita-lee: mania-de-voce ovelha-negra lanca-perfume erva-venenosa doce-vampiro
    adoniran-barbosa: trem-das-onze
    the-beatles: let-it-be hey-jude twist-and-shout- yellow-submarine all-you-need-is-love strawberry-fields-forever
    oasis: wonderwall dont-look-back-in-anger
    bob-marley: no-woman-no-cry three-little-birds is-this-love
    creedence-clearwater-revival: have-you-ever-seen-the-rain
    4-non-blondes: whats-up
    the-eagles: hotel-california
    king-ben-e: stand-by-me
    guns-n-roses: knocking-on-heavens-door sweet-child-omine
    the-cranberries: zombie
    bon-jovi: its-my-life
    pearl-jam: last-kiss
    jason-mraz: im-yours`,
  'Acústico e tranquilo':`
    los-hermanos: ultimo-romance sentimental o-velho-o-moco conversa-de-botas-batidas casa-pre-fabricada veja-bem-meu-bem de-onde-vem-calma
    rubel: quando-bate-aquela-saudade partilhar colegio
    armandinho: desenho-de-deus analua lua-cheia casinha versos-simples balanco-da-rede
    natiruts: presente-de-um-beija-flor em-paz leve-com-voce serei-luz andei-so
    nando-reis: por-onde-andei pra-voce-guardei-amor relicario n espatodea de-janeiro-janeiro luz-dos-olhos sei as-coisas-tao-mais-lindas
    os-paralamas-do-sucesso: aonde-quer-que-eu-va cuide-bem-do-seu-amor quase-um-segundo tendo-lua
    skank: sutilmente resposta dois-rios balada-do-amor-inabalavel tanto cancao-noturna amores-imperfeitos
    charlie-brown-jr: ceu-azul so-os-loucos-sabem como-tudo-deve-ser
    maskavo: asas folhas-secas
    falamansa: medo-de-escuro
    cidadao-quem: pinhal os-segundos girassois dia-especial ao-fim-de-tudo
    duca-leindecker: iceberg ate-aqui tudo-que-se-tem
    pouca-vogal: depois-da-curva tententender ate-fim pra-quem-gosta-de-nos a-forca-do-silencio
    humberto-gessinger: de-fe sua-graca
    nenhum-de-nos: voce-vai-lembrar-de-mim amanha-ou-depois
    dominguinhos: de-volta-pro-aconchego gostoso-demais lamento-sertanejo tenho-sede
    alceu-valenca: la-belle-du-jour taxi-lunar
    elba-ramalho: chao-de-giz dia-branco ai-que-saudade-de-oce
    tribalistas: velha-infancia vilarejo depois
    maneva: lembrancas luz-que-me-traz-paz
    gilsons: varias-queixas devagarinho pra-gente-acordar
    cazuza: codinome-beija-flor poema faz-parte-do-meu-show o-mundo-um-moinho minha-flor-meu-bebe
    papas-na-lingua: eu-sei lua-cheia
    engenheiros-do-hawaii: refrao-de-bolero piano-bar parabolica pra-ser-sincero perfeita-simetria
    titas: epitafio pra-dizer-adeus os-cegos-do-castelo enquanto-houver-sol
    barao-vermelho: o-poeta-esta-vivo amor-meu-grande-amor
    tim-maia: azul-da-cor-do-mar
    jorge-ben-jor: por-causa-de-voce-menina que-pena
    lobao: chorando-no-campo por-tudo-que-for me-chama
    frejat: segredos
    leoni: fotografia 50-receitas temporada-das-flores
    gilberto-gil: a-paz drao esoterico
    cidade-negra: firmamento
    legiao-urbana: hoje-noite-nao-tem-luar vento-no-litoral monte-castelo giz pais-filhos
    cassia-eller: por-enquanto o-segundo-sol 1o-de-julho
    lulu-santos: apenas-mais-uma-de-amor certas-coisas como-uma-onda
    ivete-sangalo: a-lua-que-eu-te-dei se-eu-nao-te-amasse-tanto-assim
    seu-jorge: felicidade e-isso-ai pra-rua-me-levar quem-nao-quer-sou-eu
    raul-seixas: maluco-beleza medo-da-chuva coisas-do-coracao
    rita-lee: coisas-da-vida ovelha-negra menino-bonito minha-vida-in-my-life
    mutantes: baby balada-do-louco
    the-beatles: let-it-be yesterday here-comes-the-sun-483 in-my-life across-the-universe blackbird michelle norwegian-wood and-i-love-her something strawberry-fields-forever i-will here-there-and-everywhere if-fell julia two-of-us ill-follow-the-sun till-there-was-you ive-just-seen-face now-and-then
    guns-n-roses: patience
    nirvana: about-girl polly
    red-hot-chili-peppers: road-trippin my-friends
    green-day: good-riddance-time-of-your-life wake-me-up-when-september-ends
    oasis: wonderwall half-the-world-away songbird stop-crying-your-heart-out
    foo-fighters: walking-after-you big-me
    creed: one-last-breath
    evanescence: my-immortal
    3-doors-down: here-without-you
    audioslave: i-am-the-highway
    goo-goo-dolls: iris
    lifehouse: you-and-me
    james-blunt: youre-beautiful
    black-sabbath: changes planet-caravan
    ozzy-osbourne: dreamer
    the-white-stripes: were-going-to-be-friends
    snow-patrol: chasing-cars
    keane: somewhere-only-we-know
    bob-marley: redemption-song no-woman-no-cry
    coldplay: the-scientist yellow
    ed-sheeran: perfect thinking-out-loud
    jack-johnson: better-together upside-down
    jason-mraz: im-yours
    ben-harper: diamonds-on-the-inside
    pink-floyd: wish-you-were-here mother pigs-on-the-wing nobody-home
    queen: love-of-my-life
    scorpions: wind-of-change
    rem: losing-my-religion
    metallica: nothing-else-matters
    limp-bizkit: behind-blue-eyes
    led-zeppelin: tangerine going-to-california thank-you
    yeah-yeah-yeahs: maps`,
  'Nostalgia dos anos 90 e 2000':`
    los-hermanos: anna-julia o-vencedor cara-estranho ultimo-romance a-flor sentimental todo-carnaval-tem-seu-fim alem-do-que-se-ve
    armandinho: desenho-de-deus semente outra-noite-que-se-vai ursinho-de-dormir folha-de-bananeira rosa-norte
    natiruts: presente-de-um-beija-flor liberdade-pra-dentro-da-cabeca andei-so deixa-menino-jogar
    nando-reis: all-star por-onde-andei relicario do-seu-lado
    os-paralamas-do-sucesso: uma-brasileira aonde-quer-que-eu-va lourinha-bombril ela-disse-adeus cuide-bem-do-seu-amor
    skank: garota-nacional jackie-tequila te-ver esmola e-uma-partida-de-futebol tao-seu resposta balada-do-amor-inabalavel vou-deixar dois-rios vamos-fugir amores-imperfeitos acima-do-sol
    charlie-brown-jr: proibida-pra-mim o-coro-vai-come-730 quinta-feira tudo-que-ela-gosta-de-escutar zoio-de-lula te-levar confisco nao-serio rubao-o-dono-do-mundo lugar-ao-sol papo-reto so-por-uma-noite vicios-virtudes ela-vai-voltar
    dazaranha: vagabundo-confesso
    maskavo: um-anjo-do-ceu asas
    planta-e-raiz: com-certeza aquele-lugar
    falamansa: xote-dos-milagres rindo-toa xote-da-alegria avisa xote-universitario confidencia
    cidadao-quem: pinhal dia-especial os-segundos
    nenhum-de-nos: voce-vai-lembrar-de-mim amanha-ou-depois
    o-rappa: minha-alma anjos pescador-de-ilusoes o-que-sobrou-do-ceu vapor-barato me-deixa
    tribalistas: velha-infancia ja-sei-namorar
    cachorro-grande: sinceramente voce-nao-sabe-que-perdeu
    papas-na-lingua: eu-sei blusinha-branca vem-pra-ca
    acusticos-e-valvulados: fim-de-tarde-com-voce remedio milesima-cancao-de-amor
    kid-abelha: na-rua-na-chuva-na-fazenda nada-sei
    engenheiros-do-hawaii: parabolica o-papa-pop eu-que-nao-amo-voce surfando-karmas-dna pra-ser-sincero
    titas: pra-dizer-adeus e-preciso-saber-viver epitafio enquanto-houver-sol os-cegos-do-castelo porque-eu-sei-que-amor
    barao-vermelho: por-voce puro-extase o-poeta-esta-vivo meus-bons-amigos vem-quente-que-eu-estou-fervendo
    frejat: amor-pra-recomecar segredos homem-nao-chora
    kiko-zambianchi: primeiros-erros
    leoni: garotos-ii-o-outro-lado 50-receitas
    o-surto: a-cera
    banda-eva: beleza-rara vem-meu-amor arere alo-paixao me-abraca
    so-pra-contrariar: depois-do-prazer essa-tal-liberdade que-se-chama-amor domingo mineirinho interfone
    raca-negra: cheia-de-manias e-tarde-demais cigana doce-paixao deus-me-livre
    belo: tua-boca farol-das-estrelas perfume reinventar desafio
    gilberto-gil: esperando-na-janela
    cpm-22: um-minuto-para-fim-do-mundo dias-atras nao-sei-viver-sem-ter-voce tarde-de-outubro regina-lets-go irreversivel
    cidade-negra: onde-voce-mora a-estrada firmamento girassol pensamento querem-meu-sangue o-ere
    legiao-urbana: hoje-noite-nao-tem-luar o-teatro-dos-vampiros vento-no-litoral giz
    cassia-eller: o-segundo-sol malandragem ect palavras-ao-vento gatas-extraordinarias 1o-de-julho
    biquini-cavadao: vento-ventania janaina quanto-tempo-demora-um-mes
    ivete-sangalo: sorte-grande flor-do-reggae quando-chuva-passar se-eu-nao-te-amasse-tanto-assim a-lua-que-eu-te-dei poeira
    gabriel-pensador: cachimbo-da-paz 2345meia78 astronauta ate-quando palavras-repetidas
    seu-jorge: carolina e-isso-ai tive-razao burguesinha mina-do-condominio
    raimundos: mulher-de-fases a-mais-pedida reggae-do-manero i-saw-you-saying-that-you-say-that-you-saw aquela eu-quero-ver-oco selim 20-poucos-anos
    rita-lee: erva-venenosa amor-sexo reza
    guns-n-roses: dont-cry november-rain yesterdays
    nirvana: smells-like-teen-spirit come-as-you-are lithium in-bloom heart-shaped-box the-man-who-sold-the-world
    red-hot-chili-peppers: under-the-bridge californication otherside scar-tissue by-the-way snow-hey-oh dani-california cant-stop the-zephyr-song
    green-day: boulevard-of-broken-dreams wake-me-up-when-september-ends good-riddance-time-of-your-life basket-case when-come-around american-idiot holiday minority
    oasis: wonderwall dont-look-back-in-anger live-forever champagne-supernova stop-crying-your-heart-out stand-by-me
    foo-fighters: everlong times-like-these best-of-you learn-to-fly my-hero
    blink-182: i-miss-you all-the-small-things first-date whats-my-age-again- adams-song dammit always
    linkin-park: in-the-end numb what-ive-done shadow-of-the-day breaking-the-habit
    pearl-jam: last-kiss black alive even-flow better-man
    system-of-a-down: lonely-day aerials chop-suey toxicity
    creed: one-last-breath with-arms-wide-open my-sacrifice
    evanescence: my-immortal bring-me-to-life
    3-doors-down: here-without-you kryptonite
    audioslave: like-stone be-yourself
    simple-plan: perfect welcome-to-my-life
    goo-goo-dolls: iris
    hoobastank: the-reason
    lifehouse: you-and-me
    the-calling: wherever-you-will-go
    offspring: why-dont-you-get-a-job
    james-blunt: youre-beautiful
    avril-lavigne: complicated
    the-strokes: last-nite someday reptilia
    the-killers: mr-brightside somebody-told-me
    the-white-stripes: seven-nation-army
    franz-ferdinand: take-me-out
    snow-patrol: chasing-cars
    keane: somewhere-only-we-know
    travis: sing
    the-verve: bitter-sweet-symphony
    the-kooks: naive
    kaiser-chiefs: ruby
    jet: are-you-gonna-be-my-girl
    coldplay: yellow the-scientist viva-la-vida
    jack-johnson: upside-down
    jason-mraz: im-yours
    radiohead: creep
    the-cranberries: zombie
    4-non-blondes: whats-up
    scorpions: wind-of-change
    rem: losing-my-religion
    bon-jovi: its-my-life
    aerosmith: i-dont-want-to-miss-a-thing
    metallica: nothing-else-matters
    limp-bizkit: behind-blue-eyes
    puddle-of-mudd: blurry
    yeah-yeah-yeahs: maps`,
  'Românticas':`
    los-hermanos: ultimo-romance sentimental veja-bem-meu-bem a-flor anna-julia
    rubel: quando-bate-aquela-saudade partilhar
    armandinho: desenho-de-deus semente amor-vem-ca ainda-gosto-de-voce pela-cor-do-teu-olho mas-eu-gosto-dela amor-de-primavera anjo-do-ceu eu-juro desses-olhos
    natiruts: voce-me-encantou-demais me-namora presente-de-um-beija-flor
    nando-reis: all-star pra-voce-guardei-amor relicario de-janeiro-janeiro luz-dos-olhos sou-dela as-coisas-tao-mais-lindas so-posso-dizer muito-estranho sei resposta
    os-paralamas-do-sucesso: aonde-quer-que-eu-va cuide-bem-do-seu-amor romance-ideal me-liga quase-um-segundo sempre-te-quis mensagem-de-amor o-amor-nao-sabe-esperar
    skank: sutilmente resposta ainda-gosto-dela te-ver balada-do-amor-inabalavel tanto tao-seu amores-imperfeitos
    charlie-brown-jr: proibida-pra-mim te-levar ela-vai-voltar ceu-azul
    maskavo: um-anjo-do-ceu mais-linda
    planta-e-raiz: de-voce-so-quero-amor a-dois-passos-do-paraiso
    falamansa: confidencia
    dominguinhos: gostoso-demais de-volta-pro-aconchego eu-so-quero-um-xodo
    alceu-valenca: la-belle-du-jour flor-de-tangerina
    elba-ramalho: ai-que-saudade-de-oce bate-coracao frisson dia-branco
    bicho-de-pe: nosso-xote doce-mel
    tribalistas: velha-infancia alianca ja-sei-namorar
    maneva: seja-para-mim lembrancas o-destino-nao-quis
    gilsons: varias-queixas love-love
    cazuza: exagerado codinome-beija-flor faz-parte-do-meu-show eu-preciso-dizer-que-eu-te-amo todo-amor-que-houver-nessa-vida o-nosso-amor-gente-inventa minha-flor-meu-bebe
    papas-na-lingua: eu-sei lua-cheia
    acusticos-e-valvulados: fim-de-tarde-com-voce milesima-cancao-de-amor
    kid-abelha: como-eu-quero nada-por-mim lagrimas-chuva na-rua-na-chuva-na-fazenda grand-hotel
    engenheiros-do-hawaii: refrao-de-bolero pra-ser-sincero piano-bar eu-que-nao-amo-voce perfeita-simetria
    titas: pra-dizer-adeus porque-eu-sei-que-amor
    barao-vermelho: por-voce amor-meu-grande-amor enquanto-ela-nao-chegar
    tim-maia: gostava-tanto-de-voce primavera voce um-dia-de-domingo me-de-motivo nao-quero-dinheiro
    jorge-ben-jor: que-pena por-causa-de-voce-menina
    lobao: me-chama por-tudo-que-for
    frejat: amor-pra-recomecar segredos so-voce tunel-do-tempo
    leoni: garotos-ii-o-outro-lado so-pro-meu-prazer 50-receitas fotografia
    banda-eva: me-abraca alo-paixao vem-meu-amor
    so-pra-contrariar: depois-do-prazer essa-tal-liberdade que-se-chama-amor domingo interfone
    raca-negra: cheia-de-manias e-tarde-demais quando-te-encontrei doce-paixao jeito-felino
    belo: tua-boca reinventar farol-das-estrelas perfume desafio
    gilberto-gil: drao
    cpm-22: nao-sei-viver-sem-ter-voce
    cidade-negra: onde-voce-mora girassol
    legiao-urbana: quase-sem-quere hoje-noite-nao-tem-luar monte-castelo
    cassia-eller: palavras-ao-vento
    lulu-santos: apenas-mais-uma-de-amor um-certo-alguem o-ultimo-romantico certas-coisas toda-forma-de-amor
    biquini-cavadao: timidez quanto-tempo-demora-um-mes
    ivete-sangalo: quando-chuva-passar se-eu-nao-te-amasse-tanto-assim a-lua-que-eu-te-dei
    ponto-de-equilibrio: estar-com-voce
    seu-jorge: e-isso-ai seu-olhar pra-rua-me-levar quem-nao-quer-sou-eu tive-razao
    raimundos: a-mais-pedida
    raul-seixas: tu-es-mdc-da-minha-vida coisas-do-coracao
    rita-lee: mania-de-voce desculpe-aue caso-serio baila-comigo doce-vampiro menino-bonito
    mutantes: a-minha-menina
    the-beatles: all-my-loving something girl michelle and-i-love-her i-want-to-hold-your-hand love-me-do here-there-and-everywhere if-fell i-will till-there-was-you do-you-want-to-know-secret this-boy oh-darling
    guns-n-roses: patience sweet-child-omine dont-cry november-rain since-i-dont-have-you
    oasis: wonderwall songbird stand-by-me
    foo-fighters: walking-after-you big-me
    blink-182: i-miss-you always
    goo-goo-dolls: iris
    hoobastank: the-reason
    lifehouse: you-and-me
    the-calling: wherever-you-will-go
    3-doors-down: here-without-you
    james-blunt: youre-beautiful
    snow-patrol: chasing-cars
    bob-marley: is-this-love stir-it-up
    coldplay: yellow
    ed-sheeran: perfect thinking-out-loud
    jack-johnson: better-together
    jason-mraz: im-yours
    queen: love-of-my-life
    aerosmith: i-dont-want-to-miss-a-thing
    king-ben-e: stand-by-me
    yeah-yeah-yeahs: maps
    led-zeppelin: thank-you all-my-love`
}
export const moods=Object.keys(byMood)
const feelings=new Map()
for(const [mood,text] of Object.entries(byMood))for(const row of text.trim().split('\n')){
  const [path,names]=row.trim().split(': ')
  for(const name of names.split(' '))feelings.set(path+'/'+name,[...(feelings.get(path+'/'+name) || []),mood])
}
export const moodSongs=[...feelings.keys()]
export const moodsOf=song=>feelings.get(song.slug) || []
