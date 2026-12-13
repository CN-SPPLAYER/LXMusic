import { View } from 'react-native'
import { useSettingValue } from '@/store/setting/hook'
import { updateSetting } from '@/core/common'
import { useI18n } from '@/lang'
import CheckBox from '@/components/common/CheckBox'
import styles from './style'

export default () => {
  const t = useI18n()
  const isDelayScroll = useSettingValue('playDetail.isDelayScroll')
  const progressSpectrum = useSettingValue('playDetail.progressSpectrum')

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        <CheckBox
          marginBottom={3}
          check={isDelayScroll}
          label={t('setting_play_detail_is_delay_scroll')}
          onChange={(value) => updateSetting({ 'playDetail.isDelayScroll': value })}
        />
        <CheckBox
          marginBottom={3}
          check={progressSpectrum}
          label={t('setting_progress_spectrum')}
          onChange={(value) => updateSetting({ 'playDetail.progressSpectrum': value })}
        />
      </View>
    </View>
  )
}
