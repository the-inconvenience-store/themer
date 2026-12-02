import { Diagnostic } from './diagnostic.ts'
import { type OutputContract, type Scalar, type Target } from './schema.ts'

export type NativeObject = { [name: string]: NativeValue }
export type NativeValue = Scalar | NativeObject | NativeValue[]

export function resetValue(
  target: string,
  path: readonly string[],
  contract?: OutputContract,
): Scalar {
  const reset = contract?.resets.find(
    ({ path: pattern }) =>
      pattern.length === path.length &&
      pattern.every(
        (segment, index) => segment === '*' || segment === path[index],
      ),
  )
  if (reset) return reset.value
  throw new Diagnostic(
    'UNSUPPORTED_RESET',
    `${target} ${path.join('.')}: no native reset value`,
  )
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

function checkContract(
  target: string,
  fields: NativeObject,
  contract: OutputContract,
) {
  if (contract.validate(fields)) return
  const issue = contract.validate.errors?.[0]
  if (!issue)
    throw new Diagnostic('NATIVE_VALUE', `${target}: invalid native output`)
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
  )
}

export function render(
  { template, contract }: Target,
  fields: NativeObject,
): string {
  const { target, renderer } = template
  if (contract) checkContract(target, fields, contract)
  return renderer === 'json'
    ? `${JSON.stringify(fields, null, 2)}\n`
    : keyValue(fields, target)
}
