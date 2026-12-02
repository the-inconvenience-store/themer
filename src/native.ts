import { stringify as stringifyYaml } from 'yaml'
import { Diagnostic } from './diagnostic.ts'
import { plist } from './plist.ts'
import { type Scalar, type Template } from './schema.ts'
import { renderText } from './text.ts'

export type NativeObject = { [name: string]: NativeValue }
export type NativeValue = Scalar | NativeObject | NativeValue[]

const optionName = /^[a-zA-Z_][a-zA-Z0-9_-]*$/

function keyValue(fields: NativeObject, target: string): string {
  let text = ''
  for (const [key, value] of Object.entries(fields)) {
    if (
      !optionName.test(key) ||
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

function keyEqualsValue(fields: NativeObject, target: string): string {
  let text = ''
  function fail(field: string): never {
    throw new Diagnostic(
      'OUTPUT_FORMAT',
      `${target} ${field}: expected a safe option name and a single-line scalar`,
      { target, field },
    )
  }
  function scalar(value: NativeValue, field: string) {
    if (
      value === null ||
      typeof value === 'object' ||
      /[\r\n\0]/.test(String(value))
    )
      fail(field)
    return String(value)
  }
  for (const [key, value] of Object.entries(fields)) {
    if (!optionName.test(key)) fail(key)
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      text += `${key} = ${scalar(value, key)}\n`
      continue
    }
    for (const [subkey, entry] of Object.entries(value)) {
      const field = `${key}.${subkey}`
      if (!/^[a-zA-Z0-9_][a-zA-Z0-9_-]*$/.test(subkey)) fail(field)
      text += `${key} = ${subkey}=${scalar(entry, field)}\n`
    }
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

const serializers: Record<
  Exclude<Template['renderer'], 'text'>,
  (fields: NativeObject, target: string) => string
> = {
  'key-value': keyValue,
  'key-equals-value': keyEqualsValue,
  json: (fields) => `${JSON.stringify(fields, null, 2)}\n`,
  // Quote strings that older YAML 1.1 consumers would read as scalars of another type.
  yaml: (fields) => stringifyYaml(fields, { schema: 'yaml-1.1' }),
  toml,
  plist,
}

export function render(template: Template, fields: NativeObject): string {
  const { target, renderer, validateOutput } = template
  if (validateOutput) checkOutput(target, fields, validateOutput)
  if (renderer === 'text') return renderText(template.layout, fields, target)
  return serializers[renderer](fields, target)
}

function toml(fields: NativeObject, target: string): string {
  try {
    return Bun.TOML.stringify(fields)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new Diagnostic('OUTPUT_FORMAT', `${target}: ${message}`, { target })
  }
}
