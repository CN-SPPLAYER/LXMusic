import { StyleSheet, TouchableOpacity, View } from 'react-native'
import Svg, { Rect } from 'react-native-svg'
import Text from '@/components/common/Text'
import { LoginButton, LoginPage, LoginScroll, LoginTip } from '@/components/login/PhoneLoginUI'
import { useTheme } from '@/store/theme/hook'
import { useWindowSize } from '@/utils/hooks'
import { getPageScaleSoft } from '@/utils/pixelRatio'

export type QrLoginStatus = 'loading' | 'waiting' | 'scanned' | 'expired' | 'error'

const STATUS_TEXT: Record<QrLoginStatus, string> = {
  loading: '正在获取二维码...',
  waiting: '请使用手机 APP 扫描二维码',
  scanned: '扫描成功，请在手机上确认登录',
  expired: '二维码已失效，请刷新',
  error: '二维码加载失败',
}

const QUIET_ZONE = 4

interface QrLoginUIProps {
  title: string
  matrix: boolean[][] | null
  status: QrLoginStatus
  message?: string
  onRefresh: () => void
  onClose: () => void
}

export default ({ title, matrix, status, message, onRefresh, onClose }: QrLoginUIProps) => {
  const theme = useTheme()
  const { width } = useWindowSize()
  const size = Math.round(220 * getPageScaleSoft(width))
  const count = matrix?.length ?? 0
  const cell = count ? size / (count + QUIET_ZONE * 2) : 0
  const canRefresh = status === 'expired' || status === 'error'

  return (
    <LoginPage title={title} onClose={onClose}>
      <LoginScroll>
        <View style={styles.center}>
          <View style={[styles.qrBox, { width: size, height: size }]}>
            {matrix ? (
              <Svg width={size} height={size}>
                <Rect x={0} y={0} width={size} height={size} fill="#fff" />
                {matrix.map((row, rowIndex) =>
                  row.map((dark, colIndex) =>
                    dark ? (
                      <Rect
                        key={`${rowIndex}-${colIndex}`}
                        x={(colIndex + QUIET_ZONE) * cell}
                        y={(rowIndex + QUIET_ZONE) * cell}
                        width={cell}
                        height={cell}
                        fill="#000"
                      />
                    ) : null
                  )
                )}
              </Svg>
            ) : null}
          </View>
          <Text size={13} color={theme['c-font-label']} style={styles.status}>
            {message || STATUS_TEXT[status]}
          </Text>
          {canRefresh ? (
            <View style={styles.action}>
              <LoginButton label="刷新二维码" onPress={onRefresh} />
            </View>
          ) : null}
          <TouchableOpacity style={styles.close} activeOpacity={0.7} onPress={onClose}>
            <Text size={13} color={theme['c-font-label']}>
              关闭
            </Text>
          </TouchableOpacity>
        </View>
        <LoginTip>打开手机 APP 扫一扫，并在手机上确认登录</LoginTip>
      </LoginScroll>
    </LoginPage>
  )
}

const styles = StyleSheet.create({
  center: { alignItems: 'center' },
  qrBox: { backgroundColor: '#fff', overflow: 'hidden', borderRadius: 8 },
  status: { marginTop: 14, textAlign: 'center' },
  action: { width: '100%' },
  close: { marginTop: 12, paddingVertical: 8, paddingHorizontal: 20 },
})
