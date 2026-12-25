import { memo, useMemo } from 'react'
import { StyleSheet, TouchableOpacity, View } from 'react-native'
import LinearGradient from 'react-native-linear-gradient'
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg'

import Image from '@/components/common/Image'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import { useTheme } from '@/store/theme/hook'
import { clamp, hslToRgb, parseColor, rgbToHsl, toCssRgb } from '@/utils/color'

export interface FeatureCardProps {
  platform: string
  width: number
  height: number
  label: string
  background: string
  primaryColor: string
  isDark: boolean
  covers: string[]
  songName: string
  singer: string
  count: number
  isDaily: boolean
  heartbeat: boolean
  stream: boolean
  playlist: boolean
  iconName: 'play' | 'chevron-right'
  platformLabel: string
  platformColor: string
  dateLabel: string
  pillText: string
  pillBusy: boolean
  onPillPress: () => void
  onCardPress: () => void
  onPlayPress: () => void
}

const VARIANTS = ['editorial', 'aurora', 'vinyl'] as const
type Variant = (typeof VARIANTS)[number]

const shuffled = (() => {
  const list = [...VARIANTS]
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  return list
})()

const PLATFORM_VARIANT: Record<string, Variant> = {
  tx: shuffled[0],
  wy: shuffled[1],
  kg: shuffled[2],
}

const cssHsl = (h: number, s: number, l: number) => {
  const rgb = hslToRgb(((h % 360) + 360) % 360, clamp(s, 0, 1), clamp(l, 0, 1))
  return toCssRgb(rgb)
}

const cssHsla = (h: number, s: number, l: number, a: number) => {
  const rgb = hslToRgb(((h % 360) + 360) % 360, clamp(s, 0, 1), clamp(l, 0, 1))
  return `rgba(${Math.round(rgb.r)},${Math.round(rgb.g)},${Math.round(rgb.b)},${a})`
}

const deriveEditorialPalette = (background: string, primaryColor: string, isDark: boolean) => {
  const base = parseColor(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(background) ? background : primaryColor)
  const hsl = rgbToHsl(base)
  const s = Math.max(0.12, hsl.s)
  const h = hsl.h
  const paper = isDark ? '#FFFDF7' : '#FFFDF8'
  const paperInk = cssHsl(h, clamp(s * 0.5, 0.03, 0.4), 0.16)
  const dark = hslToRgb(h, clamp(s * 0.6, 0.05, 0.5), 0.13)
  const band = hslToRgb(h + 8, clamp(s * 0.5, 0.04, 0.4), 0.2)
  return {
    canvas: cssHsl(h, clamp(s * 0.7, 0.05, 0.55), isDark ? 0.16 : 0.22),
    band: toCssRgb(band),
    glow: cssHsl(h + 12, clamp(s * 0.8, 0.08, 0.6), isDark ? 0.24 : 0.32),
    paper,
    paperInk,
    tape: 'rgba(255,236,184,0.72)',
    playBg: paper,
    playIcon: paperInk,
    cardBorder: 'rgba(255,255,255,0.10)',
    absA: toCssRgb(dark),
    absB: cssHsl(h + 28, clamp(s * 0.8, 0.1, 0.6), 0.3),
    sealA: cssHsl(h + 6, clamp(s * 0.7, 0.1, 0.6), 0.36),
    sealB: cssHsl(h + 40, clamp(s * 0.8, 0.1, 0.6), 0.24),
    sealInk: '#FFFFFF',
    accent: cssHsl(h, clamp(s, 0.2, 0.8), 0.46),
    ink: '#FFFFFF',
    inkSub: 'rgba(255,255,255,0.82)',
    inkFaint: 'rgba(255,255,255,0.62)',
    ring: 'rgba(255,255,255,0.13)',
    grain: 'rgba(255,255,255,0.14)',
  }
}

