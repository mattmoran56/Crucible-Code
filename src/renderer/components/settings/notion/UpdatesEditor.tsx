import React from 'react'
import type { NotionDatabaseSchema, NotionPropertyType, NotionPropertyUpdate } from '../../../../shared/types'
import { Button, IconButton } from '../../ui'
import { CloseIcon, PlusIcon } from '../../ui/icons'
import { Choices, PropertyFields, TextValue } from './fields'

/** Properties set on the Notion page when its task is picked up. */
export function UpdatesEditor({
  schema,
  updates,
  onChange,
}: {
  schema?: NotionDatabaseSchema
  updates: NotionPropertyUpdate[]
  onChange: (updates: NotionPropertyUpdate[]) => void
}) {
  const properties = schema?.properties ?? []
  const patch = (i: number, change: Partial<NotionPropertyUpdate>) =>
    onChange(updates.map((u, at) => (at === i ? { ...u, ...change } : u)))
  const add = () =>
    onChange([
      ...updates,
      {
        property: properties[0]?.name ?? '',
        type: (properties[0]?.type as NotionPropertyType) ?? 'rich_text',
        value: '',
      },
    ])

  return (
    <div className="flex flex-col gap-2">
      {updates.map((update, i) => {
        const property = properties.find((p) => p.name === update.property)
        const options = property?.type === 'select' || property?.type === 'status' ? property.options : undefined
        return (
          <div key={i} className="flex items-center gap-2">
            <PropertyFields
              properties={properties}
              property={update.property}
              type={update.type}
              onPick={(p) => patch(i, { property: p.name, type: p.type as NotionPropertyType })}
              onName={(name) => patch(i, { property: name })}
              onType={(type) => patch(i, { type })}
            />
            {options ? (
              <Choices
                value={update.value}
                choices={options.map((o) => ({ id: o.name, name: o.name }))}
                onChange={(value) => patch(i, { value })}
              />
            ) : (
              <TextValue value={update.value} placeholder="Value" onChange={(value) => patch(i, { value })} />
            )}
            <IconButton label="Remove update" onClick={() => onChange(updates.filter((_, at) => at !== i))}>
              <CloseIcon />
            </IconButton>
          </div>
        )
      })}
      <div>
        <Button variant="secondary" size="sm" icon={PlusIcon} onClick={add}>
          Add update
        </Button>
      </div>
    </div>
  )
}
