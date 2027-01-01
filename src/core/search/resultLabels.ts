const platforms: Record<string, string> = {
  kg: '酷狗', wy: '网易', tx: '企鹅', kw: '酷我', mg: '咪咕', bilibili: '哔哩',
}

export const resultLabels = (source: string, meta: {
  searchOriginal?: boolean
  searchVip?: boolean
  originCoverType?: number
  fee?: number
}) => {
  const original = meta.originCoverType === 1 ? true : meta.originCoverType === 2 ? false : meta.searchOriginal
  const vip = source === 'wy' ? meta.fee === 1 ? true : meta.fee === 0 || meta.fee === 8 ? false : undefined : meta.searchVip
  return {
    platform: platforms[source] ?? source,
    original: original == null ? '原唱?' : original ? '原唱' : '非原唱',
    vip: vip == null ? 'VIP?' : vip ? 'VIP' : '非VIP',
  }
}
