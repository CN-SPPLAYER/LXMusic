import { useCallback } from 'react'
import { StyleSheet, TouchableOpacity, View } from 'react-native'
import Svg, { Rect } from 'react-native-svg'
import { Skia, ImageFormat } from '@shopify/react-native-skia'
import RNFS from 'react-native-fs'
import Text from '@/components/common/Text'
import { LoginButton, LoginPage, LoginScroll, LoginTip } from '@/components/login/PhoneLoginUI'
import { useTheme } from '@/store/theme/hook'
import { useWindowSize } from '@/utils/hooks'
import { getPageScaleSoft } from '@/utils/pixelRatio'
import { requestStoragePermission, toast } from '@/utils/tools'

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
  altActionLabel?: string
  onAltAction?: () => void
}

export default ({
  title,
  matrix,
  status,
  message,
  onRefresh,
  onClose,
  altActionLabel,
  onAltAction,
}: QrLoginUIProps) => {
  const theme = useTheme()
  const { width } = useWindowSize()
  const size = Math.round(220 * getPageScaleSoft(width))
  const count = matrix?.length ?? 0
  const cell = count ? size / (count + QUIET_ZONE * 2) : 0
  const canRefresh = status === 'expired' || status === 'error'

  const handleSave = useCallback(async () => {
    if (!matrix || !count) return
    const granted = await requestStoragePermission()
    if (granted !== true) {
      toast(
        granted === null
          ? '存储权限已被禁止，请前往系统设置开启存储权限后重试'
          : '没有存储权限，无法保存二维码',
        'long'
      )
      return
    }
    try {
      const imgSize = 512
      const imgCell = imgSize / (count + QUIET_ZONE * 2)
      const surface = Skia.Surface.MakeOffscreen(imgSize, imgSize)
      if (!surface) throw new Error('surface failed')
      const canvas = surface.getCanvas()
      const paint = Skia.Paint()
      paint.setColor(Skia.Color('#ffffff'))
      canvas.drawRect(Skia.XYWHRect(0, 0, imgSize, imgSize), paint)
      paint.setColor(Skia.Color('#000000'))
      for (let r = 0; r < count; r++) {
        for (let c = 0; c < count; c++) {
          if (matrix[r][c]) {
            canvas.drawRect(
              Skia.XYWHRect((c + QUIET_ZONE) * imgCell, (r + QUIET_ZONE) * imgCell, imgCell, imgCell),
              paint
            )
          }
        }
      }
      surface.flush()
      const image = surface.makeImageSnapshot()
      const b64 = image.encodeToBase64(ImageFormat.PNG, 100)
      surface.dispose()
      const picBaseDir = RNFS.PicturesDirectoryPath || RNFS.DownloadDirectoryPath
      const saveDir = `${picBaseDir}/LXMusic`
      const exists = await RNFS.exists(saveDir).catch(() => false)
      if (!exists) await RNFS.mkdir(saveDir).catch(() => {})
      const inDir = await RNFS.exists(saveDir).catch(() => false)
      const filePath = `${inDir ? saveDir : picBaseDir}/qr_${Date.now()}.png`
      await RNFS.writeFile(filePath, b64, 'base64')
      await RNFS.scanFile(filePath).catch(() => {})
      toast(inDir ? '二维码已保存到相册' : `二维码已保存到 ${picBaseDir}`)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      toast(`保存二维码失败：${message.slice(0, 60)}`)
    }
  }, [matrix, count])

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
          {matrix && !canRefresh ? (
            <View style={styles.action}>
              <LoginButton label="保存二维码到相册" onPress={handleSave} />
            </View>
          ) : null}
          {canRefresh ? (
            <View style={styles.action}>
              <LoginButton label="刷新二维码" onPress={onRefresh} />
            </View>
          ) : null}
          {altActionLabel && onAltAction ? (
            <TouchableOpacity style={styles.altAction} activeOpacity={0.7} onPress={onAltAction}>
              <Text size={13} color={theme['c-primary']}>
                {altActionLabel}
              </Text>
            </TouchableOpacity>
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
  altAction: { marginTop: 12, paddingVertical: 8, paddingHorizontal: 20 },
  close: { marginTop: 12, paddingVertical: 8, paddingHorizontal: 20 },
})
