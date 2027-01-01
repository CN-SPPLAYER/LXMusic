import Text from '@/components/common/Text'
import { memo } from 'react'

import Section from '../../components/Section'
import IsShowHotSearch from './IsShowHotSearch'
import IsShowHistorySearch from './IsShowHistorySearch'

import { useI18n } from '@/lang'

export const SearchContent = memo(() => (
  <>
    <IsShowHotSearch />
    <IsShowHistorySearch />
    <Text size={13}>{'歌曲搜索标签：平台、原唱、VIP（始终开启，? 表示平台未提供）'}</Text>
  </>
))

export default memo(() => {
  const t = useI18n()

  return (
    <Section title={t('setting_search')} sectionId="setting_search">
      <SearchContent />
    </Section>
  )
})