const deriveAuroraPalette = (background: string, primaryColor: string, isDark: boolean) => {
  const base = parseColor(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(background) ? background : primaryColor)
  const hsl = rgbToHsl(base)
  const h = hsl.h
  const s = clamp(hsl.s * 0.9 + 0.06, 0.1, 0.58)
  if (!isDark) {
    const inkRgb = hslToRgb(h + 8, 0.46, 0.16)
    return {
      canvasTop: cssHsl(h, s * 0.82, 0.895),
      canvasBot: cssHsl(h + 10, s * 0.78, 0.835),
      blobA: cssHsl(h + 10, clamp(hsl.s + 0.25, 0.18, 0.86), 0.66),
      blobB: cssHsl(h - 34, clamp(hsl.s + 0.25, 0.18, 0.86), 0.72),
      blobC: cssHsl(h + 48, clamp(hsl.s + 0.2, 0.22, 0.72) * 0.94, 0.62),
      ink: toCssRgb(inkRgb),
      sub: `rgba(${Math.round(inkRgb.r)},${Math.round(inkRgb.g)},${Math.round(inkRgb.b)},0.78)`,
      hint: `rgba(${Math.round(inkRgb.r)},${Math.round(inkRgb.g)},${Math.round(inkRgb.b)},0.56)`,
      spark: cssHsl(h, clamp(hsl.s * 0.9 + 0.06, 0.1, 0.58), 0.36),
      glass: 'rgba(255,255,255,0.94)',
      glassSoft: 'rgba(255,255,255,0.66)',
      cardBorder: 'rgba(255,255,255,0.86)',
      gloss: 'rgba(255,255,255,0.46)',
      arc: 'rgba(255,255,255,0.88)',
      playInk: cssHsl(h, clamp(hsl.s * 0.9 + 0.06, 0.1, 0.58), 0.36),
      playRing: 'rgba(255,255,255,0.65)',
      countBg: 'rgba(255,255,255,0.6)',
      scrimBottom: 'rgba(255,255,255,0.8)',
    }
  }
  return {
    canvasTop: cssHsl(h, s, 0.15),
    canvasBot: cssHsl(h + 14, s * 0.92, 0.085),
    blobA: cssHsl(h + 10, clamp(hsl.s + 0.25, 0.18, 0.86), 0.58),
    blobB: cssHsl(h - 34, clamp(hsl.s + 0.25, 0.18, 0.86), 0.6),
    blobC: cssHsl(h + 48, clamp(hsl.s + 0.2, 0.22, 0.72) * 0.94, 0.52),
    ink: '#ffffff',
    sub: 'rgba(255,255,255,0.84)',
    hint: 'rgba(255,255,255,0.62)',
    spark: '#ffffff',
    glass: 'rgba(255,255,255,0.5)',
    glassSoft: 'rgba(255,255,255,0.28)',
    cardBorder: 'rgba(255,255,255,0.11)',
    gloss: 'rgba(255,255,255,0.11)',
    arc: 'rgba(255,255,255,0.34)',
    playInk: cssHsl(h, s, 0.36),
    playRing: 'rgba(255,255,255,0.65)',
    countBg: 'rgba(255,255,255,0.6)',
    scrimBottom: 'rgba(5,7,18,0.78)',
  }
}

const deriveVinylPalette = (background: string, primaryColor: string, isDark: boolean) => {
  const base = parseColor(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(background) ? background : primaryColor)
  const hsl = rgbToHsl(base)
  const h = hsl.h
  const s = clamp(hsl.s * 0.8 + 0.08, 0.1, 0.6)
  const ink = isDark ? '#ffffff' : '#111111'
  return {
    bgHi: cssHsl(h, s, isDark ? 0.16 : 0.9),
    bgMid: cssHsl(h + 12, s * 0.9, isDark ? 0.1 : 0.82),
    bgLo: cssHsl(h + 24, s * 0.8, isDark ? 0.06 : 0.74),
    glowColor: cssHsl(h + 10, s, 0.6),
    glowAlpha: 0.5,
    ink,
    inkMuted: isDark ? 'rgba(255,255,255,0.84)' : 'rgba(17,17,17,0.84)',
    inkFaint: isDark ? 'rgba(255,255,255,0.62)' : 'rgba(17,17,17,0.62)',
    cardBorder: isDark ? 'rgba(255,255,255,0.11)' : 'rgba(0,0,0,0.1)',
    pillBg: isDark ? 'rgba(8,8,12,0.52)' : 'rgba(255,255,255,0.7)',
    pillBorder: isDark ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.12)',
    pillText: ink,
    playBg: ink,
    playFg: isDark ? '#111111' : '#ffffff',
  }
}

