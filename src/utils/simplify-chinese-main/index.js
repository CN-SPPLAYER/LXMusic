import stMap from './chinese'

function tranditionalize(source) {
  let result = []
  for (const char of source) {
    result.push(stMap[char] || char)
  }
  return result.join('')
}

export { tranditionalize }
