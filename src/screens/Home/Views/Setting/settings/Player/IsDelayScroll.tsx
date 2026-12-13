import { memo } from 'react'
import { View } from 'react-native'

import ToggleSettingItem from '@/components/setting/ToggleSettingItem'
import { createStyle } from '@/utils/tools'

export default memo(() => (
  <View style={styles.content}>
    <ToggleSettingItem settingKey="playDetail.isDelayScroll" label="setting_play_detail_is_delay_scroll" />
  </View>
))

const styles = createStyle({
  content: {
    marginTop: 5,
  },
})
