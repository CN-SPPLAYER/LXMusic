import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput as RNTextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native'

import { useI18n } from '@/lang'
import { useSurface, useTheme } from '@/store/theme/hook'
import { useStatusbarHeight } from '@/store/common/hook'
import { CUSTOM_FONT_FAMILY } from '@/utils/nativeModules/font'
import { useSettingValue } from '@/store/setting/hook'
import { updateSetting } from '@/core/common'
import { isOnlinePlatformVisible } from '@/core/onlineVisibility'
import searchMusicState from '@/store/search/music/state'
import searchState, { type SearchType } from '@/store/search/state'
import {
  addHistoryWord,
  clearHistoryList,
  getSearchHistory,
  removeHistoryWord,
} from '@/core/search/search'
import { startMusicRecognition } from '@/core/musicRecognition'
import { getList as getHotSearchList } from '@/core/hotSearch'
import kwTipSearch from '@/utils/musicSdk/kw/tipSearch'

import { createStyle } from '@/utils/tools'
import { setSpText } from '@/utils/pixelRatio'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import { SvgIcon } from '@/components/common/SvgIcon'
import StatusBar from '@/components/common/StatusBar'
import SonglistDetail from '@/screens/SonglistDetail'
import type { ListInfoItem } from '@/store/search/songlist/state'
import SearchList, { type ListType } from '@/screens/Home/Views/Search/List'
import PageTopBar from './PageTopBar'
import SlideInFromRight from '@/components/common/SlideInFromRight'
import { SEARCH } from '@/theme/sectionMetrics'

import { useBottomPlayerSafePadding } from '@/hooks/useBottomPlayerSafePadding'

const S = {
  pagePaddingH: 12,
  searchBoxHeight: 40,
  searchBoxRadius: 20,
  headerGap: 4,
  typeRowPaddingV: 8,
  typeRowGap: 8,
  chipRadiusFull: SEARCH.chip.radius,
  chipPaddingH: SEARCH.chip.paddingH,
  chipFont: SEARCH.chip.font,
  chipGap: 4,
  chipH: 34,
  pillShellPad: 3,
  pillShellH: 34 + 6,
  curtainMaxH: SEARCH.curtain.maxHeight,
  curtainRadius: SEARCH.curtain.radius,
  boardRowH: SEARCH.board.rowHeight,
  boardColumnGap: SEARCH.board.columnGap,
  boardFont: SEARCH.board.textSize,
  boardRankFont: 12,
  boardRankWidth: SEARCH.board.rankWidth2,
  boardRankWidth3: SEARCH.board.rankWidth3,
  boardRankGap: SEARCH.board.rankGap,
  boardColumnRatio: SEARCH.board.columnWidthRatio,
  hotRowsPerColumn: SEARCH.board.rowsPerColumn,
  historyRowsPerColumn: 8,
  discoveryPaddingH: 4,
  boardBoxInset: 8,
  sectionTitleFont: SEARCH.historyHeader.titleFont,
  sectionActionFont: SEARCH.historyHeader.clearFont,
  boardBoxPadding: 8,
  boardBoxRadius: 12,
} as const

const RANK_COLOR = SEARCH.board.rankColor

const SEARCH_TYPES: SearchType[] = ['music', 'singer', 'songlist', 'album', 'mv']

type PlatformId = LX.OnlineSource | 'bilibili' | 'aggregate'

interface PlatformOption {
  id: PlatformId
  name: string
}

const PLATFORM_NAMES: Partial<Record<PlatformId, string>> = {
  aggregate: '聚众搜索',
  tx: '企鹅',
  wy: '网易',
  kg: '酷狗',
  kw: '酷我',
  mg: '咪咕',
  bilibili: '哔哩',
}

const PLATFORMS_BY_TYPE: Record<SearchType, PlatformId[]> = {
  music: ['aggregate', 'kg', 'wy', 'tx', 'kw', 'mg', 'bilibili'],
  songlist: ['kg', 'wy', 'tx', 'kw', 'mg'],
  singer: ['kg', 'wy', 'tx'],
  album: ['kg', 'wy', 'tx'],
  mv: ['kg', 'wy', 'tx'],
}

const typesForPlatform = (platform: PlatformId): SearchType[] =>
  SEARCH_TYPES.filter((type) => PLATFORMS_BY_TYPE[type].includes(platform))

const runtimeSources = (): PlatformId[] =>
  searchMusicState.sources.filter((item) => item !== 'all') as PlatformId[]

