import { memo, useEffect, useRef, useState } from 'react'
import { View } from 'react-native'

import SubTitle from '../../components/SubTitle'
import Button from '../../components/Button'
import Text from '@/components/common/Text'
import CheckBoxItem from '../../components/CheckBoxItem'
import { useI18n } from '@/lang'
import type { Message } from '@/lang'
import { useTheme } from '@/store/theme/hook'
import { createStyle, toast } from '@/utils/tools'
import { getData, saveData } from '@/plugins/storage'
import ListImportExport, { type ListImportExportType } from './ListImportExport'

const SELECTION_STORAGE_KEY = 'backup_part_selection'

const INITIAL_SELECTION: LX.ConfigFile.BackupSelection = {
  lists: true,
  playStats: true,
  downloadTasks: true,
  settings: true,
  userApis: true,
  themes: true,
  images: true,
  cookies: false,
  webAccounts: true,
}

const OPTIONS: Array<{
  key: keyof LX.ConfigFile.BackupSelection
  label: keyof Message
}> = [
  { key: 'lists', label: 'setting_backup_option_lists' },
  { key: 'playStats', label: 'setting_backup_option_play_stats' },
  { key: 'downloadTasks', label: 'setting_backup_option_download_tasks' },
  { key: 'settings', label: 'setting_sync_webdav_system_settings' },
  { key: 'userApis', label: 'setting_sync_webdav_custom_sources' },
  { key: 'themes', label: 'setting_backup_option_themes' },
  { key: 'images', label: 'setting_backup_option_images' },
  { key: 'cookies', label: 'setting_backup_option_cookies' },
  { key: 'webAccounts', label: 'setting_backup_option_web_accounts' },
]

const OPTION_ROWS: Array<typeof OPTIONS> = []
for (let i = 0; i < OPTIONS.length; i += 2) OPTION_ROWS.push(OPTIONS.slice(i, i + 2))

let cachedSelection: LX.ConfigFile.BackupSelection | null = null
const selectionReady = getData<LX.ConfigFile.BackupSelection>(SELECTION_STORAGE_KEY)
  .then((saved) => {
    if (!cachedSelection) {
      cachedSelection = {
        ...INITIAL_SELECTION,
        ...(saved ?? {}),
        userApis: saved?.userApis ?? saved?.settings ?? INITIAL_SELECTION.userApis,
      }
    }
  })
  .catch(() => {
    if (!cachedSelection) cachedSelection = { ...INITIAL_SELECTION }
  })

export default memo(() => {
  const t = useI18n()
  const theme = useTheme()
  const listImportExportRef = useRef<ListImportExportType>(null)
  const changedRef = useRef(false)
  const [selection, setSelection] = useState(cachedSelection ?? INITIAL_SELECTION)

  useEffect(() => {
    if (cachedSelection) return
    let canceled = false
    void selectionReady.then(() => {
      if (!canceled && !changedRef.current && cachedSelection) setSelection(cachedSelection)
    })
    return () => {
      canceled = true
    }
  }, [])

  const toggle = (key: keyof LX.ConfigFile.BackupSelection, check: boolean) => {
    changedRef.current = true
    const next = { ...selection, [key]: check }
    cachedSelection = next
    setSelection(next)
    void saveData(SELECTION_STORAGE_KEY, next)
  }
  const run = (action: 'import' | 'export') => {
    if (!Object.values(selection).some(Boolean)) {
      toast(t('setting_backup_select_required'))
      return
    }
    listImportExportRef.current?.[action](selection)
  }

  return (
    <>
      <SubTitle title={t('setting_backup_part')}>
        <View style={styles.options}>
          {OPTION_ROWS.map((row, rowIndex) => (
            <View key={rowIndex} style={styles.optionRow}>
              {row.map((option) => (
                <View key={option.key} style={styles.option}>
                  <CheckBoxItem
                    check={selection[option.key]}
                    onChange={(check) => toggle(option.key, check)}
                  >
                    <Text numberOfLines={1} ellipsizeMode="tail" style={styles.optionLabel}>
                      {t(option.label)}
                    </Text>
                  </CheckBoxItem>
                </View>
              ))}
            </View>
          ))}
        </View>
        <Text style={styles.tip} size={12} color={theme['c-font-label']}>
          {t('setting_backup_all_tip')}
        </Text>
        <View style={styles.actions}>
          <Button onPress={() => run('import')}>{t('setting_backup_part_import_list')}</Button>
          <Button onPress={() => run('export')}>{t('setting_backup_part_export_list')}</Button>
        </View>
      </SubTitle>
      <ListImportExport ref={listImportExportRef} />
    </>
  )
})

const styles = createStyle({
  options: {
    marginBottom: 2,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  option: {
    flex: 1,
    minWidth: 0,
    minHeight: 30,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  optionLabel: {
    flexShrink: 1,
  },
  tip: {
    marginTop: 4,
    marginBottom: 12,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
})
