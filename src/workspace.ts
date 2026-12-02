import { resolveArtifactDir } from '@crustjs/core'
import { constants, existsSync } from 'node:fs'
import { copyFile, lstat, mkdir, readdir, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, extname, isAbsolute, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseDocument } from 'yaml'
import { Diagnostic, errorMessage } from './diagnostic.ts'

type DocumentKind = 'themes' | 'templates'
const bundled = assetDirectory('templates')
const starter = join(assetDirectory('examples'), 'dusk.yaml')
const extensions = ['.yaml', '.yml', '.json']
const documentName = /^[a-zA-Z0-9](?:[a-zA-Z0-9._-]*[a-zA-Z0-9_-])?$/

function assetDirectory(name: string): string {
  // Source runs do not require a previous Crust build.
  const source = fileURLToPath(new URL(`../${name}`, import.meta.url))
  return existsSync(source) ? source : resolveArtifactDir(name)
}

function themerHome() {
  const config = process.env.XDG_CONFIG_HOME ?? ''
  return join(
    isAbsolute(config) ? config : join(homedir(), '.config'),
    'themer',
  )
}

function checkName(name: string) {
  if (!documentName.test(name)) {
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

function selectNamed(
  name: string,
  paths: readonly string[],
): string | undefined {
  if (paths.length > 1) {
    throw new Diagnostic(
      'DOCUMENT_AMBIGUOUS',
      `${name}: ${paths.join(', ')}. Use an explicit path.`,
    )
  }
  return paths[0]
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
  const match = selectNamed(input, await namedEntries(local, input))
  if (match !== undefined) return match
  if (kind === 'templates') {
    const path = join(bundled, `${input}.yaml`)
    if (await present(path)) return path
  }
  throw new Diagnostic(
    'DOCUMENT_NOT_FOUND',
    `No ${kind === 'themes' ? 'theme' : 'template'} named ${input} in ${local}${kind === 'templates' ? ' or bundled templates' : ''}`,
  )
}

interface TemplateLocation {
  name: string
  path: string
  source: 'bundled' | 'local'
}

async function indexDocuments(directory: string, suffixes: readonly string[]) {
  const index = new Map<string, string[]>()
  let files: string[]
  try {
    files = await readdir(directory)
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
      return index
    throw new Diagnostic(
      'DOCUMENT_READ',
      `${directory}: ${errorMessage(error)}`,
    )
  }
  for (const file of files) {
    const extension = extname(file)
    if (!suffixes.includes(extension)) continue
    const name = file.slice(0, -extension.length)
    if (!documentName.test(name)) continue
    const path = join(directory, file)
    const paths = index.get(name)
    if (paths) paths.push(path)
    else index.set(name, [path])
  }
  return index
}

export async function listTemplateLocations(): Promise<TemplateLocation[]> {
  const [shipped, local] = await Promise.all([
    indexDocuments(bundled, ['.yaml']),
    indexDocuments(join(themerHome(), 'templates'), extensions),
  ])
  const names = [...new Set([...shipped.keys(), ...local.keys()])].toSorted()
  const entries: TemplateLocation[] = []
  for (const name of names) {
    const paths = local.get(name)
    if (paths) {
      const path = selectNamed(name, paths)
      if (path !== undefined) entries.push({ name, path, source: 'local' })
    } else {
      const path = shipped.get(name)?.[0]
      if (path !== undefined) entries.push({ name, path, source: 'bundled' })
    }
  }
  return entries
}

export async function createTheme(name: string, out?: string): Promise<string> {
  checkName(name)
  const document = parseDocument(await Bun.file(starter).text())
  document.set('name', name)
  return saveTheme(name, document.toString(), out)
}

export function saveTheme(
  name: string,
  yaml: string,
  out?: string,
): Promise<string> {
  checkName(name)
  return saveDocument('themes', name, out, (path) =>
    writeFile(path, yaml, { flag: 'wx' }),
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
  return saveDocument('templates', name, out, (path) =>
    copyFile(source, path, constants.COPYFILE_EXCL),
  )
}

async function saveDocument(
  kind: DocumentKind,
  name: string,
  out: string | undefined,
  create: (path: string) => Promise<void>,
): Promise<string> {
  const label = kind === 'themes' ? 'theme' : 'template'
  const path =
    out === undefined ? join(themerHome(), kind, `${name}.yaml`) : resolve(out)
  const directory = dirname(path)
  if (out === undefined) {
    const existing = await namedEntries(directory, name)
    if (existing.length) {
      throw new Diagnostic(
        'OUTPUT_EXISTS',
        `${existing.join(', ')}: a local ${label} already uses this name. Use --out to write a separate copy.`,
      )
    }
  }
  try {
    await mkdir(directory, { recursive: true })
    await create(path)
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'EEXIST') {
      throw new Diagnostic(
        'OUTPUT_EXISTS',
        `${path}: will not overwrite an existing ${label}`,
      )
    }
    throw new Diagnostic('OUTPUT_WRITE', `${path}: ${errorMessage(error)}`)
  }
  return path
}
