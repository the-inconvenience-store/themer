import { Ajv, type ValidateFunction } from 'ajv'
import { isAlias, isScalar, parseDocument, visit } from 'yaml'
import { extname } from 'node:path'
import { Diagnostic, errorMessage } from './diagnostic.ts'
import {
  type Theme,
  type Template,
  themeSchema,
  templateSchema,
} from './schema.ts'
import { listTemplateLocations, resolveDocument } from './workspace.ts'

const ajv = new Ajv({
  ownProperties: true,
  allowUnionTypes: true,
  addUsedSchema: false,
})
const validateTheme = ajv.compile<Theme>(themeSchema)
type TemplateDocument = Omit<Template, 'validateOutput'> & {
  validation?: object | boolean
}
const validateTemplate = ajv.compile<TemplateDocument>(templateSchema)

function parse(text: string, format: string): unknown {
  const document = parseDocument(text)
  const problem = document.errors[0] ?? document.warnings[0]
  if (problem) throw problem

  // The document parser detects duplicate keys; JSON.parse enforces JSON syntax.
  if (format === '.json') return JSON.parse(text)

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

  return document.toJS()
}

async function load<T>(
  path: string,
  validate: ValidateFunction<T>,
): Promise<T> {
  const format = extname(path)
  if (!['.yaml', '.yml', '.json'].includes(format)) {
    throw new Diagnostic('DOCUMENT_FORMAT', `${path}: expected YAML or JSON`, {
      path,
    })
  }
  let value: unknown
  try {
    value = parse(await Bun.file(path).text(), format)
  } catch (error) {
    throw new Diagnostic('DOCUMENT_READ', `${path}: ${errorMessage(error)}`, {
      path,
    })
  }
  if (!validate(value)) {
    throw new Diagnostic(
      'DOCUMENT_SCHEMA',
      `${path}: ${ajv.errorsText(validate.errors)}`,
      { path },
    )
  }
  return value
}

export async function loadTheme(input: string) {
  return load(await resolveDocument(input, 'themes'), validateTheme)
}

export async function listTemplates() {
  const locations = await listTemplateLocations()
  return Promise.all(
    locations.map(async ({ name, path, source }) => {
      const { target } = await loadTemplate(path)
      return { name, path, source, target }
    }),
  )
}

async function loadTemplate(path: string): Promise<Template> {
  const { validation, ...template } = await load(path, validateTemplate)
  if (validation === undefined) return template

  try {
    const validateOutput = ajv.compile(validation)
    if ('$async' in validateOutput) {
      throw new Error('Asynchronous output validation is not supported')
    }
    return { ...template, validateOutput }
  } catch (error) {
    throw new Diagnostic(
      'OUTPUT_VALIDATION_SCHEMA',
      `${path}: ${errorMessage(error)}`,
      { path, target: template.target },
    )
  }
}

export async function loadTargets(
  paths: readonly string[],
): Promise<Template[]> {
  return Promise.all(
    paths.map(async (path) =>
      loadTemplate(await resolveDocument(path, 'templates')),
    ),
  )
}
