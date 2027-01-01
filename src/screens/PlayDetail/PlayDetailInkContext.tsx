import { createContext, useContext, useMemo } from 'react'
import type { ReactNode } from 'react'

export interface PlayDetailInkState {
  darkInkAvailable: boolean
}

const DEFAULT_STATE: PlayDetailInkState = { darkInkAvailable: false }

const PlayDetailInkContext = createContext<PlayDetailInkState>(DEFAULT_STATE)

export const PlayDetailInkProvider = ({
  darkInkAvailable,
  children,
}: {
  darkInkAvailable: boolean
  children: ReactNode
}) => {
  const value = useMemo(() => ({ darkInkAvailable }), [darkInkAvailable])
  return (
    <PlayDetailInkContext.Provider value={value}>{children}</PlayDetailInkContext.Provider>
  )
}

export const usePlayDetailInk = (): PlayDetailInkState => useContext(PlayDetailInkContext)

export default PlayDetailInkContext
