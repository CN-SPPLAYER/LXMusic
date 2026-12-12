import { memo, useMemo } from 'react'
import { createStyle } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'
import Text from './Text'

const styles = createStyle({
  text: {
    marginRight: 5,
    fontWeight: '400',
    alignSelf: 'center',
  },
})

export type BadgeType =
  | 'normal'
  | 'secondary'
  | 'tertiary'
  | 'sq'
  | 'hq'
  | 'vip'
  | 'master'
  | 'atmos_plus'
  | 'atmos'
  | 'hires'
  | 'grey'

export default memo(
  ({
    type = 'normal',
    children,
    size = 9,
    bold = false,
  }: {
    type?: BadgeType
    children: string
    size?: number
    bold?: boolean
  }) => {
    const theme = useTheme()
    const colors = useMemo(() => {
      const colors = { textColor: '' }
      switch (type) {
        case 'normal':
          colors.textColor = theme['c-badge-primary']
          break
        case 'vip':
          colors.textColor = 'rgb(214, 69, 65)'
          break
        case 'sq':
          colors.textColor = '#ffc107'
          break
        case 'hq':
          colors.textColor = '#007aff'
          break
        case 'secondary':
          colors.textColor = '#b22222'
          break
        case 'tertiary':
          colors.textColor = theme['c-badge-secondary']
          break
        case 'master':
          colors.textColor = '#d32f2f'
          break
        case 'atmos_plus':
          colors.textColor = '#9c27b0'
          break
        case 'atmos':
          colors.textColor = '#ff9800'
          break
        case 'hires':
          colors.textColor = '#e91e63'
          break
        case 'grey':
          colors.textColor = '#888888'
          break
      }
      return colors
    }, [type, theme])

    return (
      <Text
        style={[styles.text, bold && { fontWeight: 'bold' }]}
        size={size}
        color={colors.textColor}
      >
        {children}
      </Text>
    )
  }
)
