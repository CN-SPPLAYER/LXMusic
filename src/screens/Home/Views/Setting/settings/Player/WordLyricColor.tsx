import { memo } from 'react'
import { StyleSheet, View, TouchableOpacity } from 'react-native'

import { updateSetting } from '@/core/common'
import { useI18n } from '@/lang'
import { useSettingValue } from '@/store/setting/hook'
import { useTheme } from '@/store/theme/hook'

import SubTitle from '../../components/SubTitle'

const playedColors = [
  '',
  '#08e664',
  '#fffa12',
  '#019ce4',
  '#ff1222',
  '#ef6976',
  '#c851d4',
  '#ffa600',
  '#ffffff',
]
const unplayColors = [
  '',
  '#ffffff',
  'rgba(255,255,255,0.45)',
  '#d0d0d0',
  '#08e664',
  '#019ce4',
  '#fffa12',
  '#ef6976',
]

const ColorItem = ({
  color,
  selected,
  onPress,
}: {
  color: string
  selected: boolean
  onPress: () => void
}) => {
  const theme = useTheme()
  return (
    <TouchableOpacity style={styles.item} activeOpacity={0.5} onPress={onPress}>
      <View
        style={[
          styles.colorContent,
          { borderColor: selected ? theme['c-primary'] : 'transparent' },
        ]}
      >
        <View style={[styles.image, { backgroundColor: color || 'transparent' }]} />
      </View>
    </TouchableOpacity>
  )
}

export default memo(() => {
  const t = useI18n()
  const playedColor = useSettingValue('player.wordLyricPlayedColor')
  const unplayColor = useSettingValue('player.wordLyricUnplayColor')

  return (
    <>
      <SubTitle title={t('setting_play_word_lyric_played_color')}>
        <View style={styles.list}>
          {playedColors.map((color, index) => (
            <ColorItem
              key={index.toString()}
              color={color}
              selected={playedColor === color}
              onPress={() => {
                updateSetting({ 'player.wordLyricPlayedColor': color })
              }}
            />
          ))}
        </View>
      </SubTitle>
      <SubTitle title={t('setting_play_word_lyric_unplay_color')}>
        <View style={styles.list}>
          {unplayColors.map((color, index) => (
            <ColorItem
              key={index.toString()}
              color={color}
              selected={unplayColor === color}
              onPress={() => {
                updateSetting({ 'player.wordLyricUnplayColor': color })
              }}
            />
          ))}
        </View>
      </SubTitle>
    </>
  )
})

const styles = StyleSheet.create({
  list: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  item: {
    marginRight: 15,
    marginTop: 5,
    alignItems: 'center',
    width: 26,
  },
  colorContent: {
    width: 26,
    height: 26,
    borderRadius: 4,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    width: 18,
    height: 18,
    borderRadius: 2,
    elevation: 1,
  },
})
