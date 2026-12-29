// Acordes sem colchetes, inclusive baixos invertidos e extensões como 7M(9).
export function isChord(token) {
  // Não aceite o fechamento de uma extensão como delimitador de grupo.
  if (/[()]/.test(token) && /[()]/.test(token.replace(/\([^()]*\)/g, ''))) return false
  return /^[A-G][#b♯♭]?(?:maj|min|dim|sus|add|aug|omit|m|M|°|ø|º|Δ|[0-9()+#b♯♭-]|\/(?=\d))*(?:\/[A-G][#b♯♭]?)?$/.test(token)
}

function chordRow(line) {
  const tokens = []
  for (const match of line.matchAll(/[^\s,]+/g)) {
    if (/^(?:[|:]+|[-–—()*]|\((?:solo|final|pausa|passagem)\))$/i.test(match[0])) continue
    let chord = match[0].replace(/^\[|\]$/g, '')
    chord = chord.replace(/[*.]$/, '').replace(/^\(/, '')
    if (!isChord(chord)) chord = chord.replace(/\)$/, '')
    if (!isChord(chord)) return null
    tokens.push({chord, column: match.index})
  }
  return tokens.length ? tokens : null
}

// Calcule as posições na letra original, mesmo quando vários acordes
// ultrapassam a última palavra e precisam ficar juntos no fim da linha.
function align(tokens, lyric) {
  let result = '', from = 0
  const first = lyric.search(/\S/)
  for (const {chord, column} of tokens) {
    // Uma entrada instrumental antes da primeira sílaba precisa de espaço
    // próprio. Só a coluna comum às duas linhas é recuo tipográfico.
    if (column < first) {
      result += '[' + chord + '] '
      from = first
      continue
    }
    let at = Math.min(column, lyric.length)
    while (at < lyric.length && /\s/.test(lyric[at])) at++
    result += lyric.slice(from, at)
    if (at === lyric.length && at === from) result += ' '
    result += '[' + chord + ']'
    from = at
  }
  return (result + lyric.slice(from)).trim()
}

function heading(line) {
  const match = line.trim().match(/^\[([^\]]+)\]\s*:?\s*(.*)$/)
  if (match && !isChord(match[1])) return {title: match[1].trim(), rest: match[2]}
  const solo = line.trim().match(/^\(solo sobre\s+(.+?)\s*\)$/i)
  if (solo && chordRow(solo[1])) return {title:'Solo',rest:solo[1]}
  const part = line.trim().match(/^\((base do solo|solo|final(?: do verso)?|passagem|assovio|metais|guitarra(?: base| solo)?)\)\s*(.*)$/i)
  if (part && (!part[2] || chordRow(part[2]))) return {title:part[1],rest:part[2]}
  const tail = line.trim().match(/^final\s+(\(.+\)(?:\s*\d+[x×])?)$/i)
  if (tail && chordRow(tail[1].replace(/\d+[x×]$/i,''))) return {title:'Final',rest:tail[1]}
  const label = line.trim().match(/^((?:rep(?:ete|ita) (?:a |o )?)?(?:intro(?:dução)?(?: solo)?|estrofe|verso|(?:variação \d+ do |pré[- ]?)?(?:refrão|chorus)(?: final)?|ponte|(?:base )?solo(?: intro| de baixo)?|interlúdio|final|últimos \d+ acordes|(?:primeira|segunda|terceira) parte)(?:\s*\d+[x×]?)?)\s*(?::\s*(.*))?$/i)
  if (label) return {title: label[1].trim(), rest: label[2] || ''}
}

