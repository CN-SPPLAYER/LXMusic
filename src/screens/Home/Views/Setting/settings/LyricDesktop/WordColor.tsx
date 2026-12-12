import { memo, useCallback } from 'react'
import { TouchableOpacity, View } from 'react-native'

import Text from '@/components/common/Text'
import { useTheme } from '@/store/theme/hook'
import { useSettingValue } from '@/store/setting/hook'
import { useI18n } from '@/lang'
import { updateSetting } from '@/core/common'
import { normalizeDesktopLyricColor, setDesktopLyricWordColor } from '@/core/desktopLyric'
import { showColorPickerModal } from '@/navigation/utils'
import { createStyle } from '@/utils/tools'
import SubTitle from '../../components/SubTitle'

const ColorRow = ({
  label,
  color,
  onPress,
}: {
  label: string
  color: string
  onPress: () => void
}) => {
  const theme = useTheme()
  return (
    <TouchableOpacity style={styles.row} activeOpacity={0.6} onPress={onPress}>
      <Text style={styles.label} color={theme['c-font']}>
        {label}
      </Text>
      <View style={{ ...styles.swatchWrap, borderColor: theme['c-300'] }}>
        <View style={{ ...styles.swatch, backgroundColor: color }} />
      </View>
    </TouchableOpacity>
  )
}

export default memo(() => {
  const t = useI18n()
  const theme = useTheme()
  const unplayColor = useSettingValue('desktopLyric.style.wordUnplayColor')

  const handlePick = useCallback(async () => {
    const picked = await showColorPickerModal(
      unplayColor,
      t('setting_lyric_desktop_word_unplay_color')
    )
    if (!picked) return
    const normalized = normalizeDesktopLyricColor(picked) ?? picked
    const result = await setDesktopLyricWordColor(normalized)
    updateSetting({ 'desktopLyric.style.wordUnplayColor': result.unplayColor })
  }, [unplayColor, t])

  return (
    <SubTitle title={t('setting_lyric_desktop_word_colors')}>
      <View style={styles.content}>
        <ColorRow
          label={t('setting_lyric_desktop_word_unplay_color')}
          color={unplayColor}
          onPress={() => {
            void handlePick()
          }}
        />
        <Text style={styles.hint} color={theme['c-450']} size={12}>
          {t('setting_lyric_desktop_word_played_color_follows_theme')}
        </Text>
      </View>
    </SubTitle>
  )
})

const styles = createStyle({
  content: {
    marginTop: 5,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  label: {
    fontSize: 14,
  },
  hint: {
    marginTop: 2,
  },
  swatchWrap: {
    width: 30,
    height: 30,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatch: {
    width: 22,
    height: 22,
    borderRadius: 4,
  },
})
