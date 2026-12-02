import { Ajv, type ValidateFunction } from 'ajv'
import { isAlias, isScalar, parseDocument, visit } from 'yaml'
import { isAbsolute, resolve, extname } from 'node:path'
import { Diagnostic, errorMessage } from './diagnostic.ts'
import {
  type Theme,
  type Template,
  themeSchema,
  templateSchema,
} from './schema.ts'

const ajv = new Ajv({ ownProperties: true, allowUnionTypes: true })
const validateTheme = ajv.compile<Theme>(themeSchema)
const validateTemplate = ajv.compile<Template>(templateSchema)

function explicitPath(input: string): string {
  if (
    !isAbsolute(input) &&
    !input.startsWith('./') &&
    !input.startsWith('../')
  ) {
    throw new Diagnostic(
      'EXPLICIT_PATH_REQUIRED',
      `Use an explicit path for ${input}`,
    )
  }
  return resolve(input)
}

function parse(text: string, format: string): unknown {
  const document = parseDocument(text)
  const problem = document.errors[0] ?? document.warnings[0]
  if (problem) throw problem

  visit(document, {
    Node(_key, node) {
      if (isAlias(node) || node.anchor || node.tag) {
        throw new Error('YAML tags, anchors, and aliases are not supported')
      }
    },
    Pair(_key, pair) {
      if (
        !isScalar(pair.key) ||
        typeof pair.key.value !== 'string' ||
        pair.key.value === '<<'
      ) {
        throw new Error(
          'Mapping keys must be strings; merge keys are not supported',
        )
      }
    },
  })

  // Parse JSON strictly after the document parser has checked for duplicate keys.
  return format === '.json' ? JSON.parse(text) : document.toJS()
}

async function load<T>(
  input: string,
  validate: ValidateFunction<T>,
): Promise<T> {
  const path = explicitPath(input)
  const format = extname(path)
  if (!['.yaml', '.yml', '.json'].includes(format)) {
    throw new Diagnostic('DOCUMENT_FORMAT', `${path}: expected YAML or JSON`)
  }
  let value: unknown
  try {
    value = parse(await Bun.file(path).text(), format)
  } catch (error) {
    throw new Diagnostic('DOCUMENT_READ', `${path}: ${errorMessage(error)}`)
  }
  if (!validate(value)) {
    throw new Diagnostic(
      'DOCUMENT_SCHEMA',
      `${path}: ${ajv.errorsText(validate.errors)}`,
    )
  }
  return value
}

export function loadTheme(path: string) {
  return load(path, validateTheme)
}

export function loadTemplate(path: string) {
  return load(path, validateTemplate)
}
