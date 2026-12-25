import React, { useEffect } from 'react'
import type {
  NotionDatabaseSchema,
  NotionFilterOperator,
  NotionPropertyFilter,
} from '../../../../shared/types'
import { cn } from '../../../lib/cn'
import { Button, IconButton, SectionLabel, Select, Spinner, ToggleGroup } from '../../ui'
import { CloseIcon, PlusIcon } from '../../ui/icons'
import { FilterValue, PropertyFields } from './fields'
import { needsValue, newFilter, operatorsFor, withProperty, withType } from './filters'
import { useRelatedSchema } from './useNotionLookup'

interface EditorProps {
  schema?: NotionDatabaseSchema
  token: string
}

/** Groups are ORed; the conditions in one are ANDed. */
export function FilterGroupsEditor({
  schema,
  token,
  groups,
  onChange,
}: EditorProps & {
  groups: NotionPropertyFilter[][]
  onChange: (groups: NotionPropertyFilter[][]) => void
}) {
  const several = groups.length > 1
  const replace = (i: number, group: NotionPropertyFilter[]) =>
    onChange(groups.map((g, at) => (at === i ? group : g)))
  // Seeded with a condition: an empty group is ignored, and looks broken.
  const addGroup = () => onChange([...groups, [newFilter(schema?.properties[0])]])

  return (
    <div className="flex flex-col gap-2">
      {groups.map((group, i) => (
        <React.Fragment key={i}>
          {i > 0 ? (
            <div className="flex items-center gap-2 text-xs text-text-muted">
              <span className="flex-1 border-t border-border" />
              or
              <span className="flex-1 border-t border-border" />
            </div>
          ) : null}
          <div
            role="group"
            aria-label={several ? `Group ${i + 1}` : 'Conditions'}
            className={cn('flex flex-col gap-2', several && 'rounded-md border border-border p-3')}
          >
            {several ? (
              <div className="flex h-6 items-center justify-between">
                <SectionLabel>Group {i + 1}</SectionLabel>
                <IconButton
                  label={`Remove group ${i + 1}`}
                  onClick={() => onChange(groups.filter((_, at) => at !== i))}
                >
                  <CloseIcon />
                </IconButton>
              </div>
            ) : null}
            {group.map((filter, at) => (
              <Condition
                key={at}
                schema={schema}
                token={token}
                filter={filter}
                onChange={(next) => replace(i, group.map((f, n) => (n === at ? next : f)))}
                onRemove={() => replace(i, group.filter((_, n) => n !== at))}
              />
            ))}
            {group.length === 0 ? (
              <p className="text-xs text-text-muted">No conditions, so this group is ignored.</p>
            ) : null}
            <div>
              <Button
                variant="ghost"
                size="sm"
                icon={PlusIcon}
                onClick={() => replace(i, [...group, newFilter(schema?.properties[0])])}
              >
                Add condition
              </Button>
            </div>
          </div>
        </React.Fragment>
      ))}
      <div className="flex items-center gap-3">
        <Button variant="secondary" size="sm" icon={PlusIcon} onClick={addGroup}>
          {groups.length === 0 ? 'Add filter' : 'Add group'}
        </Button>
        <span className="text-xs text-text-muted">
          {groups.length === 0
            ? 'Without a filter, every new row in the database is picked up.'
            : several
              ? 'A task is picked up when it matches every condition of any one group.'
              : 'A task is picked up when it matches every condition.'}
        </span>
      </div>
    </div>
  )
}

