import type {
  NotionDatabaseProperty,
  NotionFilterOperator,
  NotionIntegrationConfig,
  NotionPropertyFilter,
  NotionPropertyType,
} from '../../../../shared/types'

export const PROPERTY_TYPES: { value: NotionPropertyType; label: string }[] = [
  { value: 'status', label: 'Status' },
  { value: 'select', label: 'Select' },
  { value: 'multi_select', label: 'Multi-select' },
  { value: 'relation', label: 'Relation' },
  { value: 'checkbox', label: 'Checkbox' },
  { value: 'rich_text', label: 'Text' },
  { value: 'title', label: 'Title' },
  { value: 'url', label: 'URL' },
  { value: 'number', label: 'Number' },
  { value: 'date', label: 'Date' },
  { value: 'people', label: 'Person' },
]

const OPERATORS: { value: NotionFilterOperator; label: string }[] = [
  { value: 'equals', label: 'is' },
  { value: 'does_not_equal', label: 'is not' },
  { value: 'contains', label: 'contains' },
  { value: 'does_not_contain', label: "doesn't contain" },
  { value: 'is_empty', label: 'is empty' },
  { value: 'is_not_empty', label: 'is not empty' },
]

const TEXT: NotionFilterOperator[] = OPERATORS.map((o) => o.value)

/** Notion rejects a query whose operator doesn't suit the property's type. */
const OPERATORS_BY_TYPE: Partial<Record<NotionPropertyType, NotionFilterOperator[]>> = {
  select: ['equals', 'does_not_equal', 'is_empty', 'is_not_empty'],
  status: ['equals', 'does_not_equal', 'is_empty', 'is_not_empty'],
  multi_select: ['contains', 'does_not_contain', 'is_empty', 'is_not_empty'],
  checkbox: ['equals', 'does_not_equal'],
  rich_text: TEXT,
  title: TEXT,
  url: TEXT,
  number: ['equals', 'does_not_equal', 'is_empty', 'is_not_empty'],
  date: ['equals', 'is_empty', 'is_not_empty'],
}

export const needsValue = (op: NotionFilterOperator) => op !== 'is_empty' && op !== 'is_not_empty'

/** The operators to offer. The current one stays, even when an older config chose badly. */
export function operatorsFor(type: NotionPropertyType, current: NotionFilterOperator) {
  const allowed = OPERATORS_BY_TYPE[type] ?? TEXT
  return OPERATORS.filter((o) => o.value === current || allowed.includes(o.value))
}

/** Checkboxes always have an answer; an empty value would leave the condition out of the query. */
const emptyValue = (type: NotionPropertyType, formulaResult?: string) =>
  type === 'checkbox' || formulaResult === 'boolean' ? false : ''

const defaultOperator = (type: NotionPropertyType) => OPERATORS_BY_TYPE[type]?.[0] ?? 'equals'

/** Keeps the operator where the new type still allows it. */
export function withType(filter: NotionPropertyFilter, type: NotionPropertyType): NotionPropertyFilter {
  const allowed = OPERATORS_BY_TYPE[type]
  return {
    ...filter,
    type,
    value: type === filter.type ? filter.value : emptyValue(type),
    operator: allowed?.includes(filter.operator) ? filter.operator : defaultOperator(type),
  }
}

/** A filter on `property`, carrying what the poller needs to build the query. */
export function withProperty(
  filter: NotionPropertyFilter,
  property: NotionDatabaseProperty
): NotionPropertyFilter {
  const type = property.type as NotionPropertyType
  const formulaResultType = type === 'formula' || type === 'rollup' ? property.formulaResultType : undefined
  return {
    ...withType(filter, type),
    property: property.name,
    value: emptyValue(type, formulaResultType),
    subFilter: undefined,
    relationDatabaseId: type === 'relation' ? property.relationDatabaseId : undefined,
    formulaResultType,
  }
}

export function newFilter(first?: NotionDatabaseProperty): NotionPropertyFilter {
  const blank: NotionPropertyFilter = { property: '', type: 'rich_text', operator: 'equals', value: '' }
  return first ? withProperty(blank, first) : blank
}

type Filters = Pick<NotionIntegrationConfig, 'filters' | 'filterGroups'>

/** Mirrors the main process: `filterGroups` when there are any, else `filters` as one group. */
export function groupsOf(config: Filters): NotionPropertyFilter[][] {
  if (config.filterGroups?.length) return config.filterGroups
  return config.filters?.length ? [config.filters] : []
}

/** One group is stored as plain `filters`, the shape older and agent-written configs use. */
export const fromGroups = (groups: NotionPropertyFilter[][]): Filters =>
  groups.length <= 1
    ? { filters: groups[0] ?? [], filterGroups: undefined }
    : { filters: [], filterGroups: groups }

/** One line on what the integration is doing for a project. */
export function summarise(config: NotionIntegrationConfig): string {
  if (!config.apiToken || !config.databaseId) return 'Needs an API token and a database.'
  if (!config.enabled) return 'The database is checked every 5 seconds while this is on.'
  const groups = groupsOf(config)
  const n = groups.reduce((sum, group) => sum + group.length, 0)
  const conditions = `${n} condition${n === 1 ? '' : 's'}`
  if (groups.length > 1) return `Checking for tasks in ${groups.length} groups, ${conditions}.`
  return n > 0 ? `Checking for tasks that match ${conditions}.` : 'Checking for any new task.'
}
