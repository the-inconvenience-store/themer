import { Buffer } from 'node:buffer'
import { Diagnostic } from './diagnostic.ts'
import type { NativeObject } from './native.ts'
import { pointerPattern, readPointer } from './pointer.ts'

const validPointer = new RegExp(pointerPattern)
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
): unknown {
  if (!validPointer.test(pointer))
    invalid(target, pointer, 'expected a JSON Pointer')
  const value = readPointer(fields, pointer)
  if (value === undefined) invalid(target, pointer, 'field does not exist')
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
        (typeof value !== 'string' &&
          typeof value !== 'number' &&
          typeof value !== 'boolean') ||
        /[\p{Cc}\p{Zl}\p{Zp}]/u.test(String(value))
      )
        invalid(target, expression, 'expected a single-line scalar')
      return String(value)
    },
  )
}
