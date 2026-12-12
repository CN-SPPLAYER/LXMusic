import { memo, useCallback, useState } from 'react'
import { View } from 'react-native'

import SubTitle from '@/screens/Home/Views/Setting/components/SubTitle'
import Slider, { type SliderProps } from '@/screens/Home/Views/Setting/components/Slider'
import Text from '@/components/common/Text'
import { createStyle } from '@/utils/tools'
import { useI18n } from '@/lang'
import { updateSetting } from '@/core/common'
import { useSettingValue } from '@/store/setting/hook'
import { useTheme } from '@/store/theme/hook'

type NumberSettingKey = {
  [K in keyof LX.AppSetting]: LX.AppSetting[K] extends number ? K : never
}[keyof LX.AppSetting]

interface Props {
  settingKey: NumberSettingKey
  title: string
  min: number
  max: number
  step?: number
  fallback?: number
  clampToRange?: boolean
  formatValue?: (value: number) => string
  onCommit?: (value: number) => void | Promise<void>
}

export default memo(
  ({
    settingKey,
    title,
    min,
    max,
    step,
    fallback,
    clampToRange = true,
    formatValue,
    onCommit,
  }: Props) => {
    const t = useI18n()
    const theme = useTheme()
    const stored = useSettingValue(settingKey) as number | undefined
    const base = clampToRange
      ? Math.min(max, Math.max(min, stored ?? fallback ?? min))
      : (stored ?? fallback ?? min)

    const [dragValue, setDragValue] = useState(base)
    const [isSliding, setSliding] = useState(false)

    const handleSlidingStart = useCallback<NonNullable<SliderProps['onSlidingStart']>>(() => {
      setSliding(true)
    }, [])

    const handleValueChange = useCallback<NonNullable<SliderProps['onValueChange']>>((value) => {
      setDragValue(value)
    }, [])

    const handleSlidingComplete = useCallback<NonNullable<SliderProps['onSlidingComplete']>>(
      (value) => {
        setSliding(false)
        if (base === value) return
        const write = () => {
          updateSetting({ [settingKey]: value } as Partial<LX.AppSetting>)
        }
        if (!onCommit) {
          write()
          return
        }
        void Promise.resolve(onCommit(value)).then(write)
      },
      [base, onCommit, settingKey]
    )

    const shown = isSliding ? dragValue : base

    return (
      <SubTitle title={t(title as any)}>
        <View style={styles.content}>
          <Text style={[styles.value, { color: theme['c-primary-font'] }]}>
            {formatValue ? formatValue(shown) : shown}
          </Text>
          <Slider
            minimumValue={min}
            maximumValue={max}
            onSlidingComplete={handleSlidingComplete}
            onValueChange={handleValueChange}
            onSlidingStart={handleSlidingStart}
            step={step}
            value={base}
          />
        </View>
      </SubTitle>
    )
  }
)

const styles = createStyle({
  content: {
    flexGrow: 0,
    flexShrink: 1,
    flexDirection: 'row',
    flexWrap: 'nowrap',
    alignItems: 'center',
  },
  value: {
    width: 44,
    textAlign: 'right',
    marginRight: 4,
  },
})
