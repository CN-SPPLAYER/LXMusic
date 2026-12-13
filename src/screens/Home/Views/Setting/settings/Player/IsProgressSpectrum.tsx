import { memo } from 'react'
import { View } from 'react-native'

import ToggleSettingItem from '@/components/setting/ToggleSettingItem'
import { createStyle } from '@/utils/tools'

export default memo(() => (
  <View style={styles.content}>
    <ToggleSettingItem settingKey="playDetail.progressSpectrum" label="setting_progress_spectrum" />
  </View>
))

const styles = createStyle({
  content: {
    marginTop: 5,
  },
})
