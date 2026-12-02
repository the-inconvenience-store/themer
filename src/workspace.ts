import { constants } from 'node:fs'
import { copyFile, lstat, mkdir } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Diagnostic, errorMessage } from './diagnostic.ts'

type DocumentKind = 'themes' | 'templates'
const bundled = fileURLToPath(new URL('../templates/', import.meta.url))
const extensions = ['.yaml', '.yml', '.json']

function themerHome() {
  const config = process.env.XDG_CONFIG_HOME ?? ''
  return join(
    isAbsolute(config) ? config : join(homedir(), '.config'),
    'themer',
  )
}

function checkName(name: string) {
  if (!/^[a-zA-Z0-9](?:[a-zA-Z0-9._-]*[a-zA-Z0-9_-])?$/.test(name)) {
    throw new Diagnostic('DOCUMENT_NAME', `Invalid document name: ${name}`)
  }
}

async function present(path: string): Promise<boolean> {
  try {
    // A dangling link is a present override, not a reason to use the bundle.
    await lstat(path)
    return true
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
      return false
    throw new Diagnostic('DOCUMENT_READ', `${path}: ${errorMessage(error)}`)
  }
}

async function namedEntries(directory: string, name: string) {
  const paths = await Promise.all(
    extensions.map(async (extension) => {
      const path = join(directory, `${name}${extension}`)
      return (await present(path)) ? path : undefined
    }),
  )
  return paths.filter((path) => path !== undefined)
}

export async function resolveDocument(
  input: string,
  kind: DocumentKind,
): Promise<string> {
  if (
    isAbsolute(input) ||
    /^\.\.?\//.test(input) ||
    (sep === '\\' && /^\.\.?\\/.test(input))
  ) {
    return resolve(input)
  }
  checkName(input)
  const local = join(themerHome(), kind)
  const matches = await namedEntries(local, input)
  if (matches.length > 1) {
    throw new Diagnostic(
      'DOCUMENT_AMBIGUOUS',
      `${input}: ${matches.join(', ')}. Use an explicit path.`,
    )
  }
  if (matches[0]) return matches[0]
  if (kind === 'templates') {
    const path = join(bundled, `${input}.yaml`)
    if (await present(path)) return path
  }
  throw new Diagnostic(
    'DOCUMENT_NOT_FOUND',
    `No ${kind === 'themes' ? 'theme' : 'template'} named ${input} in ${local}${kind === 'templates' ? ' or bundled templates' : ''}`,
  )
}

export async function exportTemplate(
  name: string,
  out?: string,
): Promise<string> {
  checkName(name)
  const source = join(bundled, `${name}.yaml`)
  if (!(await present(source))) {
    throw new Diagnostic(
      'DOCUMENT_NOT_FOUND',
      `No bundled template named ${name}`,
    )
  }
  const path =
    out === undefined
      ? join(themerHome(), 'templates', `${name}.yaml`)
      : resolve(out)
  const directory = dirname(path)
  if (out === undefined) {
    const existing = await namedEntries(directory, name)
    if (existing.length) {
      throw new Diagnostic(
        'OUTPUT_EXISTS',
        `${existing.join(', ')}: a local template already uses this name. Use --out to export a separate copy.`,
      )
    }
  }
  try {
    await mkdir(directory, { recursive: true })
    await copyFile(source, path, constants.COPYFILE_EXCL)
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'EEXIST') {
      throw new Diagnostic(
        'OUTPUT_EXISTS',
        `${path}: will not overwrite an existing template`,
      )
    }
    throw new Diagnostic('OUTPUT_WRITE', `${path}: ${errorMessage(error)}`)
  }
  return path
}
