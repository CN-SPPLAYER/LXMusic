import { windowSizeTools } from '@/utils/windowSizeTools'

export const BASELINE_DP = 393
export const SCALE_EXPONENT = 0.45

export type Breakpoint = 'compact' | 'medium' | 'expanded' | 'large'

export const BREAKPOINT_WIDTH: Record<Exclude<Breakpoint, 'compact'>, number> = {
  medium: 600,
  expanded: 840,
  large: 1200,
}

export const getLayoutScale = (): number => {
  const { width, height } = windowSizeTools.getSize()
  const shortestEdge = Math.min(width, height)
  if (!shortestEdge) return 1
  return Math.pow(shortestEdge / BASELINE_DP, SCALE_EXPONENT)
}

export const getBreakpoint = (): Breakpoint => {
  const { width } = windowSizeTools.getSize()
  if (!width || width < BREAKPOINT_WIDTH.medium) return 'compact'
  if (width < BREAKPOINT_WIDTH.expanded) return 'medium'
  if (width < BREAKPOINT_WIDTH.large) return 'expanded'
  return 'large'
}

export const getColumnCount = (
  availableWidth: number,
  itemWidth: number,
  gap = 0,
  maxColumns = 6
): number => {
  if (!availableWidth || !itemWidth) return 1
  const columns = Math.floor((availableWidth + gap) / (itemWidth + gap))
  return Math.min(Math.max(columns, 1), maxColumns)
}
