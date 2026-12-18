import { memo, useCallback, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'

import Menu, { type MenuType } from '@/components/common/Menu'
import Button, { type BtnType } from '@/components/common/Button'
import { Icon } from '@/components/common/Icon'
import { useSurface, useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import { syncCloudUserApi } from '@/core/cloudUserApi'
import { toast } from '@/utils/tools'
import PluginSort, {
  type PluginSortType,
} from '@/screens/Home/Views/Setting/settings/Basic/PluginSort'
import SourceTestPage, { type SourceTestPageType } from '@/screens/Home/Views/SourceTest'

const MENU_ITEM_WIDTH = 156
const MENU_ITEM_HEIGHT = 46

export default memo(() => {
  const theme = useTheme()
  const surface = useSurface()
  const t = useI18n()
  const [syncing, setSyncing] = useState(false)

  const menuBtnRef = useRef<BtnType>(null)
  const menuRef = useRef<MenuType>(null)
  const sortRef = useRef<PluginSortType>(null)
  const sourceTestRef = useRef<SourceTestPageType>(null)

  const menus = [
    { action: 'sourceTest', label: t('setting_basic_source_test_title') },
    { action: 'sort', label: t('plugin_manage_sort') },
    {
      action: 'syncCloud',
      label: t('plugin_manage_update_cloud_source'),
      disabled: syncing,
    },
  ] as const

  const showMenu = useCallback(() => {
    menuBtnRef.current?.measure((x, y, width, height, pageX, pageY) => {
      menuRef.current?.show(
        { x: Math.ceil(pageX), y: Math.ceil(pageY), w: Math.ceil(width), h: Math.ceil(height) },
        { width: MENU_ITEM_WIDTH, height: MENU_ITEM_HEIGHT }
      )
    })
  }, [])

  const handleMenuPress = useCallback(async (menu: { action: 'sourceTest' | 'sort' | 'syncCloud' }) => {
    switch (menu.action) {
      case 'sourceTest':
        sourceTestRef.current?.show()
        break
      case 'sort':
        sortRef.current?.show()
        break
      case 'syncCloud': {
        if (syncing) return
        setSyncing(true)
        toast(t('plugin_manage_update_cloud_source_running'))
        try {
          const result = await syncCloudUserApi({ force: true, autoSelect: true })
          switch (result.action) {
            case 'installed':
              toast(t('plugin_manage_cloud_source_installed'))
              break
            case 'updated':
              toast(t('plugin_manage_cloud_source_updated'))
              break
            case 'unchanged':
              toast(t('plugin_manage_cloud_source_unchanged'))
              break
            case 'removed':
              toast(t('plugin_manage_cloud_source_removed'))
              break
            case 'failed':
              toast(
                t('plugin_manage_cloud_source_failed', {
                  message: result.error || '未知错误',
                })
              )
              break
          }
        } finally {
          setSyncing(false)
        }
        break
      }
    }
  }, [syncing, t])

  return (
    <View style={styles.row}>
      <Button
        ref={menuBtnRef}
        onPress={showMenu}
        style={[styles.btn, { backgroundColor: surface.surface, borderColor: surface.border }]}
        accessibilityRole="button"
        accessibilityLabel={t('plugin_manage_more')}
      >
        <Icon name="dots-vertical" size={18} color={theme['c-app-bar-font']} />
      </Button>
      <Menu
        ref={menuRef}
        menus={menus}
        width={MENU_ITEM_WIDTH}
        height={MENU_ITEM_HEIGHT}
        fontSize={14}
        onPress={handleMenuPress}
      />
      <PluginSort ref={sortRef} />
      {}
      <SourceTestPage ref={sourceTestRef} />
    </View>
  )
})

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingRight: 5 },
  btn: {
    width: 34,
    height: 34,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 2,
  },
})
