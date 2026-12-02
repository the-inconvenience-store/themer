import { Diagnostic } from './diagnostic.ts'
import { readPointer } from './pointer.ts'
import {
  channelShift,
  isBinding,
  type Binding,
  type Fields,
  type Template,
  type Theme,
} from './schema.ts'

type Channel = keyof typeof channelShift
type Component = Channel | 'hex'
interface ColorPart {
  value: string
  path: string
}
type ColorParts = Partial<Record<Component, ColorPart>>

function normalizeColor(
  value: unknown,
  allowRgb24: boolean,
): string | undefined {
  if (
    typeof value === 'string' &&
    value.length === 7 &&
    /^#[0-9a-f]{6}$/i.test(value)
  )
    return value.toUpperCase()
  if (
    allowRgb24 &&
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 0xffffff
  )
    return `#${value.toString(16).padStart(6, '0').toUpperCase()}`
  return undefined
}

function normalizeChannel(value: unknown): string | undefined {
  if (
    typeof value === 'string' &&
    /^(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value)
  )
    value = Number(value)
  if (typeof value === 'number' && value >= 0 && value <= 1)
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, '0')
      .toUpperCase()
  return undefined
}

function present(value: unknown) {
  return value !== undefined && value !== null && value !== ''
}

function childPointer(parent: string, key: string) {
  return `${parent}/${key.replaceAll('~', '~0').replaceAll('/', '~1')}`
}

function invalidColor(
  target: string,
  role: string,
  path: string,
  expectation: string,
): never {
  throw new Diagnostic(
    'IMPORT_COLOR',
    `${target} ${role}: ${JSON.stringify(path)} must contain ${expectation}`,
    { target, field: role },
  )
}

function conflict(
  target: string,
  role: string,
  earlier: ColorPart,
  next: ColorPart,
): never {
  throw new Diagnostic(
    'IMPORT_CONFLICT',
    `${target} ${role}: ${JSON.stringify(earlier.path)} (${earlier.value}) and ${JSON.stringify(next.path)} (${next.value}) disagree`,
    { target, field: role },
  )
}

function hexExpectation(allowRgb24: boolean) {
  return allowRgb24 ? '#RRGGBB or a 24-bit RGB integer' : '#RRGGBB'
}

function readOverrides(source: unknown, { target, import: options }: Template) {
  const recovered = new Map<string, string>()
  const allowRgb24 = options?.colorEncoding !== 'hex'

  // An explicit source location wins over inference for that role only.
  for (const [role, paths] of Object.entries(options?.tokens ?? {})) {
    for (const path of paths) {
      const value = readPointer(source, path)
      if (!present(value)) continue
      recovered.set(
        role,
        normalizeColor(value, allowRgb24) ??
          invalidColor(target, role, path, hexExpectation(allowRgb24)),
      )
      break
    }
  }
  return recovered
}

function* bindings(
  node: Fields[string],
  path: string,
): Generator<[string, Extract<Binding, { token: string }>]> {
  if (Array.isArray(node)) {
    for (const [index, child] of node.entries())
      yield* bindings(child, `${path}/${index}`)
  } else if (!isBinding(node)) {
    for (const [key, child] of Object.entries(node))
      yield* bindings(child, childPointer(path, key))
  } else if ('token' in node) {
    yield [path, node]
  }
}

function readComponents(
  source: unknown,
  template: Template,
  overrides: ReadonlyMap<string, string>,
) {
  const { target, import: options } = template
  const allowRgb24 = options?.colorEncoding === 'hex-or-rgb24'
  const parts = new Map<string, ColorParts>()
  for (const [path, node] of bindings(template.fields, '')) {
    if (overrides.has(node.token)) continue
    const value = readPointer(source, path)
    if (!present(value)) continue
    const role = node.token
    const component = node.channel ?? 'hex'
    const normalized = node.channel
      ? (normalizeChannel(value) ??
        invalidColor(target, role, path, 'an RGB component between 0 and 1'))
      : (normalizeColor(value, allowRgb24) ??
        invalidColor(target, role, path, hexExpectation(allowRgb24)))
    const next = { value: normalized, path }
    let record = parts.get(role)
    if (!record) {
      record = {}
      parts.set(role, record)
    }
    const earlier = record[component]
    if (earlier && earlier.value !== normalized)
      conflict(target, role, earlier, next)
    record[component] ??= next
  }
  return parts
}

function combineColor(
  target: string,
  role: string,
  { hex, red, green, blue }: ColorParts,
) {
  if (!hex)
    return red && green && blue
      ? `#${red.value}${green.value}${blue.value}`
      : undefined
  for (const [channel, part] of [
    ['red', red],
    ['green', green],
    ['blue', blue],
  ] as const) {
    if (!part) continue
    const offset = 5 - channelShift[channel] / 4
    if (hex.value.slice(offset, offset + 2) !== part.value)
      conflict(target, role, hex, part)
  }
  return hex.value
}

export function importTheme(
  source: unknown,
  template: Template,
  name: string,
): Theme {
  const { target, import: options } = template
  const recovered = readOverrides(source, template)
  for (const [role, parts] of readComponents(source, template, recovered)) {
    const color = combineColor(target, role, parts)
    if (color) recovered.set(role, color)
  }

  for (const role of options?.required ?? []) {
    if (!recovered.has(role))
      throw new Diagnostic(
        'IMPORT_REQUIRED',
        `${target} ${role}: no source color found`,
        { target, field: role },
      )
  }
  if (!recovered.size)
    throw new Diagnostic(
      'IMPORT_EMPTY',
      `${target}: no source colors matched template fields`,
      { target },
    )

  const colors = new Map<string, string>()
  const palette: Record<string, string> = {}
  const tokens: Record<string, string> = {}
  for (const [role, color] of [...recovered].toSorted(([a], [b]) =>
    a < b ? -1 : Number(a !== b),
  )) {
    let key = colors.get(color)
    if (!key) {
      key = `color-${colors.size + 1}`
      colors.set(color, key)
      palette[key] = color
    }
    tokens[role] = `{palette.${key}}`
  }
  return { version: 1, name, palette, tokens }
}
