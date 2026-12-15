// Acordes sem colchetes, inclusive baixos invertidos e extensões como 7M(9).
export function isChord(token) {
  return /^[A-G][#b♯♭]?(?:maj|min|dim|sus|add|aug|omit|m|M|°|ø|º|Δ|[0-9()+#b♯♭-]|\/(?=\d))*(?:\/[A-G][#b♯♭]?)?$/.test(token)
}

function chordRow(line) {
  const tokens = []
  for (const match of line.matchAll(/\S+/g)) {
    if (/^(?:[|:]+|[-–—()]|\((?:solo|final)\))$/i.test(match[0])) continue
    const chord = match[0].replace(/^\[([^\]]+)\]$/, '$1')
    if (!isChord(chord)) return null
    tokens.push({chord, column: match.index})
  }
  return tokens.length ? tokens : null
}

// Calcule as posições na letra original, mesmo quando vários acordes
// ultrapassam a última palavra e precisam ficar juntos no fim da linha.
function align(tokens, lyric) {
  let result = '', from = 0
  for (const {chord, column} of tokens) {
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
  const label = line.trim().match(/^((?:intro(?:dução)?|estrofe|verso|(?:pré[- ]?)?refrão|ponte|solo|interlúdio|final|últimos \d+ acordes|(?:primeira|segunda|terceira) parte)(?:\s*\d+[x×]?)?)\s*(?::\s*(.*))?$/i)
  if (label) return {title: label[1].trim(), rest: label[2] || ''}
}

// Retire as cordas antes de alinhar acordes com a linha seguinte.
export function withoutTabs(text) {
  const rows = text.split(/\r\n?|\n/)
  const kept = []
  const stringLine = /^(?:[a-g][#b]?\s*\||\||[a-g][#b]?(?=--))\s*[-–—\d.x/\\~(][^|]*[-–—]/i
  const tabLabel = /^(?:\[(?:tab(?:latura)?\b[^\]]*|solo(?: final)?)\]|parte \d+ de \d+|solo:?)$/i
  const hasTabs = rows.some(row => stringLine.test(row.trim()))
  for (let row of rows) {
    // As legendas da digitação e setas de batida não são versos.
    if (hasTabs && /^(?:\[(?:tab(?:latura)?\b[^\]]*|parte \d+ de \d+)\]|parte \d+ de \d+|[↓↑\s]+|(?:P\.M\.|H\.N\.)[.\s]*)$/i.test(row.trim()) && row.trim()) continue
    // Preserve as colunas dos acordes à direita, mesmo em "[Riff 1  Bm".
    if (/\briff\b/i.test(row)) {
      if (/^(?:riff(?:\s+\d+)?|note:.*\briff\b.*|\(.*\briff\b.*\))$/i.test(row.trim())) row = ''
      row = row.replace(/\[(?:tab\b[^\]]*?\b)?riff\b[^\]]*\]|\[riff\s+\d+[º°]?/gi,
        marker => ' '.repeat(marker.length))
    }
    if (!stringLine.test(row.trim())) {
      kept.push(row)
      continue
    }
    // Remova os títulos que ficaram sem conteúdo, preservando solos com acordes.
    while (kept.length && (!kept.at(-1).trim() || tabLabel.test(kept.at(-1).trim()))) kept.pop()
    if (kept.length) kept.push('')
  }
  return kept.join('\n')
}

export function parse(text) {
  const sections = []
  let section
  function start(title) {
    section = {title: title || 'Estrofe ' + (sections.length + 1), lines: []}
    sections.push(section)
  }

  const rows = withoutTabs(text.normalize('NFC').replace(/[\u200b\ufeff]/g, '')).split('\n')
    .map(row => row.replace(/\t/g, '    ').trimEnd())
  const repeat = /\s*\(?(\d+)[x×]\)?$/i
  for (let i = 0; i < rows.length; i++) {
    let line = rows[i]
    if (!line) {
      if (section?.lines.length || section?.chords) section = null
      continue
    }
    const volta = line.trim().match(/^\[(\d+)[x×]\]$/i)
    if (volta && section) {
      section.times = Number(volta[1])
      continue
    }
    const header = heading(line)
    if (header) {
      const prefix = header.rest.match(/^(\d+)[x×]:\s*/i)
      const count = prefix || header.title.match(repeat)
      start(header.title.replace(repeat, '').trim())
      if (count) section.times = Number(count[1])
      line = header.rest.slice(prefix?.[0].length || 0)
      if (!line) continue
    }
    // A repetição pode terminar antes da sequência de saída.
    const group = line.trim().match(/^\((.+)\)\s*\((\d+)[x×]\)\s+(.+)$/i)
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
      if (!section) start(rows[i+1] && !heading(rows[i+1]) ? undefined : 'Interlúdio')
      const sequence = chordRow(instrumental[1]).map(t=>t.chord).join(' ')
      if (!section.lines.length && !section.chords) {
        section.chords = sequence
        if (instrumental[2]) section.times = Number(instrumental[2])
      } else section.lines.push(instrumental[2] ? line.trim() : sequence)
      continue
    }
    if (!section) start()

    const count = line.match(repeat)
    const tokens = chordRow(line.replace(repeat, ''))
    if (count && (tokens || (header && !line.replace(repeat, '')))) {
      section.times = Number(count[1])
      if (!tokens) continue
    }
    if (!tokens) {
      section.lines.push(line.trim())
      continue
    }

    const next = rows[i + 1]
    if (!header && next && !heading(next) && !chordRow(next.replace(repeat, '')) && !/\[[A-G][^\]]*\]/.test(next)) {
      section.lines.push(align(tokens, rows[++i]))
    } else {
      const chords = tokens.map(t => t.chord).join(' ')
      if (!section.chords && !section.lines.length) section.chords = chords
      else section.lines.push(chords)
    }
  }
  return sections.filter(s => s.chords || s.lines.length || s.times || /refrão|volta|repita/i.test(s.title))
}
