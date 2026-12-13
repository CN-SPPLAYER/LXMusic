import { useEffect, useRef, useState } from 'react'
import KgQrLoginModal, { type KgQrLoginModalType } from './KgQrLoginModal'

export default () => {
  const modalRef = useRef<KgQrLoginModalType>(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const handleShow = () => {
      if (!visible) {
        setVisible(true)
        requestAnimationFrame(() => modalRef.current?.show())
      } else modalRef.current?.show()
    }
    global.app_event.on('showKgQrLogin', handleShow)
    return () => global.app_event.off('showKgQrLogin', handleShow)
  }, [visible])
  return visible ? <KgQrLoginModal ref={modalRef} /> : null
}
