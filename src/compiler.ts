import { Diagnostic } from './diagnostic.ts'
import { render, type NativeObject, type NativeValue } from './native.ts'
import { resolveTokens } from './resolve.ts'
import {
  type Binding,
  type Fields,
  type Template,
  type Theme,
} from './schema.ts'

export interface Artifact {
  target: string
  basename: string
  text: string
  validation: 'renderer' | 'renderer-and-schema'
}

interface Context {
  name: string
  target: string
  tokens: ReadonlyMap<string, string>
}

const omitted = Symbol('omitted')

function isBinding(node: Binding | Fields): node is Binding {
  // Child nodes are objects or arrays; a binding always has a scalar operator value.
  return (
    ('token' in node && typeof node.token === 'string') ||
    ('metadata' in node && typeof node.metadata === 'string') ||
    ('action' in node && typeof node.action === 'string') ||
    ('literal' in node &&
      (node.literal === null || typeof node.literal !== 'object'))
  )
}

const channelShift = { red: 16, green: 8, blue: 0 }

function bind(node: Binding, path: readonly string[], ctx: Context) {
  if ('literal' in node) return node.literal
  if ('metadata' in node) return ctx.name
  if ('action' in node) return omitted
  const candidates = [node.token, ...(node.fallback ?? [])]
  for (const token of candidates) {
    const color = ctx.tokens.get(token)
    if (color === undefined) continue
    if (!node.channel) return color
    return (
      ((Number.parseInt(color.slice(1), 16) >> channelShift[node.channel]) &
        0xff) /
      255
    )
  }
  throw new Diagnostic(
    'MISSING_TOKEN',
    `${ctx.target} ${path.join('.')}: none of ${candidates.join(', ')} are defined`,
    { target: ctx.target, field: path.join('.') },
  )
}

function evaluate(
  node: Fields[string],
  path: readonly string[],
  ctx: Context,
): NativeValue | typeof omitted {
  if (Array.isArray(node)) {
    return node.map((child, index) => {
      const itemPath = [...path, String(index)]
      const value = evaluate(child, itemPath, ctx)
      if (value === omitted) {
        throw new Diagnostic(
          'INVALID_OMIT',
          `${ctx.target} ${itemPath.join('.')}: cannot omit an array entry`,
          { target: ctx.target, field: itemPath.join('.') },
        )
      }
      return value
    })
  }
  return isBinding(node)
    ? bind(node, path, ctx)
    : evaluateFields(node, path, ctx)
}

function evaluateFields(
  fields: Fields,
  path: readonly string[],
  ctx: Context,
): NativeObject {
  const entries: [string, NativeValue][] = []
  for (const [key, node] of Object.entries(fields).toSorted(([a], [b]) =>
    a < b ? -1 : Number(a !== b),
  )) {
    const value = evaluate(node, [...path, key], ctx)
    if (value !== omitted) entries.push([key, value])
  }
  return Object.fromEntries(entries)
}

export function compile(
  theme: Theme,
  templates: readonly Template[],
): Artifact[] {
  const tokens = resolveTokens(theme)
  return templates.map((template) => {
    const { target, artifact: basename } = template
    const fields = evaluateFields(template.fields, [], {
      name: theme.name,
      target,
      tokens,
    })
    return {
      target,
      basename,
      text: render(template, fields),
      validation: template.validateOutput ? 'renderer-and-schema' : 'renderer',
    }
  })
}
