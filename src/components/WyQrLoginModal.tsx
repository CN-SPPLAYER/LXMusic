import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import Modal, { type ModalType } from '@/components/common/Modal'
import QrLoginUI, { type QrLoginStatus } from '@/components/login/QrLoginUI'
import { toast } from '@/utils/tools'
import { createQRCodeMatrix } from '@/utils/qrcode'
import { checkWyQrStatus, getWyQrKey } from '@/utils/musicSdk/wy/qrLogin'

export interface WyQrLoginModalType {
  show: () => void
}

const POLL_INTERVAL = 3000

export default forwardRef<WyQrLoginModalType, object>((_, ref) => {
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
      const { code, cookie, message: serverMessage } = await checkWyQrStatus(key)
      if (!activeRef.current || keyRef.current !== key) return
      if (code === 800) {
        stopPoll()
        setStatus('expired')
      } else if (code === 801) {
        setStatus('waiting')
      } else if (code === 802) {
        setStatus('scanned')
      } else if (code === 803) {
        stopPoll()
        if (!cookie) throw new Error('登录失败，未获取到 Cookie')
        global.app_event.emit('wy-cookie-set', cookie)
        toast('网易云登录成功')
        handleClose()
      } else {
        stopPoll()
        const errMsg = serverMessage || `登录失败(${code})`
        setStatus('error')
        setMessage(errMsg)
        toast(errMsg)
      }
    } catch (error) {
      if (!activeRef.current || keyRef.current !== key) return
      stopPoll()
      setStatus('error')
      setMessage(error instanceof Error ? error.message : '二维码登录失败')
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
      const { unikey, qrurl } = await getWyQrKey()
      if (!activeRef.current || requestRef.current !== requestId) return
      keyRef.current = unikey
      setMatrix(createQRCodeMatrix(qrurl) as boolean[][])
      setStatus('waiting')
      timerRef.current = setInterval(check, POLL_INTERVAL)
    } catch (error) {
      if (!activeRef.current || requestRef.current !== requestId) return
      setStatus('error')
      setMessage(error instanceof Error ? error.message : '二维码加载失败')
    }
  }, [check, stopPoll])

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
        title="网易云扫码登录"
        matrix={matrix}
        status={status}
        message={message}
        onRefresh={() => void loadQr()}
        onClose={handleClose}
      />
    </Modal>
  )
})
