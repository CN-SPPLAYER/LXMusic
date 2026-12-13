import { memo } from 'react'
import { View } from 'react-native'

import ToggleSettingItem from '@/components/setting/ToggleSettingItem'
import { createStyle } from '@/utils/tools'

export default memo(() => (
  <View style={styles.content}>
    <ToggleSettingItem
      settingKey="player.lyricDissolveEffect"
      label="setting_lyric_dissolve_effect"
    />
  </View>
))

const styles = createStyle({
  content: {
    marginTop: 5,
  },
})
