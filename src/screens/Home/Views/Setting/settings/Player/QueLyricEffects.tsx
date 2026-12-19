import { memo, useCallback } from 'react'
import { Pressable, View } from 'react-native'
import Text from '@/components/common/Text'
import CheckBoxItem from '@/screens/Home/Views/Setting/components/CheckBoxItem'
import Slider from '@/screens/Home/Views/Setting/components/Slider'
import { updateSetting } from '@/core/common'
import { useI18n } from '@/lang'
import { useSettingValue } from '@/store/setting/hook'
import { useTheme } from '@/store/theme/hook'
import { useWindowSize } from '@/utils/hooks'
import { createStyle } from '@/utils/tools'
import { getPageScaleSoft } from '@/utils/pixelRatio'
import { parseColor, toCssRgba } from '@/utils/color'

type FlowStyle = LX.AppSetting['player.queLyricFlowStyle']

const FLOW_STYLES: Array<{
  key: FlowStyle
  label:
    | 'setting_que_lyric_flow_fluid'
    | 'setting_que_lyric_flow_classic'
    | 'setting_que_lyric_flow_static'
}> = [
  { key: 0, label: 'setting_que_lyric_flow_fluid' },
  { key: 1, label: 'setting_que_lyric_flow_classic' },
  { key: 2, label: 'setting_que_lyric_flow_static' },
]

export default memo(() => {
  const t = useI18n()
  const theme = useTheme()
  const flowStyle = useSettingValue('player.queLyricFlowStyle')
  const springValue = useSettingValue('player.queSpringValue')
  const waveDisplay = useSettingValue('player.queWaveDisplay')
  const maskBlur = useSettingValue('player.queLyricMaskBlur')
  const playFade = useSettingValue('player.isEnablePlayFade')
  const { width } = useWindowSize()
  const scale = getPageScaleSoft(width)
  const primaryRgb = parseColor(theme['c-primary'])
  const selectedBg = toCssRgba(primaryRgb, 0.12)

  const handleFlowStyle = useCallback((next: FlowStyle) => {
    updateSetting({ 'player.queLyricFlowStyle': next })
  }, [])

  const handleSpringValue = useCallback((value: number) => {
    updateSetting({ 'player.queSpringValue': Math.round(value) })
  }, [])

  return (
    <View style={styles.container}>
      <View style={[styles.body, { paddingHorizontal: Math.round(16 * scale) }]}>
        <Text size={13} color={theme['c-font']}>
          {t('setting_que_lyric_flow_style')}
        </Text>
        <View style={styles.modes}>
          {FLOW_STYLES.map(({ key, label }) => {
            const selected = flowStyle === key
            return (
              <Pressable
                key={key}
                onPress={() => handleFlowStyle(key)}
                style={({ pressed }) => [
                  styles.mode,
                  {
                    opacity: pressed ? 0.6 : 1,
                    borderColor: selected ? theme['c-primary'] : theme['c-border-background'],
                    backgroundColor: selected ? selectedBg : theme['c-content-background'],
                  },
                ]}
              >
                <Text size={12} color={selected ? theme['c-primary'] : theme['c-450']}>
                  {t(label)}
                </Text>
              </Pressable>
            )
          })}
        </View>
        <Text size={11} color={theme['c-font-label']} style={styles.desc}>
          {t('setting_que_lyric_flow_style_tip')}
        </Text>
      </View>
      <CheckBoxItem
        check={waveDisplay}
        label={t('setting_que_wave_display')}
        onChange={(value) => updateSetting({ 'player.queWaveDisplay': value })}
      />
      <CheckBoxItem
        check={maskBlur}
        label={t('setting_que_lyric_mask_blur')}
        onChange={(value) => updateSetting({ 'player.queLyricMaskBlur': value })}
      />
      <CheckBoxItem
        check={playFade}
        label={t('setting_play_pause_fade')}
        onChange={(value) => updateSetting({ 'player.isEnablePlayFade': value })}
      />
      <View style={[styles.springRow, { paddingHorizontal: Math.round(16 * scale) }]}>
        <Text size={12} color={theme['c-font']}>
          {t('setting_que_spring_value')}
        </Text>
        <Slider
          value={springValue}
          minimumValue={0}
          maximumValue={4}
          step={1}
          onSlidingComplete={handleSpringValue}
        />
        <Text size={12} color={theme['c-font-label']}>
          {t('setting_que_spring_value_value', { num: Math.round(springValue) })}
        </Text>
      </View>
    </View>
  )
})

const styles = createStyle({
  container: {
    marginTop: 5,
  },
  body: {
    marginTop: 4,
    marginBottom: 8,
  },
  modes: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  mode: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  desc: {
    marginTop: 8,
  },
  springRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
  },
})
