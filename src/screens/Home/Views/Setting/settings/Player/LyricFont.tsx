import { memo, useCallback, useRef } from 'react'
import { View } from 'react-native'

import Text from '@/components/common/Text'
import FileSelect, { type FileSelectType } from '@/components/common/FileSelect'
import SettingRow from '../../components/SettingRow'
import Button from '../../components/Button'
import { useI18n } from '@/lang'
import { useSettingValue } from '@/store/setting/hook'
import { updateSetting } from '@/core/common'
import { applyLyricFont, copyLyricFont, removeLyricFont, useLyricFontFamily } from '@/core/lyricFont'
import { createStyle, toast } from '@/utils/tools'

export default memo(() => {
  const t = useI18n()
  const fileSelectRef = useRef<FileSelectType>(null)
  const fontName = useSettingValue('player.lyricFontName')
  const fontFamily = useLyricFontFamily()

  const handleSelect = useCallback(() => {
    fileSelectRef.current?.show(
      {
        title: t('lyric_font_select'),
        dirOnly: false,
        filter: ['ttf', 'otf'],
      },
      async (path: string) => {
        if (!path) return
        try {
          const font = await copyLyricFont(path)
          updateSetting({ 'player.lyricFont': font.path, 'player.lyricFontName': font.name })
          await applyLyricFont()
          toast(t('lyric_font_import_success'))
        } catch (error: any) {
          toast(t('lyric_font_import_failed', { msg: error.message }))
        }
      }
    )
  }, [t])

  const handleRemove = useCallback(async () => {
    await removeLyricFont()
    updateSetting({ 'player.lyricFont': '', 'player.lyricFontName': '' })
    await applyLyricFont()
    toast(t('lyric_font_remove'))
  }, [t])

  return (
    <>
      <SettingRow
        label={t('setting_lyric_font')}
        desc={fontName || t('lyric_font_none')}
        right={
          <View style={styles.actions}>
            <Button onPress={handleSelect}>{t('lyric_font_select')}</Button>
            {fontName ? <Button onPress={handleRemove}>{t('lyric_font_remove')}</Button> : null}
          </View>
        }
      />
      <View style={styles.preview}>
        <Text numberOfLines={1} size={18} style={{ fontFamily }}>
          落雪音乐 歌词预览
        </Text>
      </View>
      <FileSelect ref={fileSelectRef} />
    </>
  )
})

const styles = createStyle({
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  preview: {
    paddingLeft: 16,
    paddingRight: 16,
    paddingBottom: 8,
  },
})
