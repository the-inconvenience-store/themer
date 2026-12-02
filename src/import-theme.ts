import { Diagnostic } from './diagnostic.ts'
import { readPointer } from './pointer.ts'
import type { Template, Theme } from './schema.ts'

interface SourceColors {
  source: unknown
  target: string
  hexOnly: boolean
}

function normalizeColor(value: unknown, hexOnly: boolean): string | undefined {
  if (
    typeof value === 'string' &&
    value.length === 7 &&
    /^#[0-9a-f]{6}$/i.test(value)
  )
    return value.toUpperCase()
  if (
    !hexOnly &&
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 0xffffff
  )
    return `#${value.toString(16).padStart(6, '0').toUpperCase()}`
  return undefined
}

function pickColor(
  { source, target, hexOnly }: SourceColors,
  paths: string[],
  role: string,
) {
  for (const path of paths) {
    const value = readPointer(source, path)
    if (value === undefined || value === null || value === '') continue
    const color = normalizeColor(value, hexOnly)
    if (color !== undefined) return color
    throw new Diagnostic(
      'IMPORT_COLOR',
      `${target} ${role}: ${JSON.stringify(path)} must contain #RRGGBB${hexOnly ? '' : ' or a 24-bit RGB integer'}`,
      { target, field: role },
    )
  }
  return undefined
}

export function importTheme(
  source: unknown,
  template: Template,
  name: string,
): Theme {
  const { target, import: mapping } = template
  if (!mapping)
    throw new Diagnostic(
      'IMPORT_UNSUPPORTED',
      `${target}: template has no import mapping`,
      { target },
    )
  const colors = new Map<string, string>()
  const palette: Record<string, string> = {}
  const tokens: Record<string, string> = {}
  const input = { source, target, hexOnly: mapping.colorEncoding === 'hex' }
  for (const [role, paths] of Object.entries(mapping.tokens).toSorted(
    ([a], [b]) => (a < b ? -1 : Number(a !== b)),
  )) {
    const color = pickColor(input, paths, role)
    if (color === undefined) continue
    let key = colors.get(color)
    if (!key) {
      key = `color-${colors.size + 1}`
      colors.set(color, key)
      palette[key] = color
    }
    tokens[role] = `{palette.${key}}`
  }
  for (const role of mapping.required ?? []) {
    if (!Object.hasOwn(tokens, role)) {
      throw new Diagnostic(
        'IMPORT_REQUIRED',
        `${target} ${role}: no source color found`,
        { target, field: role },
      )
    }
  }
  if (!colors.size)
    throw new Diagnostic(
      'IMPORT_EMPTY',
      `${target}: no source colors matched the import mapping`,
      { target },
    )
  return { version: 1, name, palette, tokens }
}