// Cordas sem nome, com um traço ou uma barra a mais: "-|--7--", "B||x--12--"
// e linhas só de traços e casas.
const oddString = /^\s*(?:-\|.*-{2}|[a-g][#b]?\|{2}.*-{4}|[a-g][#b]?\|.*-{4}|(?=.{12})[-\d()/\\~hpbrx.\s]*-{4}[-\d()/\\~hpbrx.\s]*$)/i

// Retire as cordas antes de alinhar acordes com a linha seguinte.
export function withoutTabs(text) {
  const rows = text.split(/\r\n?|\n/)
  const kept = []
  const namedString = /^(?:[a-g][#b]?\s*\||\||[a-g][#b]?(?=--))\s*[-–—\d.x/\\~(][^|]*[-–—]/i
  const stringLine = {test: row => namedString.test(row) || oddString.test(row)}
  const tabLabel = /^(?:\[(?:tab(?:latura)?\b[^\]]*|solo(?: final)?)\]|parte \d+ de \d+|solo:?)$/i
  const tabCaption = /^(?:\d+|\[?guitarra\]?\s*\d+\]?|pré chorus \(\s*guitarra \d+\s*\)|solo de baixo|\(guitarra (?:solo|base)\)|\(solo\)|\(tablatura .+\))$/i
  const hasTabs = rows.some(row => stringLine.test(row.trim()))
  for (let row of rows) {
    if (/^\s*(-{4,}|\(pausa\))\s*$/i.test(row)) continue
    if (/^\s*(?:refrão|intro)\]\s*$/i.test(row)) row='['+row.trim()
    row = row.replace(/\s+conforme a tablatura abaixo:\s*$/i,'')
      .replace(/\s*<=\s*guitarra base\s*$/i,'')
      .replace(/\s*\(\d+ª parte do solo da intro\)\s*$/i,'')
      .replace(/^\s*\((intro|refrão|solo|variação|parte \d+[a-z]?|vocalização|repete (?:primeira parte|tudo))(\s*\d+x)?\)\s*/i,'[$1$2] ')
      .replace(/^(refrão:)\s*guitarra \d+ - riff da intro$/i,'$1')
      .replace(/^(refrão\s+\d+x)\s+vezes\s*$/i,'[$1]')
    if (hasTabs) {
      if (/^a base da música .*é tocada em .+,.*riff\s*$/i.test(row)) row = 'Obs: ' + row.split(',')[0]
      if (/^abaixo:\s*$/i.test(row) && /^Obs: a base da música/i.test(kept.at(-1))) continue
      if (/^\s*(?:\[dedilhados?\b.*\]|tab:.*|(?:[pima]\s+){3,}[pima]|parte \d+(?: de \d+)? \(com variação\)|guitarra \d\s*:|segundo solo\.|\(solo - toca .*\)|\(dedilhando\)|".*(?:\(1\/2\)|tem-se o riff:).*)\s*$/i.test(row)) continue
      if (/^\s*(?:(?:bend)?\([\d+/]+\)|pm)(?:\s|$)/i.test(row)) row = row.replace(/(?:bend)?\([\d+/]+\)|\bpm\b/gi,' ')
      row = row.replace(/^\[Violão\]\s*(\d+)\](\d+x)?$/i,'[Violão $1 $2]').replace(/\s+harm\.\s*$/i,'')
      row = row.replace(/^Com (\S+) e (\S+) \(com palm mute\)\.?$/i,'[Base] $1 $2')

      row = row.replace(/(?:^|\s)(?:P\.M|H\.N)[.\s]+$/i, '')
      if (/^(?:riif \d+|\(tabs?\)|violão \d+|parte \d+ de \d+ (?:\(variação\)|- variação))$/i.test(row.trim())) continue
    }
    // As legendas da digitação e setas de batida não são versos.
    if (hasTabs && /^(?:\[(?:tab(?:latura)?\b[^\]]*|parte \d+ de \d+)\]|parte \d+ de \d+|[↓↑\s]+|(?:P\.M\.|H\.N\.)[.\s]*)$/i.test(row.trim()) && row.trim()) continue
    // Preserve as colunas dos acordes à direita, mesmo em "[Riff 1  Bm".
    if (/\briff(?:\b|\d)/i.test(row)) {
      if (/^\s*\*?riff(?:\b|\d)/i.test(row) && !chordRow(row.replace(/^\s*riff\s*\d+\s*/i,''))) continue
      const bare = row.replace(/\(Riff\)\d+\)|(?<!\[)\bRiff\b(?:\s+\d+(?:\(abafado\))?)?/gi,m=>' '.repeat(m.length))
      if (chordRow(bare)) row = bare
      const base = row.match(/\briff\b.*\b(?:notas|acordes)\s+(.+?)\s*\)$/i)
      if (base && chordRow(base[1])) row = '[Base] ' + base[1]
      if (/^(?:riff(?:\s+\d+)?|note:.*\briff\b.*|\(.*\briff\b.*\))$/i.test(row.trim())) row = ''
      row = row.replace(/\[(?:tab\b[^\]]*?\b)?riff\b[^\]]*\]|\[riff\s+\d+[º°]?/gi,
        marker => ' '.repeat(marker.length))
    }
    if (!stringLine.test(row.trim())) {
      kept.push(row)
      continue
    }
    // Remova os títulos que ficaram sem conteúdo, preservando solos com acordes.
    while (kept.length && (!kept.at(-1).trim() || tabLabel.test(kept.at(-1).trim()) || tabCaption.test(kept.at(-1).trim()))) kept.pop()
    if (kept.length) kept.push('')
  }
  return kept.join('\n')
}

