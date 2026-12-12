import { memo, type ReactNode } from 'react'
import { View } from 'react-native'

import CheckBoxItem from '@/screens/Home/Views/Setting/components/CheckBoxItem'
import { createStyle } from '@/utils/tools'
import { useI18n } from '@/lang'
import { updateSetting } from '@/core/common'
import { useSettingValue } from '@/store/setting/hook'

type BooleanSettingKey = {
  [K in keyof LX.AppSetting]: LX.AppSetting[K] extends boolean ? K : never
}[keyof LX.AppSetting]

interface Props {
  settingKey: BooleanSettingKey
  label: string
  helpTitle?: string
  helpDesc?: string
  disabled?: boolean
  invert?: boolean
  right?: ReactNode
  onChange?: (value: boolean) => void
}

export default memo(
  ({
    settingKey,
    label,
    helpTitle,
    helpDesc,
    disabled = false,
    invert = false,
    right,
    onChange,
  }: Props) => {
    const t = useI18n()
    const value = useSettingValue(settingKey)

    const handleChange = (next: boolean) => {
      if (onChange) {
        onChange(next)
        return
      }
      const write = invert ? !next : next
      updateSetting({ [settingKey]: write } as Partial<LX.AppSetting>)
    }

    const item = (
      <CheckBoxItem
        check={invert ? !value : value}
        label={t(label as any)}
        helpTitle={helpDesc ? t((helpTitle ?? label) as any) : undefined}
        helpDesc={helpDesc ? t(helpDesc as any) : undefined}
        disabled={disabled}
        onChange={handleChange}
      />
    )

    if (!right) return item

    return (
      <View style={styles.row}>
        <View style={styles.grow}>{item}</View>
        {right}
      </View>
    )
  }
)

const styles = createStyle({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  grow: {
    flexGrow: 1,
    flexShrink: 1,
  },
})