const Meta = ({
  label,
  sub,
  color,
  size = 12,
  numberOfLines = 1,
}: {
  label: string
  sub?: string
  color: string
  size?: number
  numberOfLines?: number
}) => (
  <Text size={size} color={color} numberOfLines={numberOfLines} style={{ fontWeight: '600' }}>
    {label}
    {sub ? ` · ${sub}` : ''}
  </Text>
)

const EditorialCard = (props: FeatureCardProps) => {
  const {
    width,
    height,
    label,
    background,
    primaryColor,
    isDark,
    covers,
    songName,
    singer,
    count,
    isDaily,
    heartbeat,
    stream,
    iconName,
    platformLabel,
    platformColor,
    dateLabel,
    pillText,
    pillBusy,
    onPillPress,
    onCardPress,
    onPlayPress,
  } = props
  const palette = useMemo(
    () => deriveEditorialPalette(background, primaryColor, isDark),
    [background, primaryColor, isDark]
  )
  const sx = width / 156
  const sy = height / 196
  const cover = covers[0] ?? ''
  const cover2 = covers[1] ?? cover
  const cover3 = covers[2] ?? cover2
  const metaText = songName
  const subText = singer
  return (
    <TouchableOpacity
      activeOpacity={0.86}
      onPress={onCardPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.editorialCard, { width, height, backgroundColor: palette.canvas }]}
    >
      <View
        style={[
          styles.editorialGlow,
          { width: width * 1.2, height: height * 0.7, backgroundColor: palette.glow, top: height * 0.25 },
        ]}
      />
      <View style={[styles.editorialRing, { width: width * 0.86, height: width * 0.86, borderColor: palette.ring, left: width * 0.07, top: height * 0.06 }]} />
      <View
        style={[
          styles.editorialTicket,
          {
            left: 12 * sx,
            top: 26 * sy,
            width: 72 * sx,
            height: 92 * sy,
            backgroundColor: palette.paper,
            transform: [{ rotate: '-9deg' }],
            borderRightWidth: 2.5 * sx,
            borderBottomWidth: 2.5 * sy,
            borderColor: 'rgba(255,253,247,0.55)',
          },
        ]}
      >
        <Image url={cover2} style={{ width: 60 * sx, height: 60 * sy, borderRadius: 1 }} />
        <View style={[styles.editorialCap, { bottom: 4 * sy, left: 6 * sx, right: 6 * sx }]}>
          <Text size={6} color={palette.paperInk} numberOfLines={1} style={{ fontWeight: '800', letterSpacing: 0.7 * sx }}>
            {platformLabel}
          </Text>
        </View>
      </View>
      <View
        style={[
          styles.editorialTicket,
          {
            left: 70 * sx,
            top: 14 * sy,
            width: 74 * sx,
            height: 96 * sy,
            backgroundColor: palette.paper,
            transform: [{ rotate: '7deg' }],
            borderRightWidth: 2.5 * sx,
            borderBottomWidth: 2.5 * sy,
            borderColor: 'rgba(255,253,247,0.55)',
          },
        ]}
      >
        {heartbeat ? (
          <View style={[styles.editorialSeal, { backgroundColor: palette.sealA, width: 64 * sx, height: 64 * sy }]}>
            <View style={[StyleSheet.absoluteFill, { backgroundColor: palette.sealB, opacity: 0.35 }]} />
            <Icon name="love-filled" rawSize={36 * Math.min(sx, sy)} color={palette.sealInk} />
          </View>
        ) : (
          <Image url={cover} style={{ width: 64 * sx, height: 64 * sy, borderRadius: 1 }} />
        )}
        <View style={[styles.editorialCap, { bottom: 4 * sy, left: 6 * sx, right: 6 * sx }]}>
          <Text size={6} color={palette.paperInk} numberOfLines={1} style={{ fontWeight: '800', letterSpacing: 0.7 * sx }}>
            {dateLabel}
          </Text>
        </View>
      </View>
      <View style={[styles.editorialTape, { left: 24 * sx, top: 20 * sy, width: 20 * sx, height: 8 * sy, backgroundColor: palette.tape, transform: [{ rotate: '-25deg' }] }]} />
      <View style={[styles.editorialTape, { left: 96 * sx, top: 82 * sy, width: 20 * sx, height: 8 * sy, backgroundColor: palette.tape, transform: [{ rotate: '30deg' }] }]} />
      <View style={[styles.editorialBand, { height: 72 * sy, paddingHorizontal: 12 * sx, paddingTop: 8 * sy, paddingBottom: 8 * sy, backgroundColor: palette.band }]}>
        <View style={styles.editorialEyebrow}>
          <View style={[styles.editorialDot, { width: 4 * sx, height: 4 * sx, backgroundColor: platformColor }]} />
          <Text size={8} color={palette.inkSub} numberOfLines={1} style={{ fontWeight: '700', letterSpacing: 0.55 * sx, flexShrink: 1 }}>
            {platformLabel}
            {dateLabel ? ` · ${dateLabel}` : ''}
          </Text>
        </View>
        <View style={[styles.editorialRow, { marginTop: 4 * sy, gap: 6 * sx }]}>
          <View style={styles.editorialTextCol}>
            <Text size={17} color={palette.ink} numberOfLines={1} style={{ fontWeight: '800', letterSpacing: 0.4 * sx }}>
              {label}
            </Text>
            <Text size={9.5} color={palette.inkSub} numberOfLines={1} style={{ fontWeight: '500', marginTop: 1 * sy }}>
              {metaText}
              {subText ? ` · ${subText}` : ''}
            </Text>
          </View>
          {isDaily ? (
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={onPlayPress}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`播放${label}`}
              style={[styles.editorialPlay, { width: 36 * sy, height: 36 * sy, borderRadius: 18 * sy, backgroundColor: palette.playBg }]}
            >
              <Icon name={iconName} size={14 * sy} color={palette.playIcon} />
            </TouchableOpacity>
          ) : (
            <View style={[styles.editorialPlay, { width: 36 * sy, height: 36 * sy, borderRadius: 18 * sy, backgroundColor: palette.playBg }]}>
              <Icon name={iconName} size={14 * sy} color={palette.playIcon} />
            </View>
          )}
        </View>
      </View>
      {pillText ? (
        <TouchableOpacity
          activeOpacity={0.7}
          disabled={pillBusy}
          onPress={onPillPress}
          style={[styles.editorialPill, { top: 10 * sy, right: 10 * sx, backgroundColor: palette.band, borderColor: palette.ring }]}
        >
          <Text size={9} color={palette.ink} numberOfLines={1} style={{ fontWeight: '700' }}>
            {pillBusy ? '···' : pillText}
          </Text>
        </TouchableOpacity>
      ) : null}
      {stream ? (
        <View style={[styles.editorialPill, { top: 10 * sy, left: 10 * sx, backgroundColor: palette.band, borderColor: palette.ring }]}>
          <Text size={9} color={palette.ink} numberOfLines={1} style={{ fontWeight: '700' }}>
            {count}
          </Text>
        </View>
      ) : null}
    </TouchableOpacity>
  )
}

