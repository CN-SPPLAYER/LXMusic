import { NativeModules, NativeEventEmitter } from 'react-native'

const { MusicWidgetModule } = NativeModules

const widgetEmitter = new NativeEventEmitter(MusicWidgetModule)

export const updateWidget = async (
  title: string,
  artist: string,
  album: string,
  isPlaying: boolean,
  artworkUrl?: string,
  position?: number,
  duration?: number
): Promise<void> => {
  return MusicWidgetModule.updateWidget(
    title,
    artist,
    album,
    isPlaying,
    artworkUrl ?? '',
    position ?? 0,
    duration ?? 0
  )
}

export const onWidgetPlayPause = (callback: () => void) => {
  return widgetEmitter.addListener('widget-play-pause', callback)
}

export const onWidgetPrev = (callback: () => void) => {
  return widgetEmitter.addListener('widget-prev', callback)
}

export const onWidgetNext = (callback: () => void) => {
  return widgetEmitter.addListener('widget-next', callback)
}
