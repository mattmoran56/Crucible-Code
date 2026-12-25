import React from 'react'
import type {
  NotionDatabaseProperty,
  NotionPropertyFilter,
  NotionPropertyType,
} from '../../../../shared/types'
import { Select, TextInput } from '../../ui'
import { PROPERTY_TYPES } from './filters'
import { useNotionUsers, useRelatedPages } from './useNotionLookup'

/**
 * The property a filter or update is about. With the database's schema it is
 * picked from a list and its type is known; without, both are typed in.
 */
export function PropertyFields({
  properties,
  property,
  type,
  onPick,
  onName,
  onType,
}: {
  properties: NotionDatabaseProperty[]
  property: string
  type: NotionPropertyType
  onPick: (property: NotionDatabaseProperty) => void
  onName: (name: string) => void
  onType: (type: NotionPropertyType) => void
}) {
  if (properties.length > 0) {
    const known = properties.some((p) => p.name === property)
    return (
      <Select
        aria-label="Property"
        className="min-w-0 flex-1"
        value={property}
        onChange={(e) => {
          const picked = properties.find((p) => p.name === e.target.value)
          if (picked) onPick(picked)
        }}
      >
        {known ? null : <option value={property}>{property || 'Choose a property'}</option>}
        {properties.map((p) => (
          <option key={p.name} value={p.name}>
            {p.name}
          </option>
        ))}
      </Select>
    )
  }
  return (
    <>
      <span className="min-w-0 flex-1">
        <TextInput
          aria-label="Property"
          placeholder="Property name"
          value={property}
          onChange={(e) => onName(e.target.value)}
        />
      </span>
      <Select
        aria-label="Property type"
        className="w-28"
        value={type}
        onChange={(e) => onType(e.target.value as NotionPropertyType)}
      >
        {PROPERTY_TYPES.some((t) => t.value === type) ? null : <option value={type}>{type}</option>}
        {PROPERTY_TYPES.map((t) => (
          <option key={t.value} value={t.value}>
            {t.label}
          </option>
        ))}
      </Select>
    </>
  )
}

type Value = string | number | boolean

/** The value side of a filter, in whatever form its property takes. */
export function FilterValue({
  token,
  property,
  filter,
  onChange,
}: {
  token: string
  property?: NotionDatabaseProperty
  filter: NotionPropertyFilter
  onChange: (value: Value) => void
}) {
  const text = String(filter.value ?? '')
  if (property?.type === 'people') return <PersonValue token={token} value={text} onChange={onChange} />
  if (property?.type === 'relation' && property.relationDatabaseId) {
    return (
      <PageValue token={token} databaseId={property.relationDatabaseId} value={text} onChange={onChange} />
    )
  }
  if (property?.options && ['select', 'status', 'multi_select'].includes(property.type)) {
    return <Choices value={text} choices={property.options.map((o) => ({ id: o.name, name: o.name }))} onChange={onChange} />
  }
  if (
    filter.type === 'checkbox' ||
    ((filter.type === 'formula' || filter.type === 'rollup') && filter.formulaResultType === 'boolean')
  ) {
    return (
      <Select
        aria-label="Value"
        className="min-w-0 flex-1"
        value={text}
        onChange={(e) => onChange(e.target.value === 'true')}
      >
        {text ? null : <option value="">Choose</option>}
        <option value="true">checked</option>
        <option value="false">unchecked</option>
      </Select>
    )
  }
  return <TextValue value={text} placeholder="Value" onChange={onChange} />
}

export function TextValue({
  value,
  placeholder,
  error,
  onChange,
}: {
  value: string
  placeholder: string
  error?: string
  onChange: (value: string) => void
}) {
  return (
    <span className="min-w-0 flex-1">
      <TextInput
        aria-label="Value"
        aria-invalid={error ? true : undefined}
        title={error}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </span>
  )
}

export function Choices({
  value,
  choices,
  onChange,
}: {
  value: string
  /** Null while they load. */
  choices: { id: string; name: string }[] | null
  onChange: (value: string) => void
}) {
  const known = !value || choices?.some((c) => c.id === value)
  return (
    <Select
      aria-label="Value"
      className="min-w-0 flex-1"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">{choices ? 'Choose' : 'Loading…'}</option>
      {known ? null : <option value={value}>{value}</option>}
      {choices?.map((c) => (
        <option key={c.id} value={c.id}>
          {c.name}
        </option>
      ))}
    </Select>
  )
}

function PersonValue(props: { token: string; value: string; onChange: (value: string) => void }) {
  const { data, error } = useNotionUsers(props.token)
  if (error) {
    return (
      <TextValue {...props} placeholder="User id" error={`Couldn't fetch the workspace's people: ${error}`} />
    )
  }
  return <Choices value={props.value} choices={data} onChange={props.onChange} />
}

function PageValue(props: {
  token: string
  databaseId: string
  value: string
  onChange: (value: string) => void
}) {
  const { data, error } = useRelatedPages(props.token, props.databaseId)
  if (error) {
    return <TextValue {...props} placeholder="Page id" error={`Couldn't fetch the related pages: ${error}`} />
  }
  const pages = data?.map((page) => ({ id: page.id, name: page.title || page.id })) ?? null
  return <Choices value={props.value} choices={pages} onChange={props.onChange} />
}