const AuroraCard = (props: FeatureCardProps) => {
  const {
    width,
    height,
    label,
    background,
    primaryColor,
    isDark,
    covers,
    songName,
    singer,
    count,
    isDaily,
    heartbeat,
    iconName,
    platformLabel,
    platformColor,
    dateLabel,
    pillText,
    pillBusy,
    onPillPress,
    onCardPress,
    onPlayPress,
  } = props
  const palette = useMemo(
    () => deriveAuroraPalette(background, primaryColor, isDark),
    [background, primaryColor, isDark]
  )
  const sx = width / 156
  const sy = height / 196
  const cover = covers[0] ?? ''
  const coverSize = width * 0.82
  return (
    <TouchableOpacity
      activeOpacity={0.86}
      onPress={onCardPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.auroraCard, { width, height, backgroundColor: palette.canvasTop }]}
    >
      <LinearGradient
        colors={[palette.canvasTop, palette.canvasBot]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={[styles.auroraBlob, { width: width * 0.9, height: width * 0.9, backgroundColor: palette.blobA, top: -width * 0.3, left: -width * 0.2 }]} />
      <View style={[styles.auroraBlob, { width: width * 0.8, height: width * 0.8, backgroundColor: palette.blobB, top: height * 0.35, left: width * 0.45 }]} />
      <View style={[styles.auroraBlob, { width: width * 0.7, height: width * 0.7, backgroundColor: palette.blobC, top: height * 0.62, left: -width * 0.25 }]} />
      <View style={[styles.auroraCoverWrap, { width: coverSize, height: coverSize, borderRadius: coverSize * 0.28, top: height * 0.1, left: (width - coverSize) / 2 }]}>
        <Image url={cover} style={{ width: coverSize, height: coverSize, borderRadius: coverSize * 0.28 }} />
      </View>
      <View style={[styles.auroraHalo, { width: coverSize + 10, height: coverSize + 10, borderRadius: (coverSize + 10) / 2, borderColor: palette.arc, top: height * 0.1 - 5, left: (width - coverSize) / 2 - 5, opacity: 0.35 }]} />
      <View style={[styles.auroraTitleRow, { top: height * 0.66, left: 12 * sx, right: 12 * sx }]}>
        <Text size={16} color={palette.ink} numberOfLines={1} style={{ fontWeight: '700', flex: 1 }}>
          {label}
        </Text>
        <View style={[styles.auroraCountChip, { backgroundColor: palette.countBg, height: 20 * sy, paddingHorizontal: 7 * sx }]}>
          <Text size={10} color={palette.ink} numberOfLines={1} style={{ fontWeight: '700' }}>
            {count}
          </Text>
        </View>
      </View>
      <Text size={12} color={palette.sub} numberOfLines={1} style={{ position: 'absolute', left: 12 * sx, right: 12 * sx, top: height * 0.745, fontWeight: '600' }}>
        {songName}
      </Text>
      <Text size={10} color={palette.hint} numberOfLines={1} style={{ position: 'absolute', left: 12 * sx, right: 12 * sx, top: height * 0.8, fontWeight: '500' }}>
        {singer}
      </Text>
      <View style={[styles.auroraPill, { top: 10 * sy, left: 10 * sx, backgroundColor: palette.glassSoft, borderColor: palette.glass }]}>
        <View style={[styles.auroraDot, { backgroundColor: platformColor, width: 5 * sx, height: 5 * sx, borderRadius: 2.5 * sx }]} />
        <Text size={9} color={palette.ink} numberOfLines={1} style={{ fontWeight: '700', marginLeft: 4 * sx }}>
          {platformLabel}
        </Text>
      </View>
      {pillText ? (
        <TouchableOpacity
          activeOpacity={0.7}
          disabled={pillBusy}
          onPress={onPillPress}
          style={[styles.auroraPill, { top: 10 * sy, right: 10 * sx, backgroundColor: palette.glassSoft, borderColor: palette.glass }]}
        >
          <Text size={9} color={palette.ink} numberOfLines={1} style={{ fontWeight: '700' }}>
            {pillBusy ? '···' : pillText}
          </Text>
        </TouchableOpacity>
      ) : null}
      <View style={[styles.auroraPlayWrap, { right: 12 * sx, bottom: 12 * sy, width: 40 * sy, height: 40 * sy, borderRadius: 20 * sy, backgroundColor: palette.glass, borderColor: palette.playRing }]}>
        {isDaily ? (
          <TouchableOpacity activeOpacity={0.75} onPress={onPlayPress} hitSlop={8} style={[styles.auroraPlayCircle, { width: 34 * sy, height: 34 * sy, borderRadius: 17 * sy }]}>
            <Icon name={iconName} size={16 * sy} color={palette.playInk} />
          </TouchableOpacity>
        ) : (
          <View style={[styles.auroraPlayCircle, { width: 34 * sy, height: 34 * sy, borderRadius: 17 * sy }]}>
            <Icon name={iconName} size={16 * sy} color={palette.playInk} />
          </View>
        )}
      </View>
      {dateLabel ? (
        <Text size={9} color={palette.hint} numberOfLines={1} style={{ position: 'absolute', left: 12 * sx, top: 26 * sy, fontWeight: '600' }}>
          {dateLabel}
        </Text>
      ) : null}
    </TouchableOpacity>
  )
}

