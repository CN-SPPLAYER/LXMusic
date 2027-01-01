import { useMemo } from 'react'
import { View } from 'react-native'
import { useSettingValue } from '@/store/setting/hook'
import { updateSetting } from '@/core/common'
import { useI18n } from '@/lang'
import CheckBox from '@/components/common/CheckBox'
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
  const flowStyle = useSettingValue('player.queLyricFlowStyle')
  const wordLyric = useSettingValue('player.isEnableWordByWordLyric')
  const playFade = useSettingValue('player.isEnablePlayFade')
  const options = useMemo(
    () => FLOW_STYLES.map((item) => ({ id: item.id, label: t(item.label) })),
    [t]
  )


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
          check={playFade}
          label={t('setting_play_pause_fade')}
          onChange={(value) => updateSetting({ 'player.isEnablePlayFade': value })}
        />
      </View>
    </View>
  )
}
