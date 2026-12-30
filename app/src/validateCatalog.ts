import type { Kanji } from './types'

export function validateCatalog(catalog: readonly Kanji[]): string[] {
  const errors: string[] = []
  const ids = new Set<string>()
  const glyphs = new Set<string>()

  for (const [index, kanji] of catalog.entries()) {
    const location = `entry ${index + 1}`
    if (!kanji.id.trim()) errors.push(`${location}: missing stable id`)
    else if (ids.has(kanji.id)) errors.push(`${location}: duplicate id ${kanji.id}`)
    ids.add(kanji.id)

    if (!kanji.glyph.trim()) errors.push(`${location}: missing glyph`)
    else if (glyphs.has(kanji.glyph)) errors.push(`${location}: duplicate glyph ${kanji.glyph}`)
    if (kanji.glyph.normalize('NFC') !== kanji.glyph) errors.push(`${location}: glyph is not Unicode NFC`)
    glyphs.add(kanji.glyph)

    if (!kanji.meaning.trim()) errors.push(`${location}: missing meaning`)
    if (!kanji.words.length) errors.push(`${location}: no contextual words`)
    for (const [wordIndex, word] of kanji.words.entries()) {
      if (!word.surface.trim() || !word.reading.trim() || !word.meaning.trim()) {
        errors.push(`${location}, word ${wordIndex + 1}: missing surface, reading, or meaning`)
      }
    }
  }

  return errors
}