const VinylCard = (props: FeatureCardProps) => {
  const {
    width,
    height,
    label,
    background,
    primaryColor,
    isDark,
    covers,
    songName,
    singer,
    isDaily,
    heartbeat,
    iconName,
    platformLabel,
    platformColor,
    pillText,
    pillBusy,
    onPillPress,
    onCardPress,
    onPlayPress,
  } = props
  const palette = useMemo(
    () => deriveVinylPalette(background, primaryColor, isDark),
    [background, primaryColor, isDark]
  )
  const sx = width / 156
  const sy = height / 196
  const cover = covers[0] ?? ''
  const disc = width * 0.62
  return (
    <TouchableOpacity
      activeOpacity={0.86}
      onPress={onCardPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.vinylCard, { width, height, backgroundColor: palette.bgLo }]}
    >
      <LinearGradient
        colors={[palette.bgHi, palette.bgMid, palette.bgLo]}
        locations={[0, 0.46, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width={width} height={height}>
        <Defs>
          <RadialGradient id="featureVinylGlow" cx={width * 0.66} cy={height * 0.34} r={disc * 0.7} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={palette.glowColor} stopOpacity={palette.glowAlpha} />
            <Stop offset="0.42" stopColor={palette.glowColor} stopOpacity={palette.glowAlpha * 0.5} />
            <Stop offset="0.74" stopColor={palette.glowColor} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={width * 0.66} cy={height * 0.34} r={disc * 0.7} fill="url(#featureVinylGlow)" />
      </Svg>
      <View style={[styles.vinylDisc, { width: disc, height: disc, borderRadius: disc / 2, top: height * 0.28, left: (width - disc) / 2, backgroundColor: '#0b0a0e', borderColor: 'rgba(255,255,255,0.2)' }]}>
        {[0.92, 0.84, 0.76, 0.68, 0.6].map((ratio) => (
          <View
            key={ratio}
            style={[styles.vinylRing, { width: disc * ratio, height: disc * ratio, borderRadius: (disc * ratio) / 2, borderColor: 'rgba(255,255,255,0.08)' }]}
          />
        ))}
        <View style={[styles.vinylLabel, { width: disc * 0.46, height: disc * 0.46, borderRadius: disc * 0.23, backgroundColor: '#141218' }]}>
          <Image url={cover} style={{ width: disc * 0.44, height: disc * 0.44, borderRadius: disc * 0.22 }} />
        </View>
        <View style={[styles.vinylHole, { width: disc * 0.1, height: disc * 0.1, borderRadius: disc * 0.05, backgroundColor: '#0b0a0e', borderColor: 'rgba(255,255,255,0.42)' }]} />
      </View>
      <View style={[styles.vinylTop, { top: 12 * sy, left: 12 * sx, right: 12 * sx }]}>
        <View style={styles.vinylEyebrow}>
          <View style={[styles.vinylDot, { backgroundColor: platformColor, width: 5 * sx, height: 5 * sx, borderRadius: 2.5 * sx }]} />
          <Text size={9} color={palette.inkMuted} numberOfLines={1} style={{ fontWeight: '700', marginLeft: 5 * sx, letterSpacing: 0.5 * sx }}>
            {platformLabel}
          </Text>
          <View style={[styles.vinylLine, { backgroundColor: palette.inkFaint, height: 1, width: 16 * sx, marginLeft: 6 * sx, opacity: 0.5 }]} />
        </View>
        {pillText ? (
          <TouchableOpacity
            activeOpacity={0.7}
            disabled={pillBusy}
            onPress={onPillPress}
            style={[styles.vinylPill, { backgroundColor: palette.pillBg, borderColor: palette.pillBorder }]}
          >
            <Text size={9} color={palette.pillText} numberOfLines={1} style={{ fontWeight: '700' }}>
              {pillBusy ? '···' : pillText}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
      <View style={[styles.vinylCopy, { left: 12 * sx, right: 12 * sx, bottom: 12 * sy }]}>
        <Text size={18} color={palette.ink} numberOfLines={1} style={{ fontWeight: '700' }}>
          {label}
        </Text>
        <Text size={11} color={palette.inkMuted} numberOfLines={1} style={{ fontWeight: '500', marginTop: 2 * sy }}>
          {songName}
        </Text>
        <Text size={10} color={palette.inkFaint} numberOfLines={1} style={{ fontWeight: '500' }}>
          {singer}
        </Text>
      </View>
      <View style={[styles.vinylPlay, { right: 12 * sx, bottom: 12 * sy, width: 38 * sy, height: 38 * sy, borderRadius: 19 * sy, backgroundColor: palette.playBg }]}>
        {isDaily ? (
          <TouchableOpacity activeOpacity={0.75} onPress={onPlayPress} hitSlop={8} style={styles.vinylPlayInner}>
            <Icon name={iconName} size={16 * sy} color={palette.playFg} />
          </TouchableOpacity>
        ) : (
          <View style={styles.vinylPlayInner}>
            <Icon name={iconName} size={16 * sy} color={palette.playFg} />
          </View>
        )}
      </View>
    </TouchableOpacity>
  )
}

const FeatureCard = memo((props: FeatureCardProps) => {
  const variant = PLATFORM_VARIANT[props.platform] ?? shuffled[0]
  if (variant === 'aurora') return <AuroraCard {...props} />
  if (variant === 'vinyl') return <VinylCard {...props} />
  return <EditorialCard {...props} />
})

export default FeatureCard

const styles = StyleSheet.create({
  editorialCard: { overflow: 'hidden', borderRadius: 16 },
  editorialGlow: { position: 'absolute', borderRadius: 999, opacity: 0.5 },
  editorialRing: { position: 'absolute', borderRadius: 999, borderWidth: 1 },
  editorialTicket: { position: 'absolute', borderRadius: 2.5, overflow: 'hidden', padding: 4, elevation: 4, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 5, shadowOffset: { width: 0, height: 3 }, alignItems: 'center', justifyContent: 'center' },
  editorialCap: { position: 'absolute', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  editorialSeal: { borderRadius: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  editorialTape: { position: 'absolute', borderRadius: 1, opacity: 0.9 },
  editorialBand: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'column', zIndex: 6, elevation: 6, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } },
  editorialEyebrow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  editorialDot: { borderRadius: 999 },
  editorialRow: { flexDirection: 'row', alignItems: 'center' },
  editorialTextCol: { flex: 1, minWidth: 0 },
  editorialPlay: { alignItems: 'center', justifyContent: 'center' },
  editorialPill: { position: 'absolute', height: 20, borderRadius: 999, borderWidth: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, zIndex: 9 },
  auroraCard: { overflow: 'hidden', borderRadius: 16 },
  auroraBlob: { position: 'absolute', borderRadius: 999, opacity: 0.6 },
  auroraCoverWrap: { position: 'absolute', overflow: 'hidden' },
  auroraHalo: { position: 'absolute', borderWidth: 1 },
  auroraTitleRow: { position: 'absolute', flexDirection: 'row', alignItems: 'center' },
  auroraCountChip: { borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  auroraPill: { position: 'absolute', borderRadius: 11, borderWidth: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, height: 20 },
  auroraDot: {},
  auroraPlayWrap: { position: 'absolute', alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  auroraPlayCircle: { alignItems: 'center', justifyContent: 'center' },
  vinylCard: { overflow: 'hidden', borderRadius: 16 },
  vinylDisc: { position: 'absolute', alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  vinylRing: { position: 'absolute', borderWidth: 1 },
  vinylLabel: { position: 'absolute', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  vinylHole: { position: 'absolute', borderWidth: 1 },
  vinylTop: { position: 'absolute', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  vinylEyebrow: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
  vinylDot: {},
  vinylLine: { borderRadius: 1 },
  vinylPill: { borderRadius: 999, borderWidth: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, height: 20 },
  vinylCopy: { position: 'absolute' },
  vinylPlay: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  vinylPlayInner: { alignItems: 'center', justifyContent: 'center' },
})
