import { Ajv, type ValidateFunction } from 'ajv'
import { isAlias, isScalar, parseDocument, visit } from 'yaml'
import { extname } from 'node:path'
import { Diagnostic, errorMessage } from './diagnostic.ts'
import {
  type Theme,
  type OutputContract,
  type OutputContractDefinition,
  type Target,
  type Template,
  themeSchema,
  outputContractSchema,
  templateSchema,
} from './schema.ts'
import { listTemplateLocations, resolveDocument } from './workspace.ts'

const ajv = new Ajv({ ownProperties: true, allowUnionTypes: true })
const validateTheme = ajv.compile<Theme>(themeSchema)
const validateTemplate = ajv.compile<Template>(templateSchema)
const validateContract =
  ajv.compile<OutputContractDefinition>(outputContractSchema)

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

export async function loadTheme(input: string) {
  return load(await resolveDocument(input, 'themes'), validateTheme)
}

export async function listTemplates() {
  const locations = await listTemplateLocations()
  return Promise.all(
    locations.map(async ({ name, path, source }) => {
      const { target } = await load(path, validateTemplate)
      return { name, path, source, target }
    }),
  )
}

async function loadContract(
  target: string,
): Promise<OutputContract | undefined> {
  const path = new URL(`../contracts/${target}.json`, import.meta.url)
  try {
    const definition: unknown = JSON.parse(await Bun.file(path).text())
    if (!validateContract(definition)) {
      throw new Error(ajv.errorsText(validateContract.errors))
    }
    const { renderer, resets, schema } = definition
    return { renderer, resets, validate: ajv.compile(schema) }
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
      return undefined
    throw new Diagnostic('OUTPUT_CONTRACT', `${target}: ${errorMessage(error)}`)
  }
}

export async function loadTargets(paths: readonly string[]): Promise<Target[]> {
  const contracts = new Map<string, Promise<OutputContract | undefined>>()
  return Promise.all(
    paths.map(async (path) => {
      const template = await load(
        await resolveDocument(path, 'templates'),
        validateTemplate,
      )
      let contract = contracts.get(template.target)
      if (!contract) {
        contract = loadContract(template.target)
        contracts.set(template.target, contract)
      }
      return { template, contract: await contract }
    }),
  )
}
