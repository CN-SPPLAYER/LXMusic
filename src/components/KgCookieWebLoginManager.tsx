import { useEffect, useRef, useState } from 'react'
import KgCookieWebLoginModal, { type KgCookieWebLoginModalType } from './KgCookieWebLoginModal'

export default () => {
  const modalRef = useRef<KgCookieWebLoginModalType>(null)
  const [visible, setVisible] = useState(false)
  const visibleRef = useRef(false)

  useEffect(() => {
    const handleShow = () => {
      if (visibleRef.current) {
        modalRef.current?.show()
      } else {
        visibleRef.current = true
        setVisible(true)
        requestAnimationFrame(() => {
          modalRef.current?.show()
        })
      }
    }

    global.app_event.on('showKgCookieLogin', handleShow)
    return () => {
      global.app_event.off('showKgCookieLogin', handleShow)
    }
  }, [])

  return visible ? <KgCookieWebLoginModal ref={modalRef} /> : null
}
