import { memo } from 'react'
import { View } from 'react-native'

import ToggleSettingItem from '@/components/setting/ToggleSettingItem'
import { updateSetting } from '@/core/common'
import { setDesktopLyricWordByWord } from '@/core/desktopLyric'
import { createStyle } from '@/utils/tools'

export default memo(() => (
  <View style={styles.content}>
    <ToggleSettingItem
      settingKey="desktopLyric.isWordByWord"
      label="setting_lyric_desktop_word_by_word"
      onChange={(next) => {
        void setDesktopLyricWordByWord(next).then(() => {
          updateSetting({ 'desktopLyric.isWordByWord': next })
        })
      }}
    />
  </View>
))

const styles = createStyle({
  content: {
    marginTop: 5,
  },
})
