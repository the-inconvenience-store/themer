import { Buffer } from 'node:buffer'
import { Diagnostic } from './diagnostic.ts'
import type { NativeObject, NativeValue } from './native.ts'

function invalid(target: string, expression: string, message: string): never {
  throw new Diagnostic(
    'OUTPUT_FORMAT',
    `${target} layout {{${expression}}}: ${message}`,
    { target, field: 'layout' },
  )
}

function lookup(
  fields: NativeObject,
  pointer: string,
  target: string,
): NativeValue {
  if (!pointer) return fields
  if (!pointer.startsWith('/') || /~(?:[^01]|$)/.test(pointer))
    invalid(target, pointer, 'expected a JSON Pointer')

  let value: NativeValue = fields
  for (const part of pointer.slice(1).split('/')) {
    const key = part.replaceAll('~1', '/').replaceAll('~0', '~')
    const child: NativeValue | undefined = Array.isArray(value)
      ? /^(0|[1-9][0-9]*)$/.test(key)
        ? value[Number(key)]
        : undefined
      : value !== null && typeof value === 'object' && Object.hasOwn(value, key)
        ? value[key]
        : undefined
    if (child === undefined) invalid(target, pointer, 'field does not exist')
    value = child
  }
  return value
}

export function renderText(
  layout: string,
  fields: NativeObject,
  target: string,
): string {
  return layout.replace(
    /\{\{([^{}]*)\}\}|\{\{/g,
    (_match, expression: string | undefined) => {
      if (expression === undefined)
        invalid(target, '', 'unclosed interpolation')
      if (expression.startsWith('base64-json:')) {
        const value = lookup(
          fields,
          expression.slice('base64-json:'.length),
          target,
        )
        return Buffer.from(JSON.stringify(value), 'utf8').toString('base64')
      }
      if (expression.startsWith('json:')) {
        return JSON.stringify(
          lookup(fields, expression.slice('json:'.length), target),
        )
      }
      const value = lookup(fields, expression, target)
      if (
        value === null ||
        typeof value === 'object' ||
        /[\p{Cc}\p{Zl}\p{Zp}]/u.test(String(value))
      )
        invalid(target, expression, 'expected a single-line scalar')
      return String(value)
    },
  )
}