function Condition({
  schema,
  token,
  filter,
  onChange,
  onRemove,
}: EditorProps & {
  filter: NotionPropertyFilter
  onChange: (filter: NotionPropertyFilter) => void
  onRemove: () => void
}) {
  const property = schema?.properties.find((p) => p.name === filter.property)
  const relatedId = property?.type === 'relation' ? property.relationDatabaseId : undefined

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <PropertyFields
          properties={schema?.properties ?? []}
          property={filter.property}
          type={filter.type}
          onPick={(p) => onChange(withProperty(filter, p))}
          onName={(name) => onChange({ ...filter, property: name })}
          onType={(type) => onChange(withType(filter, type))}
        />
        {filter.subFilter ? null : <OperatorSelect filter={filter} onChange={onChange} />}
        {relatedId && (filter.subFilter || needsValue(filter.operator)) ? (
          <RelationMode token={token} databaseId={relatedId} filter={filter} onChange={onChange} />
        ) : null}
        {!filter.subFilter && needsValue(filter.operator) ? (
          <FilterValue
            token={token}
            property={property}
            filter={filter}
            onChange={(value) => onChange({ ...filter, value })}
          />
        ) : null}
        <IconButton label="Remove condition" onClick={onRemove}>
          <CloseIcon />
        </IconButton>
      </div>
      {filter.type === 'relation' && filter.subFilter && filter.relationDatabaseId ? (
        <RelatedCondition
          token={token}
          databaseId={filter.relationDatabaseId}
          filter={filter.subFilter}
          onChange={(subFilter) => onChange({ ...filter, subFilter })}
        />
      ) : null}
    </div>
  )
}

function OperatorSelect({
  filter,
  onChange,
}: {
  filter: NotionPropertyFilter
  onChange: (filter: NotionPropertyFilter) => void
}) {
  return (
    <Select
      aria-label="Operator"
      className="w-32"
      value={filter.operator}
      onChange={(e) => onChange({ ...filter, operator: e.target.value as NotionFilterOperator })}
    >
      {operatorsFor(filter.type, filter.operator).map((op) => (
        <option key={op.value} value={op.value}>
          {op.label}
        </option>
      ))}
    </Select>
  )
}

/** A relation matches one page, or every page that meets a condition of its own. */
function RelationMode({
  token,
  databaseId,
  filter,
  onChange,
}: {
  token: string
  databaseId: string
  filter: NotionPropertyFilter
  onChange: (filter: NotionPropertyFilter) => void
}) {
  const { data: related } = useRelatedSchema(token, databaseId)
  return (
    <ToggleGroup
      label="Match by"
      options={[
        { value: 'page', label: 'Page' },
        { value: 'where', label: 'Where' },
      ]}
      value={filter.subFilter ? 'where' : 'page'}
      onChange={(mode) => {
        if (mode === 'page') onChange({ ...filter, subFilter: undefined })
        else if (!filter.subFilter) {
          onChange({
            ...filter,
            value: '',
            relationDatabaseId: databaseId,
            subFilter: newFilter(related?.properties[0]),
          })
        }
      }}
    />
  )
}

function RelatedCondition({
  token,
  databaseId,
  filter,
  onChange,
}: {
  token: string
  databaseId: string
  filter: NotionPropertyFilter
  onChange: (filter: NotionPropertyFilter) => void
}) {
  const { data: schema, error } = useRelatedSchema(token, databaseId)
  const property = schema?.properties.find((p) => p.name === filter.property)

  // "Where" can be chosen before the related schema has loaded, which leaves a
  // condition on no property.
  useEffect(() => {
    const first = schema?.properties[0]
    if (first && !property) onChange(withProperty(filter, first))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schema, property?.name])

  return (
    <div className="flex items-center gap-2 pl-6 pr-8">
      <span className="text-xs text-text-muted">where its</span>
      {schema ? (
        <PropertyFields
          properties={schema.properties}
          property={filter.property}
          type={filter.type}
          onPick={(p) => onChange(withProperty(filter, p))}
          onName={(name) => onChange({ ...filter, property: name })}
          onType={(type) => onChange(withType(filter, type))}
        />
      ) : error ? (
        <span className="flex-1 text-xs text-danger">Couldn&apos;t read the related database: {error}</span>
      ) : (
        <span className="flex-1">
          <Spinner />
        </span>
      )}
      <OperatorSelect filter={filter} onChange={onChange} />
      {needsValue(filter.operator) ? (
        <FilterValue
          token={token}
          property={property}
          filter={filter}
          onChange={(value) => onChange({ ...filter, value })}
        />
      ) : null}
    </div>
  )
}
