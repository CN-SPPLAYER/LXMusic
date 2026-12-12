import { memo, useCallback } from 'react'
import { Pressable, View } from 'react-native'
import Svg, { Circle, Path, Rect } from 'react-native-svg'
import Text from '@/components/common/Text'
import CheckBoxItem from '@/screens/Home/Views/Setting/components/CheckBoxItem'
import Slider from '@/screens/Home/Views/Setting/components/Slider'
import { updateSetting } from '@/core/common'
import { previewSongTransition } from '@/core/player/songTransition'
import { useI18n } from '@/lang'
import { useSettingValue } from '@/store/setting/hook'
import { useTheme } from '@/store/theme/hook'
import { useWindowSize } from '@/utils/hooks'
import { createStyle } from '@/utils/tools'
import { getPageScaleSoft } from '@/utils/pixelRatio'
import { parseColor, toCssRgba } from '@/utils/color'

type Mode = LX.AppSetting['player.songTransitionMode']

const MixIcon = ({ size, color }: { size: number; color: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx="9.2" cy="12" r="5.8" stroke={color} strokeWidth="1.7" />
    <Circle cx="14.8" cy="12" r="5.8" stroke={color} strokeWidth="1.7" />
  </Svg>
)

const FadeIcon = ({ size, color }: { size: number; color: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M4 6.4l7.2 5.6-7.2 5.6z" fill={color} />
    <Path d="M12.4 6.4L19.6 12l-7.2 5.6z" fill={color} opacity={0.42} />
  </Svg>
)

const GaplessIcon = ({ size, color }: { size: number; color: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M5.8 15.4a6.6 6.6 0 1 1 12.4-2.6"
      stroke={color}
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <Path
      d="M18.6 8.6l-.5 4.6-4.4-1.5"
      stroke={color}
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
)

const StereoIcon = ({ size, color }: { size: number; color: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Rect x="2.6" y="9.6" width="2.6" height="4.8" rx="1.3" fill={color} />
    <Rect x="7.1" y="6.6" width="2.6" height="10.8" rx="1.3" fill={color} />
    <Rect x="11.6" y="3.6" width="2.6" height="16.8" rx="1.3" fill={color} />
    <Rect x="16.1" y="6.6" width="2.6" height="10.8" rx="1.3" fill={color} />
    <Rect x="20.6" y="9.6" width="2.6" height="4.8" rx="1.3" fill={color} />
  </Svg>
)

const PreviewIcon = ({ size, color }: { size: number; color: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M8.5 5.2l10.6 6.8-10.6 6.8z" fill={color} />
  </Svg>
)

const MODES: Array<{ key: Mode; label: keyof typeof import('@/lang/zh-cn.json'); Icon: typeof MixIcon }> = [
  { key: 'mix', label: 'setting_play_song_transition_mix', Icon: MixIcon },
  { key: 'fade', label: 'setting_play_song_transition_fade', Icon: FadeIcon },
  { key: 'gapless', label: 'setting_play_song_transition_gapless', Icon: GaplessIcon },
  { key: 'stereo', label: 'setting_play_song_transition_stereo', Icon: StereoIcon },
]

export default memo(() => {
  const t = useI18n()
  const theme = useTheme()
  const enabled = useSettingValue('player.isEnableSongTransition')
  const mode = useSettingValue('player.songTransitionMode')
  const duration = useSettingValue('player.songTransitionDuration')
  const { width } = useWindowSize()
  const scale = getPageScaleSoft(width)
  const primaryRgb = parseColor(theme['c-primary'])
  const selectedBg = toCssRgba(primaryRgb, 0.12)
  const previewBg = toCssRgba(primaryRgb, 0.14)

  const handleToggle = useCallback((next: boolean) => {
    updateSetting({ 'player.isEnableSongTransition': next })
  }, [])

  const handleMode = useCallback((next: Mode) => {
    updateSetting({ 'player.songTransitionMode': next })
  }, [])

  const handleDuration = useCallback((value: number) => {
    updateSetting({ 'player.songTransitionDuration': Math.round(value) })
  }, [])

  return (
    <View style={styles.container}>
      <CheckBoxItem
        check={enabled}
        label={t('setting_play_song_transition')}
        onChange={handleToggle}
      />
      {enabled ? (
        <View style={[styles.body, { paddingHorizontal: Math.round(16 * scale) }]}>
          <View style={styles.modes}>
            {MODES.map(({ key, label, Icon }) => {
              const selected = mode === key
              return (
                <Pressable
                  key={key}
                  onPress={() => handleMode(key)}
                  style={({ pressed }) => [
                    styles.mode,
                    {
                      opacity: pressed ? 0.6 : 1,
                      borderColor: selected
                        ? theme['c-primary']
                        : theme['c-border-background'],
                      backgroundColor: selected
                        ? selectedBg
                        : theme['c-content-background'],
                    },
                  ]}
                >
                  <Icon size={Math.round(23 * scale)} color={selected ? theme['c-primary'] : theme['c-450']} />
                  <Text
                    size={11}
                    color={selected ? theme['c-primary'] : theme['c-450']}
                    style={styles.modeLabel}
                  >
                    {t(label)}
                  </Text>
                </Pressable>
              )
            })}
          </View>
          <View style={styles.descRow}>
            <Text size={11} color={theme['c-font-label']} style={styles.desc}>
              {t('setting_play_song_transition_desc')}
            </Text>
            {mode === 'gapless' ? null : (
              <Pressable
                onPress={previewSongTransition}
                style={({ pressed }) => [
                  styles.preview,
                  {
                    opacity: pressed ? 0.6 : 1,
                    backgroundColor: previewBg,
                  },
                ]}
              >
                <PreviewIcon size={Math.round(13 * scale)} color={theme['c-primary']} />
              </Pressable>
            )}
          </View>
          {mode === 'gapless' ? null : (
            <View style={styles.durationRow}>
              <Text size={12} color={theme['c-font']}>
                {t('setting_play_song_transition_duration')}
              </Text>
              <Slider
                value={duration}
                minimumValue={1}
                maximumValue={12}
                step={1}
                onSlidingComplete={handleDuration}
              />
              <Text size={12} color={theme['c-font-label']}>
                {t('setting_play_song_transition_duration_value', { num: Math.round(duration) })}
              </Text>
            </View>
          )}
        </View>
      ) : null}
    </View>
  )
})

const styles = createStyle({
  container: {
    marginTop: 5,
  },
  body: {
    marginTop: 4,
    marginBottom: 6,
  },
  modes: {
    flexDirection: 'row',
    gap: 8,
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
  modeLabel: {
    marginTop: 6,
  },
  desc: {
    flexShrink: 1,
  },
  descRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 10,
  },
  preview: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  durationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
  },
})
