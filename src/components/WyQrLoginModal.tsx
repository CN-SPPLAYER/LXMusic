import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import Modal, { type ModalType } from '@/components/common/Modal'
import QrLoginUI, { type QrLoginStatus } from '@/components/login/QrLoginUI'
import { toast } from '@/utils/tools'
import { createQRCodeMatrix } from '@/utils/qrcode'
import { checkWyQrStatus, getWyQrKey } from '@/utils/musicSdk/wy/qrLogin'

export interface WyQrLoginModalType {
  show: () => void
}

const POLL_INTERVAL = 4000
const QR_TTL = 3 * 60 * 1000
const WAITING_MESSAGE = '请使用网易云音乐App扫码登录'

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
  const deadlineRef = useRef(0)
  const failCountRef = useRef(0)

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
    deadlineRef.current = 0
    failCountRef.current = 0
    modalRef.current?.setVisible(false)
  }, [stopPoll])

  const check = useCallback(async () => {
    const key = keyRef.current
    if (!key || pollingRef.current) return
    if (deadlineRef.current && Date.now() > deadlineRef.current) {
      stopPoll()
      setStatus('expired')
      setMessage('二维码已过期，请点击重新获取')
      return
    }
    pollingRef.current = true
    try {
      const { code, cookie, message: serverMessage, nickname } = await checkWyQrStatus(key)
      if (!activeRef.current || keyRef.current !== key) return
      if (code === 800) {
        stopPoll()
        setStatus('expired')
        setMessage('二维码已过期，请点击重新获取')
      } else if (code === 801) {
        failCountRef.current = 0
        setStatus('waiting')
        setMessage(WAITING_MESSAGE)
      } else if (code === 802) {
        failCountRef.current = 0
        setStatus('scanned')
        setMessage(nickname ? `${nickname} 正在确认登录` : '已扫码，请在手机上确认登录')
      } else if (code === 803) {
        stopPoll()
        if (!cookie) {
          setStatus('error')
          setMessage('登录失败，未获取到 Cookie')
          return
        }
        global.app_event.emit('wy-cookie-set', cookie)
        toast('网易云账号登录成功')
        handleClose()
      } else {
        failCountRef.current += 1
        if (failCountRef.current >= 3) {
          stopPoll()
          const errMsg = '网易云拒绝了本次登录（扫码环境被风控拦截），可改用手机号或 Cookie 登录'
          setStatus('error')
          setMessage(errMsg)
          toast(errMsg, 'long')
        } else {
          setStatus('waiting')
          setMessage(serverMessage || '登录状态异常，正在重试')
        }
      }
    } catch (error) {
      if (!activeRef.current || keyRef.current !== key) return
      failCountRef.current += 1
      if (failCountRef.current >= 3) {
        stopPoll()
        const errMsg = error instanceof Error ? error.message : '二维码登录失败'
        setStatus('error')
        setMessage(errMsg)
      } else {
        setStatus('waiting')
        setMessage('登录状态异常，正在重试')
      }
    } finally {
      pollingRef.current = false
    }
  }, [handleClose, stopPoll])

  const loadQr = useCallback(async () => {
    stopPoll()
    const requestId = ++requestRef.current
    keyRef.current = ''
    deadlineRef.current = 0
    failCountRef.current = 0
    setMatrix(null)
    setMessage('')
    setStatus('loading')
    try {
      const { unikey, qrurl } = await getWyQrKey()
      if (!activeRef.current || requestRef.current !== requestId) return
      keyRef.current = unikey
      deadlineRef.current = Date.now() + QR_TTL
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
    global.app_event.emit('showWyPhoneLogin')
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
        title="网易云扫码登录"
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
