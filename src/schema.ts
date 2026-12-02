import { type ValidateFunction } from 'ajv'
import { pointerPattern } from './pointer.ts'

const rolePattern = '^[a-z][a-z0-9-]*(\\.[a-z][a-z0-9-]*)*$'
const colorPattern = '^#[0-9A-Fa-f]{6}$'
const color = { type: 'string', pattern: colorPattern }
const role = { type: 'string', pattern: rolePattern }
const version = { const: 1 }
const renderers = [
  'key-value',
  'key-equals-value',
  'json',
  'toml',
  'yaml',
  'text',
  'plist',
] as const
const renderer = { enum: renderers }
const colorEncodings = ['hex', 'hex-or-rgb24'] as const
const channels = ['red', 'green', 'blue'] as const
const scalar = {
  anyOf: [
    { type: 'string' },
    { type: 'number' },
    { type: 'boolean' },
    { type: 'null' },
  ],
}
const draft = 'http://json-schema.org/draft-07/schema#'

export const themeSchema = {
  $schema: draft,
  title: 'Themer theme v1',
  type: 'object',
  required: ['version', 'name', 'palette', 'tokens'],
  additionalProperties: false,
  properties: {
    version,
    name: { type: 'string', minLength: 1 },
    palette: {
      type: 'object',
      propertyNames: role,
      additionalProperties: color,
    },
    tokens: {
      type: 'object',
      propertyNames: role,
      additionalProperties: {
        anyOf: [
          color,
          {
            type: 'string',
            pattern:
              '^\\{(palette|tokens)\\.' + rolePattern.slice(1, -1) + '\\}$',
          },
        ],
      },
    },
  },
}

function binding(properties: Record<string, object>, required: string) {
  return {
    type: 'object',
    required: [required],
    additionalProperties: false,
    properties,
  }
}

const fieldMap = {
  type: 'object',
  additionalProperties: { $ref: '#/definitions/node' },
}

export const templateSchema = {
  $schema: draft,
  title: 'Themer template v2',
  type: 'object',
  required: ['version', 'target', 'renderer', 'extension', 'fields'],
  additionalProperties: false,
  properties: {
    version: { const: 2 },
    target: { type: 'string', pattern: '^[a-z][a-z0-9-]*$' },
    renderer,
    extension: {
      type: 'string',
      maxLength: 32,
      pattern: '^[A-Za-z0-9]*(?![\\s\\S])',
    },
    fields: fieldMap,
    layout: { type: 'string', minLength: 1 },
    validation: { anyOf: [{ type: 'object' }, { type: 'boolean' }] },
    import: {
      type: 'object',
      additionalProperties: false,
      minProperties: 1,
      properties: {
        colorEncoding: { enum: colorEncodings },
        required: { type: 'array', uniqueItems: true, items: role },
        layout: { type: 'string', minLength: 1 },
        tokens: {
          type: 'object',
          minProperties: 1,
          propertyNames: role,
          additionalProperties: {
            type: 'array',
            minItems: 1,
            items: { type: 'string', pattern: pointerPattern },
          },
        },
      },
    },
  },
  anyOf: [
    {
      properties: { renderer: { const: 'text' }, layout: {} },
      required: ['layout'],
    },
    {
      properties: {
        renderer: { not: { const: 'text' } },
        import: {
          type: 'object',
          not: { required: ['layout'], properties: { layout: {} } },
        },
      },
      not: { required: ['layout'], properties: { layout: {} } },
    },
  ],
  definitions: {
    node: {
      anyOf: [
        binding(
          {
            token: role,
            fallback: { type: 'array', items: role },
            channel: { enum: channels },
          },
          'token',
        ),
        binding({ literal: scalar }, 'literal'),
        binding({ metadata: { enum: ['name', 'slug'] } }, 'metadata'),
        binding({ action: { const: 'omit' } }, 'action'),
        fieldMap,
        { type: 'array', items: { $ref: '#/definitions/node' } },
      ],
    },
  },
}

export type Scalar = string | number | boolean | null

export type Binding =
  | { token: string; fallback?: string[]; channel?: (typeof channels)[number] }
  | { literal: Scalar }
  | { metadata: 'name' | 'slug' }
  | { action: 'omit' }

export function isBinding(node: Binding | Fields): node is Binding {
  // Only binding operators have scalar values; a field map has child nodes.
  return (
    ('token' in node && typeof node.token === 'string') ||
    ('metadata' in node && typeof node.metadata === 'string') ||
    ('action' in node && typeof node.action === 'string') ||
    ('literal' in node &&
      (node.literal === null || typeof node.literal !== 'object'))
  )
}

export const channelShift = { red: 16, green: 8, blue: 0 } as const

export type Fields = { [name: string]: TemplateNode }
type TemplateNode = Binding | Fields | TemplateNode[]

export interface Theme {
  version: 1
  name: string
  palette: Record<string, string>
  tokens: Record<string, string>
}

export interface ImportMapping {
  colorEncoding?: (typeof colorEncodings)[number]
  required?: string[]
  layout?: string
  tokens?: Record<string, string[]>
}

export type Template = {
  version: 2
  target: string
  extension: string
  fields: Fields
  import?: ImportMapping
  validateOutput?: ValidateFunction
} & (
  | { renderer: 'text'; layout: string }
  | { renderer: Exclude<(typeof renderers)[number], 'text'>; layout?: never }
)
