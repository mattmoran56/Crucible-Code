import React from 'react'
import { useDictationStore } from '../../stores/dictationStore'
import { Card, PageHeader, SettingRow, Switch } from '../ui'

export function DictationSettings() {
  const smart = useDictationStore((s) => s.smart)
  const setSmart = useDictationStore((s) => s.setSmart)
  return (
    <>
      <PageHeader
        title="Dictation"
        description="With dictation on in a composer, pasted text sends as if you had pressed Enter."
      />
      <Card>
        <SettingRow
          label="Smart dictation"
          description={
            smart
              ? 'Only text your dictation app pastes sends. Your own pastes wait for Enter.'
              : 'Every text paste sends, including your own.'
          }
        >
          <Switch label="Smart dictation" checked={smart} onChange={setSmart} />
        </SettingRow>
      </Card>
    </>
  )
}
