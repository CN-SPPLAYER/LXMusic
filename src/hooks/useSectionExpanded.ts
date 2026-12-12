import { useCallback, useEffect, useRef, useState } from 'react'

import settingAction from '@/store/setting/action'
import { useSettingValue } from '@/store/setting/hook'

type SectionId = keyof LX.AppSetting['common.sectionExpandedStatus']

export default function useSectionExpanded(sectionId?: SectionId) {
  const status = useSettingValue('common.sectionExpandedStatus')
  const [expanded, setExpanded] = useState(() => (sectionId ? (status[sectionId] ?? true) : true))
  const initializedRef = useRef(false)

  useEffect(() => {
    if (!sectionId || initializedRef.current) return
    initializedRef.current = true
    const stored = status[sectionId] ?? true
    if (stored !== expanded) setExpanded(stored)
  }, [sectionId])

  const toggle = useCallback(() => {
    if (!sectionId) return
    const next = !expanded
    setExpanded(next)
    settingAction.updateSetting({
      'common.sectionExpandedStatus': { ...status, [sectionId]: next },
    })
  }, [expanded, sectionId, status])

  return [expanded, toggle] as const
}
