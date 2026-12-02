import { Diagnostic } from './diagnostic.ts'
import {
  render,
  resetValue,
  type NativeObject,
  type NativeValue,
} from './native.ts'
import { resolveTokens } from './resolve.ts'
import {
  type Binding,
  type Fields,
  type OutputContract,
  type Target,
  type Theme,
} from './schema.ts'

export interface Artifact {
  target: string
  basename: string
  text: string
}

interface Context {
  name: string
  target: string
  contract?: OutputContract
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

function bind(node: Binding, path: readonly string[], ctx: Context) {
  if ('literal' in node) return node.literal
  if ('metadata' in node) return ctx.name
  if ('action' in node) {
    return node.action === 'omit'
      ? omitted
      : resetValue(ctx.target, path, ctx.contract)
  }
  const candidates = [node.token, ...(node.fallback ?? [])]
  for (const token of candidates) {
    const color = ctx.tokens.get(token)
    if (color !== undefined) return color
  }
  throw new Diagnostic(
    'MISSING_TOKEN',
    `${ctx.target} ${path.join('.')}: none of ${candidates.join(', ')} are defined`,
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

export function compile(theme: Theme, targets: readonly Target[]): Artifact[] {
  const tokens = resolveTokens(theme)
  return targets.map(({ template, contract }) => {
    const { target, artifact: basename } = template
    if (contract && template.renderer !== contract.renderer) {
      throw new Diagnostic(
        'NATIVE_FORMAT',
        `${target} requires the ${contract.renderer} renderer`,
      )
    }
    const fields = evaluateFields(template.fields, [], {
      name: theme.name,
      target,
      contract,
      tokens,
    })
    return { target, basename, text: render({ template, contract }, fields) }
  })
}
