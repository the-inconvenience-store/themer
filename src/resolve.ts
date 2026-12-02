import { Diagnostic } from './diagnostic.ts'
import { type Theme } from './schema.ts'

function follow(theme: Theme, token: string, resolved: Map<string, string>) {
  const chain = new Set<string>()
  let current = token
  for (;;) {
    const cached = resolved.get(current)
    if (cached !== undefined) {
      for (const name of chain) resolved.set(name, cached)
      return
    }
    if (chain.has(current)) {
      throw new Diagnostic('TOKEN_CYCLE', describe(chain, `tokens.${current}`))
    }
    const value = Object.hasOwn(theme.tokens, current)
      ? theme.tokens[current]
      : undefined
    if (value === undefined) {
      throw new Diagnostic(
        'TOKEN_REFERENCE',
        describe(chain, `tokens.${current}`),
      )
    }
    chain.add(current)
    if (value.startsWith('{tokens.')) {
      current = value.slice('{tokens.'.length, -1)
      continue
    }
    const color = paletteValue(theme, value, chain)
    for (const name of chain) resolved.set(name, color)
    return
  }
}

function paletteValue(
  theme: Theme,
  value: string,
  chain: ReadonlySet<string>,
): string {
  if (value.startsWith('#')) return value
  const key = value.slice('{palette.'.length, -1)
  const color = Object.hasOwn(theme.palette, key)
    ? theme.palette[key]
    : undefined
  if (color === undefined) {
    throw new Diagnostic('TOKEN_REFERENCE', describe(chain, `palette.${key}`))
  }
  return color
}

function describe(chain: ReadonlySet<string>, tail: string) {
  return [...Array.from(chain, (name) => `tokens.${name}`), tail].join(' -> ')
}

export function resolveTokens(theme: Theme): ReadonlyMap<string, string> {
  const resolved = new Map<string, string>()
  for (const token of Object.keys(theme.tokens)) {
    if (!resolved.has(token)) follow(theme, token, resolved)
  }
  return resolved
}
