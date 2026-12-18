import { View } from 'react-native'
import Text from '@/components/common/Text'
import { createStyle } from '@/utils/tools'

export default ({ color }: { color: string }) => (
  <View style={[styles.badge, { borderColor: color }]}>
    <Text size={11} color={color} style={styles.text}>
      MV
    </Text>
  </View>
)

const styles = createStyle({
  badge: {
    borderWidth: 1.5,
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontWeight: '700',
    letterSpacing: 0.3,
  },
})
