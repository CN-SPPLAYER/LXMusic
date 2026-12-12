import { View } from 'react-native'

import Aside from './Aside'
import StatusBar from '@/components/common/StatusBar'
import Header from './Header'
import Main from './Main'
import PlayerBar from '@/components/player/PlayerBar'
import ToolOverlay from '../Vertical/ToolOverlay'
import { useSettingValue } from '@/store/setting/hook'
import { useHideBottomPlayer } from '@/hooks/useHideBottomPlayer'
import { createStyle } from '@/utils/tools'

export default ({ componentId }: { componentId: string }) => {
  const isFixedBottomPlayer = useSettingValue('player.isFixedBottomPlayer')
  const hideBottomPlayer = useHideBottomPlayer()

  return (
    <>
      <StatusBar />
      <View style={styles.container}>
        <Aside />
        <View style={styles.content}>
          <View style={styles.page}>
            <Header />
            <Main />
            { }
            <ToolOverlay variant="pane" />
          </View>
          {!hideBottomPlayer && isFixedBottomPlayer ? (
            <PlayerBar componentId={componentId} isHome insideContentColumn />
          ) : null}
        </View>
      </View>
    </>
  )
}

const styles = createStyle({
  container: {
    flex: 1,
    flexDirection: 'row',
  },
  content: {
    flex: 1,
    overflow: 'hidden',
  },
  page: {
    flex: 1,
    overflow: 'hidden',
  },
})