const estimateTextWidth = (text = '', fontSize: number): number => {
  let width = 0
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0
    width += code > 0x2e80 ? fontSize : fontSize * 0.55
  }
  return width
}

const chipTextWidth = (text: string, em: number): number => {
  let width = 0
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0
    width += code > 0x2e80 ? em : em * 0.62
  }
  return Math.ceil(width) + 1
}

interface WordColumnBoardProps {
  words: string[]
  rowsPerColumn: number
  hostWidth: number
  color: string
  onSelect: (word: string) => void
  onLongPress?: (word: string) => void
}

const WordColumnBoard = memo(
  ({ words, rowsPerColumn, hostWidth, color, onSelect, onLongPress }: WordColumnBoardProps) => {
    const showRank = true
    const rankWidth = words.length >= 100 ? S.boardRankWidth3 : S.boardRankWidth
    const leadWidth = rankWidth + S.boardRankGap
    const columns = useMemo(() => {
      const chunks: string[][] = []
      for (let index = 0; index < words.length; index += rowsPerColumn) {
        chunks.push(words.slice(index, index + rowsPerColumn))
      }
      return chunks
    }, [words, rowsPerColumn])

    const columnWidths = useMemo(
      () =>
        columns.map((group) => {
          let widest = 0
          for (const word of group) {
            const width = estimateTextWidth(word, S.boardFont)
            if (width > widest) widest = width
          }
          return widest + leadWidth + 2
        }),
      [columns, leadWidth]
    )

    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={{ flexDirection: 'row', gap: S.boardColumnGap }}>
          {columns.map((group, columnIndex) => (
            <View key={`col_${columnIndex}`} style={{ minWidth: columnWidths[columnIndex] }}>
              {group.map((word, rowIndex) => (
                <TouchableOpacity
                  key={`${columnIndex}_${word}`}
                  activeOpacity={0.7}
                  onPress={() => onSelect(word)}
                  onLongPress={onLongPress ? () => onLongPress(word) : undefined}
                  style={[styles.boardRow, { minHeight: S.boardRowH }]}
                >
                  {showRank ? (
                    <Text
                      size={S.boardRankFont}
                      color={RANK_COLOR}
                      style={[styles.boardRank, { width: rankWidth, marginRight: S.boardRankGap }]}
                    >
                      {String(columnIndex * rowsPerColumn + rowIndex + 1)}
                    </Text>
                  ) : null}
                  <Text size={S.boardFont} color={color} style={styles.boardWord}>
                    {word}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
    )
  }
)

interface ChipProps {
  label: string
  selected: boolean
  onPress: () => void
}

const Chip = memo(({ label, selected, onPress }: ChipProps) => {
  const theme = useTheme()
  const surface = useSurface()
  return (
    <View
      style={[styles.chipClip, { backgroundColor: selected ? surface.elevated : 'transparent' }]}
    >
      <Pressable
        android_ripple={{ color: theme['c-primary-light-200-alpha-700'], borderless: false }}
        onPress={onPress}
        style={({ pressed }) => [
          styles.chip,
          Platform.OS === 'android' ? null : { opacity: pressed ? 0.6 : 1 },
        ]}
      >
        <Text size={S.chipFont} color={selected ? theme['c-font'] : theme['c-font-label']}>
          {label}
        </Text>
      </Pressable>
    </View>
  )
})

const TIP_SEARCH_DEBOUNCE_MS = 250

let hotCache: string[] = []

const SearchPage = memo(() => {
  const theme = useTheme()
  const surface = useSurface()
  const customFontFamily = theme['font-family'] ? CUSTOM_FONT_FAMILY : undefined
  const t = useI18n()
  const statusBarHeight = useStatusbarHeight()
  const safeBottom = useBottomPlayerSafePadding()
  const { width: windowWidth } = useWindowDimensions()

  const listRef = useRef<ListType>(null)
  const inputRef = useRef<RNTextInput>(null)
  const keywordRef = useRef('')
  const tipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const tipSeqRef = useRef(0)

  const [keyword, setKeyword] = useState('')
  const [tipList, setTipList] = useState<string[]>([])
  const [showTipList, setShowTipList] = useState(false)
  const [hasSubmitted, setHasSubmitted] = useState(false)
  const [type, setType] = useState<SearchType>('music')
  const preferredSource = useSettingValue('search.lastPlatform')
  const [curtainOpen, setCurtainOpen] = useState(false)
  const [searchSeq, setSearchSeq] = useState(0)
  const [selectedList, setSelectedList] = useState<ListInfoItem | null>(null)

  const [hotWords, setHotWords] = useState<string[]>(hotCache)
  const [hotLoading, setHotLoading] = useState(false)
  const [hotError, setHotError] = useState(false)
  const [history, setHistory] = useState<string[]>([])

  const onlineVisibility = useSettingValue('online.platformVisibility')
  const isShowHotSearch = useSettingValue('search.isShowHotSearch')
  const isShowHistorySearch = useSettingValue('search.isShowHistorySearch')
  const availableSources = useMemo(() => {
    const runtime = runtimeSources().filter((id) => isOnlinePlatformVisible(id, 'search'))
    return (id: PlatformId) =>
      id === 'aggregate' ? runtime.includes('kg') || runtime.includes('wy') : runtime.includes(id)
  }, [onlineVisibility])

  const platformOptions: PlatformOption[] = useMemo(
    () =>
      PLATFORMS_BY_TYPE[type]
        .filter(availableSources)
        .map((id) => ({ id, name: PLATFORM_NAMES[id] ?? id })),
    [type, availableSources]
  )

  const source = platformOptions.find(option => option.id === preferredSource)?.id ?? platformOptions[0]?.id

  const typeOptions = useMemo(() => {
    const supported = SEARCH_TYPES.filter(type => PLATFORMS_BY_TYPE[type].some(availableSources))
    return [type, ...supported.filter((item) => item !== type)].filter((item) =>
      supported.includes(item)
    )
  }, [availableSources, type])

  const chipEm = setSpText(S.chipFont)

  const chipW = useCallback(
    (label: string) => chipTextWidth(label, chipEm) + S.chipPaddingH * 2 + 2,
    [chipEm]
  )

  const pillWidth = useMemo(
    () => chipW(t(`search_type_${type}`)) + S.pillShellPad * 2 + 2,
    [chipW, t, type]
  )

  const curtainWidth = useMemo(
    () =>
      Math.max(...SEARCH_TYPES.map((item) => chipW(t(`search_type_${item}`)))) +
      S.pillShellPad * 2 +
      2,
    [chipW, t]
  )

  const loadHot = useCallback((refresh = false) => {
    setHotLoading(true)
    setHotError(false)
    void getHotSearchList('all', refresh)
      .then((words) => {
        if (!words.length) {
          setHotError(true)
          return
        }
        hotCache = words
        setHotWords(words)
      })
      .catch(() => {
        setHotError(true)
      })
      .finally(() => {
        setHotLoading(false)
      })
  }, [])

  useEffect(() => {
    void getSearchHistory().then((list) => setHistory([...list]))
  }, [])

  useEffect(() => {
    if (!isShowHotSearch) return
    loadHot()
  }, [loadHot, isShowHotSearch])

  const cancelPendingTip = useCallback(() => {
    tipSeqRef.current += 1
    if (tipTimerRef.current) {
      clearTimeout(tipTimerRef.current)
      tipTimerRef.current = null
    }
  }, [])

  const runSearch = useCallback(
    (text: string) => {
      if (!text || !source) return
      listRef.current?.loadList(text, source, type)
    },
    [source, type]
  )

  useEffect(() => cancelPendingTip, [cancelPendingTip])

  useEffect(() => {
    if (!hasSubmitted || showTipList) return
    runSearch(keywordRef.current)
  }, [hasSubmitted, runSearch, searchSeq, showTipList])

  const handleChangeText = useCallback(
    (text: string) => {
      keywordRef.current = text
      setKeyword(text)
      cancelPendingTip()
      setHasSubmitted(false)
      const trimmed = text.trim()
      if (!trimmed) {
        setTipList([])
        setShowTipList(false)
        setSelectedList(null)
        return
      }
      const seq = tipSeqRef.current
      tipTimerRef.current = setTimeout(() => {
        tipTimerRef.current = null
        if (seq !== tipSeqRef.current) return
        void kwTipSearch
          .search(trimmed)
          .then((list) => {
            if (seq !== tipSeqRef.current) return
            const nextList = (Array.isArray(list) ? list : []).filter(
              (item) => typeof item === 'string' && item.trim().length > 0
            )
            setTipList(nextList)
            setShowTipList(true)
          })
          .catch(() => {
            if (seq !== tipSeqRef.current) return
            setTipList([])
            setShowTipList(true)
          })
      }, TIP_SEARCH_DEBOUNCE_MS)
    },
    [cancelPendingTip]
  )

  const handleSubmit = useCallback(
    (text: string) => {
      const trimmed = text.trim()
      cancelPendingTip()
      inputRef.current?.blur()
      setSelectedList(null)
      setShowTipList(false)
      setTipList([])
      keywordRef.current = trimmed
      if (!trimmed) {
        setKeyword('')
        setHasSubmitted(false)
        return
      }
      setKeyword(trimmed)
      setHasSubmitted(true)
      setSearchSeq((seq) => seq + 1)
      void addHistoryWord(trimmed).then(() => {
        setHistory([...searchState.historyList])
      })
    },
    [cancelPendingTip]
  )

  const handlePickWord = useCallback(
    (word: string) => {
      cancelPendingTip()
      inputRef.current?.blur()
      setCurtainOpen(false)
      setSelectedList(null)
      setShowTipList(false)
      setTipList([])
      keywordRef.current = word
      setKeyword(word)
      setHasSubmitted(true)
      setSearchSeq((seq) => seq + 1)
      void addHistoryWord(word).then(() => {
        setHistory([...searchState.historyList])
      })
    },
    [cancelPendingTip]
  )

  const handleTypeChange = useCallback((next: SearchType) => {
    setCurtainOpen(false)
    setType(next)
    setSelectedList(null)
  }, [])

  const handleSourceChange = useCallback((next: PlatformId) => {
    updateSetting({ 'search.lastPlatform': next })
    const supported = typesForPlatform(next)
    setType((current) => (supported.includes(current) ? current : supported[0]))
    setSelectedList(null)
  }, [])

  const handleClearHistory = useCallback(() => {
    clearHistoryList()
    setHistory([])
  }, [])

  const handleRemoveHistoryWord = useCallback((word: string) => {
    const index = searchState.historyList.indexOf(word)
    if (index < 0) return
    removeHistoryWord(index)
    setHistory([...searchState.historyList])
  }, [])

  const handleClearInput = useCallback(() => {
    cancelPendingTip()
    keywordRef.current = ''
    setKeyword('')
    setTipList([])
    setShowTipList(false)
    setHasSubmitted(false)
    setSelectedList(null)
    setCurtainOpen(false)
  }, [cancelPendingTip])

  const showDiscovery = keyword.trim().length === 0
  const showSuggestionList = showTipList && keyword.trim().length > 0 && tipList.length > 0
  const boardHostWidth =
    windowWidth -
    S.pagePaddingH * 2 -
    S.discoveryPaddingH * 2 -
    S.boardBoxInset * 2 -
    S.boardBoxPadding * 2

  return (
    <>
      <StatusBar />
      <View style={styles.container}>
        <PageTopBar
          title={t('bottom_nav_search')}
          right={
            <TouchableOpacity
              style={styles.recognitionBtn}
              activeOpacity={0.7}
              accessibilityRole="button"
              onPress={() => void startMusicRecognition()}
            >
              <SvgIcon name="music-recognition" size={22} color={theme['c-font']} />
            </TouchableOpacity>
          }
        />
        <View style={styles.header}>
          <View
            style={[
              styles.searchBox,
              {
                backgroundColor: surface.surface,
                borderColor: surface.border,
                borderWidth: StyleSheet.hairlineWidth,
              },
            ]}
          >
            <Icon name="search-2" size={16} color={theme['c-font-label']} />
            <RNTextInput
              ref={inputRef}
              style={[
                styles.input,
                { color: theme['c-font'] },
                customFontFamily ? { fontFamily: customFontFamily } : null,
              ]}
              placeholder={`${t('bottom_nav_search')}${t('search_type_music')}、${t('search_type_singer')}、${t('search_type_songlist')}`}
              placeholderTextColor={theme['c-font-label']}
              placeholderTextStyle={customFontFamily ? { fontFamily: customFontFamily } : undefined}
              value={keyword}
              returnKeyType="search"
              onChangeText={handleChangeText}
              onSubmitEditing={({ nativeEvent }) => handleSubmit(nativeEvent.text)}
            />
            {keyword ? (
              <TouchableOpacity
                onPress={handleClearInput}
                style={styles.clearBtn}
                activeOpacity={0.7}
              >
                <Icon name="close" size={16} color={theme['c-font-label']} />
              </TouchableOpacity>
            ) : null}
          </View>

          <View style={styles.typeRow}>
            <View>
              <View
                style={[
                  styles.pillShell,
                  {
                    minWidth: pillWidth,
                    backgroundColor: surface.surface,
                    borderColor: surface.border,
                    borderWidth: StyleSheet.hairlineWidth,
                  },
                  curtainOpen ? styles.pillShellHidden : null,
                ]}
              >
                <Chip
                  label={t(`search_type_${type}`)}
                  selected
                  onPress={() => setCurtainOpen((open) => !open)}
                />
              </View>

              {curtainOpen ? (
                <View
                  style={[
                    styles.curtain,
                    {
                      width: curtainWidth,
                      backgroundColor: theme['c-popup-background'],
                      borderColor: surface.border,
                      borderWidth: StyleSheet.hairlineWidth,
                    },
                  ]}
                >
                  {typeOptions.map((item) => (
                    <Chip
                      key={item}
                      label={t(`search_type_${item}`)}
                      selected={item === type}
                      onPress={() => handleTypeChange(item)}
                    />
                  ))}
                </View>
              ) : null}
            </View>

            <View
              style={[
                styles.platformShell,
                {
                  backgroundColor: surface.surface,
                  borderColor: surface.border,
                  borderWidth: StyleSheet.hairlineWidth,
                },
              ]}
            >
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.pillScroll}
                contentContainerStyle={styles.pillRow}
              >
                {platformOptions.map((item) => (
                  <Chip
                    key={item.id}
                    label={item.name}
                    selected={item.id === source}
                    onPress={() => handleSourceChange(item.id)}
                  />
                ))}
              </ScrollView>
            </View>
          </View>
        </View>

        {showDiscovery ? (
          <ScrollView
            style={styles.content}
            contentContainerStyle={{ paddingBottom: safeBottom }}
            scrollEventThrottle={16}
            keyboardShouldPersistTaps="always"
            showsVerticalScrollIndicator={false}
          >
            {isShowHotSearch ? (
              <>
                <View style={styles.sectionRow}>
                  <Text
                    size={S.sectionTitleFont}
                    color={theme['c-font']}
                    style={styles.sectionTitle}
                  >
                    {t('search_hot_search')}
                  </Text>
                  <TouchableOpacity activeOpacity={0.7} onPress={() => loadHot(true)}>
                    <Text size={S.sectionActionFont} color={theme['c-font-label']}>
                      {t('search_hot_search_refresh')}
                    </Text>
                  </TouchableOpacity>
                </View>
                {hotWords.length || hotLoading || hotError ? (
                  <View
                    style={[
                      styles.boardBox,
                      {
                        backgroundColor: surface.surface,
                        borderColor: surface.border,
                      },
                    ]}
                  >
                    {hotWords.length ? (
                      <WordColumnBoard
                        words={hotWords}
                        rowsPerColumn={S.hotRowsPerColumn}
                        hostWidth={boardHostWidth}
                        color={theme['c-font']}
                        onSelect={handlePickWord}
                      />
                    ) : hotLoading ? (
                      <Text
                        size={S.sectionActionFont}
                        color={theme['c-font-label']}
                        style={styles.boardState}
                      >
                        {t('list_loading')}
                      </Text>
                    ) : (
                      <TouchableOpacity activeOpacity={0.7} onPress={() => loadHot(true)}>
                        <Text
                          size={S.sectionActionFont}
                          color={theme['c-font-label']}
                          style={styles.boardState}
                        >
                          {t('list_error')}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                ) : null}
              </>
            ) : null}

            {isShowHistorySearch && history.length ? (
              <>
                <View style={styles.sectionRow}>
                  <Text
                    size={S.sectionTitleFont}
                    color={theme['c-font']}
                    style={styles.sectionTitle}
                  >
                    {t('search_history_search')}
                  </Text>
                  <TouchableOpacity activeOpacity={0.7} onPress={handleClearHistory}>
                    <Text size={S.sectionActionFont} color={theme['c-font-label']}>
                      {t('search_history_clear')}
                    </Text>
                  </TouchableOpacity>
                </View>
                <View
                  style={[
                    styles.boardBox,
                    {
                      backgroundColor: surface.surface,
                      borderColor: surface.border,
                    },
                  ]}
                >
                  <WordColumnBoard
                    words={history}
                    rowsPerColumn={S.historyRowsPerColumn}
                    hostWidth={boardHostWidth}
                    color={theme['c-font']}
                    onSelect={handlePickWord}
                    onLongPress={handleRemoveHistoryWord}
                  />
                </View>
              </>
            ) : null}
          </ScrollView>
        ) : showSuggestionList ? (
          <ScrollView
            style={styles.content}
            contentContainerStyle={[styles.tipListContent, { paddingBottom: safeBottom }]}
            keyboardShouldPersistTaps="always"
            showsVerticalScrollIndicator={false}
          >
            <View
              style={[
                styles.tipBox,
                {
                  backgroundColor: surface.surface,
                  borderColor: surface.border,
                },
              ]}
            >
              {tipList.map((item, index) => (
                <TouchableOpacity
                  key={`${item}_${index}`}
                  activeOpacity={0.7}
                  onPress={() => handlePickWord(item)}
                  style={[
                    styles.tipRow,
                    index > 0
                      ? {
                          borderTopColor: surface.border,
                          borderTopWidth: StyleSheet.hairlineWidth,
                        }
                      : null,
                  ]}
                >
                  <Icon name="search-2" size={16} color={theme['c-font-label']} />
                  <Text size={14} color={theme['c-font']} style={styles.tipText} numberOfLines={1}>
                    {item}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </ScrollView>
        ) : (
          <View style={styles.content}>
            <SearchList
              ref={listRef}
              onSearch={handleSubmit}
              onOpenDetail={(item) => setSelectedList(item)}
            />
          </View>
        )}
      </View>

      {selectedList ? (
        <SlideInFromRight onClosed={() => setSelectedList(null)}>
          {(close) => (
            <SonglistDetail
              info={selectedList}
              onBack={close}
              initialScrollToInfo={null}
              showSubscribe
            />
          )}
        </SlideInFromRight>
      ) : null}
    </>
  )
})

const styles = createStyle({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: S.pagePaddingH,
  },
  recognitionBtn: {
    padding: 6,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    paddingHorizontal: 12,
    height: S.searchBoxHeight,
    borderRadius: S.searchBoxRadius,
    borderWidth: 1,
  },
  input: {
    flex: 1,
    minWidth: 0,
    marginLeft: 8,
    padding: 0,
    fontSize: 14,
  },
  clearBtn: {
    padding: 4,
  },
  typeRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: S.typeRowGap,
    marginTop: S.headerGap,
    paddingVertical: S.typeRowPaddingV,
  },
  chipClip: {
    borderRadius: S.chipRadiusFull,
    overflow: 'hidden',
  },
  chip: {
    minHeight: S.chipH,
    borderRadius: S.chipRadiusFull,
    paddingHorizontal: S.chipPaddingH,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  pillShell: {
    flexDirection: 'row',
    alignItems: 'center',

    justifyContent: 'center',
    minHeight: S.pillShellH,
    borderRadius: S.chipRadiusFull,
    paddingHorizontal: S.pillShellPad,

    overflow: 'hidden',
  },
  pillShellHidden: {
    opacity: 0,
  },
  platformShell: {
    flexGrow: 0,
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: S.pillShellH,
    borderRadius: S.chipRadiusFull,
    paddingHorizontal: S.pillShellPad,
    overflow: 'hidden',
  },
  pillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.chipGap,
  },
  pillScroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  curtain: {
    position: 'absolute',
    top: 0,
    left: 0,
    maxHeight: S.curtainMaxH,
    borderRadius: S.curtainRadius,
    padding: S.pillShellPad,
    gap: S.chipGap,
    alignItems: 'center',
    zIndex: 10,

    overflow: 'hidden',
  },
  content: {
    flex: 1,
    marginTop: 6,
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: S.discoveryPaddingH + S.boardBoxInset,
    marginTop: 4,
  },
  sectionTitle: {
    fontWeight: 'bold',
  },
  boardBox: {
    marginHorizontal: S.discoveryPaddingH + S.boardBoxInset,
    marginTop: 4,
    marginBottom: 8,
    padding: S.boardBoxPadding,
    borderRadius: S.boardBoxRadius,
    borderWidth: StyleSheet.hairlineWidth,
  },
  boardState: {
    paddingVertical: 12,
    textAlign: 'center',
  },
  boardRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  boardRank: {
    textAlign: 'right',
    fontWeight: '500',
  },
  boardWord: {
    flexShrink: 0,
  },
  tipListContent: {
    paddingHorizontal: S.pagePaddingH,
    paddingTop: 6,
  },
  tipBox: {
    borderRadius: S.boardBoxRadius,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  tipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 46,
    paddingHorizontal: 12,
  },
  tipText: {
    flex: 1,
  },
  detailOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 2,
  },
})

export default SearchPage
