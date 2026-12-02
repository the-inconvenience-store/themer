import { type ValidateFunction } from 'ajv'

const rolePattern = '^[a-z][a-z0-9-]*(\\.[a-z][a-z0-9-]*)*$'
const colorPattern = '^#[0-9A-Fa-f]{6}$'
const color = { type: 'string', pattern: colorPattern }
const role = { type: 'string', pattern: rolePattern }
const version = { const: 1 }
const renderer = { enum: ['key-value', 'json'] }
const scalar = { type: ['string', 'number', 'boolean', 'null'] }

export const themeSchema = {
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
  additionalProperties: { $ref: '#/$defs/node' },
}

export const templateSchema = {
  type: 'object',
  required: ['version', 'target', 'renderer', 'artifact', 'fields'],
  additionalProperties: false,
  properties: {
    version,
    target: { type: 'string', pattern: '^[a-z][a-z0-9-]*$' },
    renderer,
    artifact: {
      type: 'string',
      pattern: '^[a-zA-Z0-9]([a-zA-Z0-9._-]*[a-zA-Z0-9])?$',
    },
    fields: fieldMap,
  },
  $defs: {
    node: {
      anyOf: [
        binding(
          { token: role, fallback: { type: 'array', items: role } },
          'token',
        ),
        binding({ literal: scalar }, 'literal'),
        binding({ metadata: { const: 'name' } }, 'metadata'),
        binding({ action: { enum: ['omit', 'reset'] } }, 'action'),
        fieldMap,
        { type: 'array', items: { $ref: '#/$defs/node' } },
      ],
    },
  },
}

export const outputContractSchema = {
  type: 'object',
  required: ['version', 'renderer', 'schema', 'resets'],
  additionalProperties: false,
  properties: {
    version,
    renderer,
    schema: { type: 'object' },
    resets: {
      type: 'array',
      items: {
        type: 'object',
        required: ['path', 'value'],
        additionalProperties: false,
        properties: {
          path: { type: 'array', minItems: 1, items: { type: 'string' } },
          value: scalar,
        },
      },
    },
  },
}

export type Scalar = string | number | boolean | null

export type Binding =
  | { token: string; fallback?: string[] }
  | { literal: Scalar }
  | { metadata: 'name' }
  | { action: 'omit' | 'reset' }

export type Fields = { [name: string]: TemplateNode }
type TemplateNode = Binding | Fields | TemplateNode[]

export interface Theme {
  version: 1
  name: string
  palette: Record<string, string>
  tokens: Record<string, string>
}

export interface Template {
  version: 1
  target: string
  renderer: 'key-value' | 'json'
  artifact: string
  fields: Fields
}

export interface OutputContractDefinition {
  version: 1
  renderer: Template['renderer']
  schema: object
  resets: { path: string[]; value: Scalar }[]
}

export type OutputContract = Pick<
  OutputContractDefinition,
  'renderer' | 'resets'
> & {
  validate: ValidateFunction
}

export interface Target {
  template: Template
  contract?: OutputContract
}
