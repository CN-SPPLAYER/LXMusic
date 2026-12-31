import { useMemo, useState } from 'react'
import { View } from 'react-native'
import { useSettingValue } from '@/store/setting/hook'
import { updateSetting } from '@/core/common'
import { useI18n } from '@/lang'
import CheckBox from '@/components/common/CheckBox'
import Slider, { type SliderProps } from '@/components/common/Slider'
import { useTheme } from '@/store/theme/hook'
import Text from '../PopupText'
import AlignRow from './AlignRow'
import styles from './style'

type FlowStyle = LX.AppSetting['player.queLyricFlowStyle']

const FLOW_STYLES: Array<{
  id: string
  label:
    | 'setting_que_lyric_flow_fluid'
    | 'setting_que_lyric_flow_classic'
    | 'setting_que_lyric_flow_static'
}> = [
  { id: '0', label: 'setting_que_lyric_flow_fluid' },
  { id: '1', label: 'setting_que_lyric_flow_classic' },
  { id: '2', label: 'setting_que_lyric_flow_static' },
]

export default () => {
  const t = useI18n()
  const theme = useTheme()
  const flowStyle = useSettingValue('player.queLyricFlowStyle')
  const wordLyric = useSettingValue('player.isEnableWordByWordLyric')
  const maskBlur = useSettingValue('player.queLyricMaskBlur')
  const playFade = useSettingValue('player.isEnablePlayFade')
  const springValue = useSettingValue('player.queSpringValue')
  const [sliderValue, setSliderValue] = useState(springValue)
  const [isSliding, setSliding] = useState(false)
  const options = useMemo(
    () => FLOW_STYLES.map((item) => ({ id: item.id, label: t(item.label) })),
    [t]
  )

  const handleSlidingStart: SliderProps['onSlidingStart'] = () => {
    setSliding(true)
  }
  const handleValueChange: SliderProps['onValueChange'] = (value) => {
    setSliderValue(value)
  }
  const handleSlidingComplete: SliderProps['onSlidingComplete'] = (value) => {
    setSliding(false)
    if (springValue === value) return
    updateSetting({ 'player.queSpringValue': value })
  }

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        <CheckBox
          marginBottom={3}
          check={wordLyric}
          label={t('setting_basic_word_by_word_lyric')}
          onChange={(value) => updateSetting({ 'player.isEnableWordByWordLyric': value })}
        />
      </View>
      <AlignRow
        label={t('setting_que_lyric_flow_style')}
        options={options}
        activeId={String(flowStyle)}
        onSelect={(id) => {
          updateSetting({ 'player.queLyricFlowStyle': Number(id) as FlowStyle })
        }}
      />
      <View style={styles.content}>
        <CheckBox
          marginBottom={3}
          check={maskBlur}
          label={t('setting_que_lyric_mask_blur')}
          onChange={(value) => updateSetting({ 'player.queLyricMaskBlur': value })}
        />
      </View>
      <View style={styles.content}>
        <CheckBox
          marginBottom={3}
          check={playFade}
          label={t('setting_play_pause_fade')}
          onChange={(value) => updateSetting({ 'player.isEnablePlayFade': value })}
        />
      </View>
      <View style={styles.container}>
        <Text>{t('setting_que_spring_value')}</Text>
        <View style={styles.content}>
          <Text style={styles.label} color={theme['c-font-label']}>
            {isSliding ? sliderValue : springValue}
          </Text>
          <Slider
            minimumValue={0}
            maximumValue={4}
            onSlidingComplete={handleSlidingComplete}
            onValueChange={handleValueChange}
            onSlidingStart={handleSlidingStart}
            step={1}
            value={springValue}
          />
        </View>
      </View>
    </View>
  )
}
