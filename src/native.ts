import { Diagnostic } from './diagnostic.ts'
import { canResetOmp, checkOmp } from './omp.ts'
import { type Scalar, type Template } from './schema.ts'

export type NativeObject = { [name: string]: NativeValue }
export type NativeValue = Scalar | NativeObject | NativeValue[]

const hex = /^#[\da-f]{6}$/i
const kittyOptions = {
  foreground: true,
  background: true,
  cursor: true,
  cursor_text_color: true,
  selection_foreground: true,
  selection_background: true,
  active_border_color: true,
  inactive_border_color: true,
  bell_border_color: true,
  active_tab_foreground: true,
  active_tab_background: true,
  inactive_tab_foreground: true,
  inactive_tab_background: true,
  tab_bar_background: true,
  tab_bar_margin_color: true,
  url_color: true,
  visual_bell_color: true,
}
const kittyReset: Record<string, string> = {
  cursor: 'none',
  cursor_text_color: 'background',
  selection_foreground: 'none',
  selection_background: 'none',
}

export function resetValue(target: string, path: readonly string[]): Scalar {
  const field = path.join('.')
  if (target === 'omp' && canResetOmp(path)) return ''
  const value =
    target === 'kitty' && path.length === 1 && Object.hasOwn(kittyReset, field)
      ? kittyReset[field]
      : undefined
  if (value !== undefined) return value
  throw new Diagnostic(
    'UNSUPPORTED_RESET',
    `${target} ${field}: no native reset value`,
  )
}

function checkKitty(fields: NativeObject) {
  for (const [key, value] of Object.entries(fields)) {
    const colorSlot =
      /^color(?:[0-9]|[1-9][0-9]|1[0-9]{2}|2[0-4][0-9]|25[0-5])$/.test(key)
    if (!Object.hasOwn(kittyOptions, key) && !colorSlot) {
      throw new Diagnostic(
        'NATIVE_FIELD',
        `kitty ${key}: not a supported theme color`,
      )
    }
    const reset = Object.hasOwn(kittyReset, key) ? kittyReset[key] : undefined
    if (typeof value !== 'string' || (!hex.test(value) && value !== reset)) {
      throw new Diagnostic(
        'NATIVE_VALUE',
        `kitty ${key}: expected a hex color or a supported reset value`,
      )
    }
  }
}

function keyValue(fields: NativeObject, target: string): string {
  let text = ''
  for (const [key, value] of Object.entries(fields)) {
    if (
      !/^[a-zA-Z_][a-zA-Z0-9_-]*$/.test(key) ||
      value === null ||
      typeof value === 'object' ||
      /[\r\n\0]/.test(String(value))
    ) {
      throw new Diagnostic(
        'OUTPUT_FORMAT',
        `${target} ${key}: expected a flat key and a single-line scalar`,
      )
    }
    text += `${key} ${value}\n`
  }
  return text
}

export function render(template: Template, fields: NativeObject): string {
  const { target, renderer } = template
  if (target === 'kitty') {
    if (renderer !== 'key-value') {
      throw new Diagnostic(
        'NATIVE_FORMAT',
        'kitty requires the key-value renderer',
      )
    }
    checkKitty(fields)
  } else if (target === 'omp') {
    if (renderer !== 'json') {
      throw new Diagnostic('NATIVE_FORMAT', 'omp requires the JSON renderer')
    }
    checkOmp(fields)
  }
  return renderer === 'json'
    ? `${JSON.stringify(fields, null, 2)}\n`
    : keyValue(fields, target)
}
