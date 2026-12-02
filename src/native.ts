import { Diagnostic } from './diagnostic.ts'
import { type Scalar, type Template } from './schema.ts'

export type NativeObject = { [name: string]: NativeValue }
export type NativeValue = Scalar | NativeObject | NativeValue[]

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
        { target, field: key },
      )
    }
    text += `${key} ${value}\n`
  }
  return text
}

function checkOutput(
  target: string,
  fields: NativeObject,
  validateOutput: NonNullable<Template['validateOutput']>,
) {
  if (validateOutput(fields)) return
  const issue = validateOutput.errors?.[0]
  if (!issue)
    throw new Diagnostic('NATIVE_VALUE', `${target}: invalid native output`, {
      target,
    })
  const path = issue.instancePath
    .split('/')
    .slice(1)
    .map((segment) => segment.replaceAll('~1', '/').replaceAll('~0', '~'))
  const extra: unknown =
    issue.params.missingProperty ?? issue.params.additionalProperty
  if (typeof extra === 'string') path.push(extra)
  throw new Diagnostic(
    issue.keyword === 'required' ? 'NATIVE_REQUIRED' : 'NATIVE_VALUE',
    `${[target, path.join('.')].filter(Boolean).join(' ')}: ${issue.message ?? 'invalid native output'}`,
    { target, field: path.length ? path.join('.') : undefined },
  )
}

export function render(template: Template, fields: NativeObject): string {
  const { target, renderer, validateOutput } = template
  if (validateOutput) checkOutput(target, fields, validateOutput)
  return renderer === 'json'
    ? `${JSON.stringify(fields, null, 2)}\n`
    : keyValue(fields, target)
}
