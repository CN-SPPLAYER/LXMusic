import { httpFetch } from '../../request'
import { getMusicInfo } from './musicInfo'
import { decrypt } from './utils/mrc'
import { formatWordLyricTime } from '../lyricTimeFormat'

const mrcTools = {
  rxps: {
    lineTime: /^\s*\[(\d+),\d+\]/,
    wordTime: /\(\d+,\d+\)/,
    wordTimeAll: /(\(\d+,\d+\))/g,
  },
  parseLyric(str) {
    str = str.replace(/\r/g, '')
    const lines = str.split('\n')
    const lxlrcLines = []
    const lrcLines = []

    for (const line of lines) {
      if (line.length < 6) continue
      let result = this.rxps.lineTime.exec(line)
      if (!result) continue

      const startTime = parseInt(result[1])
      const timeTag = formatWordLyricTime(startTime)

      const words = line.replace(this.rxps.lineTime, '')

      lrcLines.push(`${timeTag}${words.replace(this.rxps.wordTimeAll, '')}`)

      const times = words.match(this.rxps.wordTimeAll)
      if (!times) continue
      const formattedTimes = times.map((match) => {
        const pair = /\((\d+),(\d+)\)/.exec(match)
        return `<${Math.max(parseInt(pair[1]) - startTime, 0)},${pair[2]}>`
      })
      const wordArr = words.split(this.rxps.wordTime)
      const newWords = formattedTimes.map((tag, index) => `${tag}${wordArr[index]}`).join('')
      lxlrcLines.push(`${timeTag}${newWords}`)
    }
    return {
      lyric: lrcLines.join('\n'),
      lxlyric: lxlrcLines.join('\n'),
    }
  },
  getText(url, tryNum = 0) {
    const requestObj = httpFetch(url, {
      headers: {
        Referer: 'https://app.c.nf.migu.cn/',
        'User-Agent':
          'Mozilla/5.0 (Linux; Android 5.1.1; Nexus 6 Build/LYZ28E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/59.0.3071.115 Mobile Safari/537.36',
        channel: '0146921',
      },
    })
    return requestObj.promise
      .then(({ statusCode, body }) => {
        if (statusCode == 200) {
          console.log(
            `[MIGU_LRC] event=http_ok url=${url} bodyType=${typeof body} bodyLength=${body?.length ?? 'null'}`
          )
          return body
        }
        console.log(
          `[MIGU_LRC] event=http_non200 url=${url} statusCode=${statusCode} tryNum=${tryNum}`
        )
        if (tryNum > 5 || statusCode == 404) {
          console.error(
            `[MIGU_LRC] event=http_give_up url=${url} statusCode=${statusCode} tryNum=${tryNum}`
          )
          return Promise.reject(new Error('歌词获取失败'))
        }
        return this.getText(url, ++tryNum)
      })
      .catch((err) => {
        console.error(
          `[MIGU_LRC] event=http_request_error url=${url} tryNum=${tryNum}`,
          err?.stack ?? err
        )
        throw err
      })
  },
  getMrc(url) {
    return this.getText(url).then((text) => {
      let decrypted
      try {
        decrypted = decrypt(text)
      } catch (err) {
        console.error(
          `[MIGU_LRC] event=decrypt_failed url=${url} textLength=${text?.length ?? 'null'} text=${String(text)}`,
          err?.stack ?? err
        )
        throw err
      }
      const parsed = this.parseLyric(decrypted)
      if (!parsed.lyric) {
        console.log(
          `[MIGU_LRC] event=parse_empty url=${url} decryptedLength=${decrypted?.length ?? 'null'} decrypted=${String(decrypted)}`
        )
      }
      return parsed
    })
  },
  getLrc(url) {
    return this.getText(url).then((text) => ({ lxlyric: '', lyric: text }))
  },
  getTrc(url) {
    if (!url) return Promise.resolve('')
    return this.getText(url)
  },
  async getMusicInfo(songInfo) {
    if (songInfo.mrcUrl == null) {
      console.log(
        `[MIGU_LRC] event=info_refetch_start songmid=${songInfo.songmid} copyrightId=${songInfo.copyrightId} hasLrcUrl=${songInfo.lrcUrl != null}`
      )
      let info = null
      try {
        info = await getMusicInfo(songInfo.songmid)
      } catch (err) {
        console.error(
          `[MIGU_LRC] event=info_refetch_failed songmid=${songInfo.songmid} fallback=songInfo`,
          err?.stack ?? err
        )
      }
      if (info == null) {
        console.log(
          `[MIGU_LRC] event=info_refetch_empty songmid=${songInfo.songmid} fallback=songInfo hasLrcUrl=${songInfo.lrcUrl != null}`
        )
        return songInfo
      }
      if (info.mrcUrl == null) {
        if (songInfo.lrcUrl == null && info.lrcUrl != null) {
          console.log(
            `[MIGU_LRC] event=info_refetch_lrc_fallback songmid=${songInfo.songmid} refetchLrcUrl=${info.lrcUrl}`
          )
          return info
        }
        console.log(
          `[MIGU_LRC] event=info_refetch_no_mrc songmid=${songInfo.songmid} fallback=songInfo hasLrcUrl=${songInfo.lrcUrl != null}`
        )
        return songInfo
      }
      console.log(
        `[MIGU_LRC] event=info_refetch_upgraded songmid=${songInfo.songmid} infoMrcUrl=${info.mrcUrl} infoLrcUrl=${info.lrcUrl ?? 'null'}`
      )
      return info
    }
    return songInfo
  },
  getLyric(songInfo) {
    console.log(
      `[MIGU_LRC] event=fetch_start songmid=${songInfo.songmid} copyrightId=${songInfo.copyrightId} name=${songInfo.name} mrcUrl=${songInfo.mrcUrl ?? 'null'} lrcUrl=${songInfo.lrcUrl ?? 'null'} trcUrl=${songInfo.trcUrl ?? 'null'}`
    )
    return {
      promise: this.getMusicInfo(songInfo)
        .then((info) => {
          let p
          if (info.mrcUrl) p = this.getMrc(info.mrcUrl)
          else if (info.lrcUrl) p = this.getLrc(info.lrcUrl)
          if (p == null) {
            console.error(
              `[MIGU_LRC] event=no_lyric_url songmid=${songInfo.songmid} copyrightId=${songInfo.copyrightId} infoMrcUrl=${info.mrcUrl ?? 'null'} infoLrcUrl=${info.lrcUrl ?? 'null'} infoTrcUrl=${info.trcUrl ?? 'null'} name=${info.name}`
            )
            return Promise.reject(new Error('获取歌词失败'))
          }
          console.log(
            `[MIGU_LRC] event=branch_selected songmid=${songInfo.songmid} branch=${info.mrcUrl ? 'mrc' : 'lrc'} url=${info.mrcUrl ?? info.lrcUrl}`
          )
          return Promise.all([p, this.getTrc(info.trcUrl)]).then(([lrcInfo, tlyric]) => {
            lrcInfo.tlyric = tlyric
            console.log(
              `[MIGU_LRC] event=lyric_ok songmid=${songInfo.songmid} lyricLength=${lrcInfo.lyric?.length ?? 'null'} lxlyricLength=${lrcInfo.lxlyric?.length ?? 'null'} tlyricLength=${tlyric?.length ?? 'null'}`
            )
            return lrcInfo
          })
        })
        .catch((err) => {
          console.error(
            `[MIGU_LRC] event=fetch_failed songmid=${songInfo.songmid} copyrightId=${songInfo.copyrightId} name=${songInfo.name} err=${err?.message}`,
            err?.stack ?? err
          )
          throw err
        }),
      cancelHttp() {},
    }
  },
}