const instruction = /^\s*(?:repete tudo\s*$|a base do solo é|\*\(bate |\(capo(?:traste)?\s+\d|afinação:|obs\.?:|\(com .*distorção|(?:ao|na hora de) trocar .*\bacordes\b)/i

export function parse(text) {
  const sections = []
  let section
  function start(title) {
    section = {title: title || 'Estrofe ' + (sections.length + 1), lines: []}
    sections.push(section)
  }

  const rows = withoutTabs(text.normalize('NFC').replace(/[\u200b\ufeff]/g, '')).split('\n')
    .map(row => row.replace(/\t/g, '    ').trimEnd())
  function addLyric(line, tokens) {
    const count = line.match(/\s*\((\d+)[x×]\)\.?$/i)
    if (count && (section.lines.length || section.times)) start('Repetição')
    const text = count ? line.slice(0,count.index) : line
    section.lines.push(tokens ? align(tokens, text) : text.trim())
    if (!count) return
    section.times = Number(count[1])
    section = null
  }
  const repeat = /\s*\(?(\d+)[x×]\)?$/i
  for (let i = 0; i < rows.length; i++) {
    let line = rows[i]
    if (!line) {
      if (section?.lines.length || section?.chords) section = null
      continue
    }
    if (/^\(revisão\s*[-:].*\)$/i.test(line.trim())) continue
    if (instruction.test(line)) {
      const ending = line.match(/\(([^()]*)\)\s*$/)
      start('Na fonte')
      section.sourceNote = true
      if (ending && chordRow(ending[1])) {
        section.chords = chordRow(ending[1]).map(t=>t.chord).join(' ')
        line = line.slice(0,ending.index)
      }
      section.note = line.trim()
      if (/\bacordes\b/i.test(line) && /\bharmonia\b/i.test(rows[i+1]) && !heading(rows[i+1]) && !rows[i+1].includes('[')) {
        section.note += ' ' + rows[++i].trim()
      }
      section = null
      continue
    }
    const volta = line.trim().match(/^\[(\d+)[x×]\]$/i)
    const countOnly = line.trim().match(/^\((\d+)[x×]\)$/i)
    if (countOnly) {
      if (!section) start('Repetição')
      section.times = Number(countOnly[1])
      continue
    }
    if (volta && section) {
      section.times = Number(volta[1])
      continue
    }
    const header = heading(line)
    if (header) {
      const prefix = header.rest.match(/^(\d+)[x×]:\s*/i)
      const count = prefix || header.title.match(repeat)
      const title = header.title.replace(repeat, '').trim()
      if (/^(?:\(|\[\d+[º°]? (?:violão|guitarra))/i.test(line.trim()) && section && !section.chords && !section.lines.length) {
        section.title += ' · ' + title
      } else start(title)
      if (count) section.times = Number(count[1])
      line = header.rest.slice(prefix?.[0].length || 0)
      if (!line) continue
    }
    // A repetição pode terminar antes da sequência de saída.
    const group = line.trim().match(/^\((.+)\)\s*\(?(\d+)[x×]\)?\s+(.+)$/i)
    if (group && chordRow(group[1]) && chordRow(group[3])) {
      if (!header) start('Interlúdio')
      section.chords = chordRow(group[1]).map(t=>t.chord).join(' ')
      section.times = Number(group[2])
      start('Saída')
      section.chords = chordRow(group[3]).map(t=>t.chord).join(' ')
      continue
    }
    // Uma sequência entre parênteses antes da letra é a base da estrofe.
    const instrumental = line.trim().match(/^\(\s*(.+?)\s*\)\s*(?:\((\d+)[x×]\)|mais solo\s*\d*\.?)?$/i)
    if (instrumental && chordRow(instrumental[1])) {
      if (instrumental[2] && (section?.chords || section?.lines.length)) start('Interlúdio')
      if (!section) start(rows[i+1] && !heading(rows[i+1]) ? undefined : 'Interlúdio')
      const sequence = chordRow(instrumental[1]).map(t=>t.chord).join(' ')
      if (!section.lines.length && !section.chords) {
        section.chords = sequence
        if (instrumental[2]) section.times = Number(instrumental[2])
      } else section.lines.push(sequence)
      continue
    }
    if (!section) start()

    const ending = line.match(/^(.+?)\s+termina com (\S+)$/i)
    if (ending && chordRow(ending[1]) && isChord(ending[2])) line = ending[1] + ' ' + ending[2]
    const count = line.match(repeat)
    const tokens = chordRow(line.replace(repeat, ''))
    if (count && (tokens || (header && !line.replace(repeat, '')))) {
      if (section.chords || section.lines.length || section.times) start('Interlúdio')
      section.times = Number(count[1])
      if (!tokens) continue
    }
    if (!tokens) {
      addLyric(line)
      continue
    }

    const next = rows[i + 1]
    if (!header && !count && next && next.replace(repeat, '') && !instruction.test(next) && !heading(next) && !chordRow(next.replace(repeat, '')) && !/\[[A-G][^\]]*\]/.test(next)) {
      addLyric(rows[++i], tokens)
    } else {
      if (section.times && section.chords && !section.lines.length) start('Saída')
      const chords = tokens.map(t => t.chord).join(' ')
      if (!section.chords && !section.lines.length) section.chords = chords
      else section.lines.push(chords)
    }
  }
  // Os espaços e sublinhados da fonte servem de guia para os acordes.
  // Remova o preenchimento só depois de calcular suas posições.
  for (const item of sections) {
    item.lines = item.lines.map(line=>line.replace(/_+/g, '').replace(/\s+/g,' '))
  }
  return sections.filter(s => s.note || s.chords || s.lines.length || s.times || /refrão|volta|repita|repete/i.test(s.title))
}

// Limpeza para tocar: sem tablatura, sem riff e sem os acordes que só serviam
// de legenda da digitação. O arquivo original e parse() não mudam.
const tabRow = /^\s*(?:[a-g][#b]?\s*)?(?:\|\s*[-\d.x/\\~(]|-{3})/i
const tabPart = /^\W*(?:(?:repete )?partes? \d+(?: (?:a|e) \d+)* de \d+|(?:outras )?tabs?\b|tablatura|rii?f+s?\b[\s\d,e]*:?\W*$|(?:violão|guitarra|baixo) \d+\W*$|(?:violão|guitarra) \d+ \(|(?:solo|base|intro|dedilhado)(?: e)? riff|dedilhado\b.*:?$|\d+\W*$|abaixo:|guitarra ?\d+\]|pré chorus \(\s*guitarra)/i

function tidyRow(row) {
  if (/^[\s↓↑xX.|()-]*[↓↑][\s↓↑xX.|()-]*$/.test(row)) return null
  if (/^\s*\(.*\b(?:guitarra|violão|dedilh|cordas?|casas?)/i.test(row)) return null
  const named = row.match(/^\s*\[(?:tabs?|tablatura|dedilhados?)\s*(?:[-–:]|d[eoa]\s)?\s*([^\]]+)\]\s*$/i)
  if (named) return /\b(?:rii?f+|parte \d+ de|padrão|variação)\b/i.test(named[1]) ? null : {title: named[1].trim()}
  let text = row.replace(/^\s*intr(?:o|\.)?\s*:\s*/i, '[Intro] ')
    .replace(/\s*\|\s*(\d+)\s*[x×]\s*$/i, ' ($1x)')
    .replace(/^(.*\S)\s+[a-g]\|[-\d~].*$/i, '$1')
  if (!/^\s*\|/.test(text)) text = text.replace(/\s*\|\s*$/, '')
  if (/\brii?f+s?\b/i.test(text)) {
    // Guarde os acordes da linha e o nome da seção, sem a palavra riff.
    const label = text.match(/^\s*\[?\s*(intro|(?:base )?solo|base|ponte|refrão|final)\b/i)
    const rest = text.replace(/\[[^\]]*\brii?f+[^\]]*\]?|\(?\brii?f+s?\b(?:\s*\d+)?(?:\s*(?:e|,|-)\s*\d+)*\)?\s*:?/gi, m => ' '.repeat(m.length))
    const chords = rest.replace(/^\s*\[?\s*(?:intro|base|solo|ponte|refrão|final)(?:\s*(?:e|-)\s)?\s*(?:solo)?\s*:?/i, m => ' '.repeat(m.length))
    if (chordRow(chords.replace(/\s*\(?\d+[x×]\)?\s*$/i, ''))) text = label ? '[' + label[1] + '] ' + chords.trim() : chords
    else if (label && !/\p{L}/u.test(chords.replace(/[[\]]/g, ''))) return {title: label[1]}
    else return null
  }
  return tabPart.test(text) ? null : {text}
}

export function playable(source) {
  const rows = []
  for (const row of source.replace(/\t/g, '    ').split(/\r\n?|\n/)) {
    if (tabRow.test(row) || oddString.test(row)) rows.push({tab: true})
    else {
      const tidy = tidyRow(row)
      if (tidy) rows.push(tidy)
    }
  }
  const hasTabs = rows.some(row => row.tab)
  const out = []
  let title = '', at = 0, captions = [], sounds = false
  // Sem outros acordes na seção, os da tablatura são a única harmonia dela.
  function close(next) {
    // O mesmo título vem de novo com a letra: o da tablatura sobra.
    if (!sounds && captions.length && title && title === next) out.splice(at - 1)
    else if (!sounds && captions.length) out.splice(at, 0, captions.join(' '), '')
    captions = []
    sounds = false
  }
  rows.forEach((row, i) => {
    if (row.tab) return
    const head = row.title || heading(row.text)?.title
    if (head) {
      const name = head.replace(/\s*\(?\d+[x×]\)?$/i, '').toLowerCase()
      if (row.title && name === title) return
      close(name)
      title = name
      out.push(row.title ? '[' + row.title + ']' : row.text)
      at = out.length
      if (row.text && chordRow(heading(row.text).rest.replace(/\s*\(?\d+[x×]\)?$/i, ''))) sounds = true
      return
    }
    const chords = chordRow(row.text.replace(/\s*\(?\d+[x×]\)?$/i, ''))
    const next = rows.slice(i + 1).find(r => r.tab || r.title || r.text.trim())
    if (chords && next?.tab) {
      captions.push(chords.map(t => t.chord).join(' '))
      return
    }
    if (chords || /\[[A-G][^\]]*\]/.test(row.text)) sounds = true
    out.push(row.text)
  })
  close()
  return merge(parse(hasTabs ? 'E|---|\n' + out.join('\n') : out.join('\n')))
}

// Trechos seguidos só de acordes, sem título próprio, viram um só.
function merge(sections) {
  const result = []
  const bare = s => !s.times && !s.note && s.chords && s.lines.every(l => l.split(/\s+/).every(isChord))
  for (const part of sections) {
    const last = result.at(-1)
    if (last && /^Estrofe \d+$/.test(part.title) && bare(part) && bare(last)) last.lines.push(part.chords, ...part.lines)
    else if (part.chords || part.lines.length || part.note || part.times || !/^(?:intro|solo|base|tab)/i.test(part.title)) result.push(part)
  }
  return result.map((s, i) => /^Estrofe \d+$/.test(s.title) ? {...s, title: 'Estrofe ' + (i + 1)} : s)
}
