function words(text) {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/([aeiou])\1+/g, '$1')
    .replace(/\b(?:para|pra)\b/g, 'pra').replace(/\bestava\b/g, 'tava')
    .match(/[a-z0-9]+/g) || []
}

// Alinha o fim da fala com a letra, inclusive quando a fala atravessa versos.
// Aceita palavras extras, trocadas ou ausentes com desconto na pontuação.
export function match(lines, cursor, transcript) {
  const heard = words(transcript).slice(-12)
  if (heard.length < 2) return -1

  const start = Math.max(cursor, 0)
  let previous = new Array(heard.length + 1).fill(0)
  let best = -1, score = 0
  for (let i = 0; i < lines.length; i++) {
    const distance = Math.max(0, i - start)
    const nearby = distance <= 2
    for (const word of words(lines[i])) {
      const row = [0]
      for (let j = 1; j <= heard.length; j++) {
        const same = word === heard[j - 1]
        row[j] = Math.max(0, previous[j - 1] + (same ? 3 : -2),
          previous[j] - 2, row[j - 1] - 2)
        if (!same || i < start || j < heard.length - 1) continue

        // Duas palavras bastam só perto da posição atual e com contexto.
        const pair = nearby && row[j] === 6 && j >= 2 &&
          heard[j - 2].length + word.length >= 8
        if (!pair && row[j] < (nearby ? 7 : 9)) continue
        const value = row[j] - (heard.length - j) * 2 - Math.min(distance * .3, 4)
        if (value > score) {
          score = value
          best = i
        }
      }
      previous = row
    }
  }
  return best
}