export default {
  getLyricWeb(songInfo, tryNum = 0) {
    if (songInfo.lrcUrl) {
      let requestObj = httpFetch(songInfo.lrcUrl)
      requestObj.promise = requestObj.promise.then(({ body, statusCode }) => {
        if (statusCode !== 200) {
          if (tryNum > 5) return Promise.reject(new Error('歌词获取失败'))
          let tryRequestObj = this.getLyricWeb(songInfo, ++tryNum)
          requestObj.cancelHttp = tryRequestObj.cancelHttp.bind(tryRequestObj)
          return tryRequestObj.promise
        }
        return {
          lyric: body,
          tlyric: '',
        }
      })
      return requestObj
    } else {
      let requestObj = httpFetch(
        `https://music.migu.cn/v3/api/music/audioPlayer/getLyric?copyrightId=${songInfo.copyrightId}`,
        {
          headers: {
            Referer: 'https://music.migu.cn/v3/music/player/audio?from=migu',
          },
        }
      )
      requestObj.promise = requestObj.promise.then(({ body }) => {
        if (body.returnCode !== '000000' || !body.lyric) {
          if (tryNum > 5) return Promise.reject(new Error('Get lyric failed'))
          let tryRequestObj = this.getLyricWeb(songInfo, ++tryNum)
          requestObj.cancelHttp = tryRequestObj.cancelHttp.bind(tryRequestObj)
          return tryRequestObj.promise
        }
        return {
          lyric: body.lyric,
          tlyric: '',
        }
      })
      return requestObj
    }
  },

  getLyric(songInfo) {
    let requestObj = mrcTools.getLyric(songInfo)
    return requestObj
  },
}
