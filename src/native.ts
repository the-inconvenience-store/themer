import { stringify as stringifyYaml } from 'yaml'
import { Diagnostic } from './diagnostic.ts'
import { type Scalar, type Template } from './schema.ts'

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
  Template['renderer'],
  (fields: NativeObject, target: string) => string
> = {
  'key-value': keyValue,
  'key-equals-value': keyEqualsValue,
  json: (fields) => `${JSON.stringify(fields, null, 2)}\n`,
  yaml: (fields) => stringifyYaml(fields),
  toml,
  nvim,
}

export function render(template: Template, fields: NativeObject): string {
  const { target, renderer, validateOutput } = template
  if (validateOutput) checkOutput(target, fields, validateOutput)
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

function nvim(highlights: NativeObject, target: string): string {
  for (const [name, attrs] of Object.entries(highlights)) {
    if (!attrs || typeof attrs !== 'object' || Array.isArray(attrs)) {
      throw new Diagnostic(
        'OUTPUT_FORMAT',
        `${target} ${name}: expected a highlight attribute object`,
        { target, field: name },
      )
    }
  }
  const json = JSON.stringify(highlights, null, 2)
  // Lua long strings preserve JSON escapes; choose a delimiter not present in the data.
  let delimiter = ''
  while (json.includes(`]${delimiter}]`)) delimiter += '='
  return `local highlights = vim.json.decode([${delimiter}[
${json}
]${delimiter}])
vim.cmd.highlight("clear")
vim.g.colors_name = vim.fn.fnamemodify(debug.getinfo(1, "S").source:sub(2), ":t:r")
for group, attrs in pairs(highlights) do
  vim.api.nvim_set_hl(0, group, attrs)
end
`
}
