import { useRef } from 'react'
import { TouchableOpacity, View } from 'react-native'

import { createStyle } from '@/utils/tools'
import { usePlayMusicInfo } from '@/store/player/hook'
import { usePlayerForeground } from '@/screens/PlayDetail/usePlayerInk'
import { isOneDriveMusicInfo } from '@/core/oneDrive/utils'
import { openMvFromMusicInfo, hasMvFromMusicInfo } from '@/core/mv'
import MvBadge from '@/screens/PlayDetail/components/MvBadge'
import SettingPopup, { type SettingPopupType } from '../../components/SettingPopup'
import DesktopLyricBtn from '../components/DesktopLyricBtn'
import CommentBtn from '../components/CommentBtn'
import HeaderBtn, { BTN_WIDTH_RAW } from '../components/Btn'
import MusicAddBtn from './MusicAddBtn'
import usePageScale from '../usePageScale'

export default () => {
  const popupRef = useRef<SettingPopupType>(null)
  const playMusicInfo = usePlayMusicInfo()
  const foreground = usePlayerForeground()
  const isOneDrive = isOneDriveMusicInfo(playMusicInfo.musicInfo)
  const hasMv = hasMvFromMusicInfo(playMusicInfo.musicInfo)
  const { s } = usePageScale()

  const handleMvPress = () => {
    const musicInfo = playMusicInfo.musicInfo
    if (!musicInfo) return
    void openMvFromMusicInfo('progress' in musicInfo ? musicInfo.metadata.musicInfo : musicInfo)
  }

  return (
    <View style={{ ...styles.container, gap: s(4) }}>
      <DesktopLyricBtn />
      {isOneDrive ? null : <CommentBtn />}
      {hasMv ? (
        <TouchableOpacity
          style={{ ...styles.mvBtn, width: s(BTN_WIDTH_RAW), height: s(BTN_WIDTH_RAW) }}
          activeOpacity={0.6}
          onPress={handleMvPress}
        >
          <MvBadge color={foreground} />
        </TouchableOpacity>
      ) : null}
      <MusicAddBtn />
      <HeaderBtn icon="slider" onPress={() => popupRef.current?.show()} />
      <SettingPopup ref={popupRef} direction="horizontal" />
    </View>
  )
}

const styles = createStyle({
  container: {
    flexShrink: 0,
    flexGrow: 0,
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'absolute',
    height: '100%',
    left: 0,
    zIndex: 1,
  },
  mvBtn: {
    justifyContent: 'center',
    alignItems: 'center',
  },
})
