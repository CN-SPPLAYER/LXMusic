import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import Modal, { type ModalType } from '@/components/common/Modal'
import QrLoginUI, { type QrLoginStatus } from '@/components/login/QrLoginUI'
import { toast } from '@/utils/tools'
import { createQRCodeMatrix } from '@/utils/qrcode'
import { checkKgQrStatus, getKgQrKey } from '@/utils/musicSdk/kg/qrLogin'

export interface KgQrLoginModalType {
  show: () => void
}

const POLL_INTERVAL = 3000
const WAITING_MESSAGE = '请使用酷狗音乐App扫码登录'

export default forwardRef<KgQrLoginModalType, object>((_, ref) => {
  const modalRef = useRef<ModalType>(null)
  const [matrix, setMatrix] = useState<boolean[][] | null>(null)
  const [status, setStatus] = useState<QrLoginStatus>('loading')
  const [message, setMessage] = useState('')
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const keyRef = useRef('')
  const activeRef = useRef(false)
  const pollingRef = useRef(false)
  const requestRef = useRef(0)

  const stopPoll = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const handleClose = useCallback(() => {
    activeRef.current = false
    requestRef.current++
    stopPoll()
    keyRef.current = ''
    modalRef.current?.setVisible(false)
  }, [stopPoll])

  const check = useCallback(async () => {
    const key = keyRef.current
    if (!key || pollingRef.current) return
    pollingRef.current = true
    try {
      const { status: qrStatus, cookie, ignored } = await checkKgQrStatus(key)
      if (!activeRef.current || keyRef.current !== key) return
      if (ignored) return
      if (qrStatus === 0) {
        stopPoll()
        setStatus('expired')
        setMessage('二维码已过期，请点击重新获取')
      } else if (qrStatus === 1) {
        setStatus('waiting')
        setMessage(WAITING_MESSAGE)
      } else if (qrStatus === 2) {
        setStatus('scanned')
        setMessage('已扫码，请在手机上确认登录')
      } else if (qrStatus === 4) {
        stopPoll()
        if (!cookie) {
          setStatus('error')
          setMessage('登录失败：未获取到凭证')
          return
        }
        global.app_event.emit('kg-cookie-set', cookie)
        toast('酷狗账号登录成功')
        handleClose()
      } else {
        setStatus('error')
        setMessage('未知扫码状态')
      }
    } catch {
      if (!activeRef.current || keyRef.current !== key) return
    } finally {
      pollingRef.current = false
    }
  }, [handleClose, stopPoll])

  const loadQr = useCallback(async () => {
    stopPoll()
    const requestId = ++requestRef.current
    keyRef.current = ''
    setMatrix(null)
    setMessage('')
    setStatus('loading')
    try {
      const { qrcode, qrurl } = await getKgQrKey()
      if (!activeRef.current || requestRef.current !== requestId) return
      keyRef.current = qrcode
      setMatrix(createQRCodeMatrix(qrurl) as boolean[][])
      setStatus('waiting')
      setMessage(WAITING_MESSAGE)
      timerRef.current = setInterval(check, POLL_INTERVAL)
    } catch (error) {
      if (!activeRef.current || requestRef.current !== requestId) return
      setStatus('error')
      setMessage(error instanceof Error ? error.message : '二维码加载失败')
    }
  }, [check, stopPoll])

  const handlePhoneLogin = useCallback(() => {
    handleClose()
    global.app_event.emit('showKgWebLogin')
  }, [handleClose])

  useImperativeHandle(
    ref,
    () => ({
      show: () => {
        activeRef.current = true
        modalRef.current?.setVisible(true)
        void loadQr()
      },
    }),
    [loadQr]
  )

  useEffect(
    () => () => {
      activeRef.current = false
      requestRef.current++
      stopPoll()
    },
    [stopPoll]
  )

  return (
    <Modal ref={modalRef} statusBarPadding={false} bgHide={false} bgColor="rgba(0,0,0,0.5)">
      <QrLoginUI
        title="酷狗扫码登录"
        matrix={matrix}
        status={status}
        message={message}
        onRefresh={() => void loadQr()}
        onClose={handleClose}
        altActionLabel="使用手机号登录"
        onAltAction={handlePhoneLogin}
      />
    </Modal>
  )
})
