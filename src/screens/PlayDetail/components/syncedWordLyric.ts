import type { Word } from '@/plugins/lyric'

export const buildSyncedWords = (text: string, sourceWords?: Word[] | null): Word[] | null => {
  if (!text || !sourceWords?.length) return null

  const tokens = Array.from(text)
  const totalTextChars = text.length
  const totalSourceChars = sourceWords.reduce((sum, word) => sum + word.text.length, 0)
  if (!totalTextChars || !totalSourceChars) return null

  const lastSource = sourceWords[sourceWords.length - 1]
  const sourceEnd = lastSource.startTime + lastSource.time

  const timeAtChar = (charPos: number): number => {
    const clamped = Math.max(0, Math.min(totalSourceChars, charPos))
    let acc = 0
    for (const word of sourceWords) {
      const length = word.text.length
      if (clamped <= acc + length) {
        const fraction = length > 0 ? (clamped - acc) / length : 0
        return word.startTime + fraction * word.time
      }
      acc += length
    }
    return sourceEnd
  }

  let cursor = 0
  return tokens.map((token) => {
    const startChar = cursor
    cursor += token.length
    const start = timeAtChar((startChar / totalTextChars) * totalSourceChars)
    const end = timeAtChar((cursor / totalTextChars) * totalSourceChars)
    return {
      text: token,
      startTime: start,
      time: Math.max(1, end - start),
    }
  })
}
