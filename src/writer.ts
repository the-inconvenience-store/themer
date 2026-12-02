import { link, lstat, mkdir, open, rename, unlink } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { dirname, join, resolve } from 'node:path'
import { type Artifact } from './compiler.ts'
import { Diagnostic, errorMessage } from './diagnostic.ts'

export interface WrittenArtifact {
  target: string
  path: string
  validation: Artifact['validation']
}

export class OutputWriteError extends Diagnostic {
  constructor(
    output: WrittenArtifact,
    readonly written: readonly WrittenArtifact[],
    error: unknown,
  ) {
    const partial = written.length
      ? `; already written: ${written.map(({ path }) => path).join(', ')}`
      : ''
    super('OUTPUT_WRITE', `${output.path}: ${errorMessage(error)}${partial}`, {
      path: output.path,
      target: output.target,
    })
  }
}

async function stat(path: string) {
  try {
    return await lstat(path)
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
      return undefined
    throw error
  }
}

async function checkDirectory(path: string, target?: string) {
  const existing = await stat(path)
  if (existing && !existing.isDirectory()) {
    throw new Diagnostic(
      'OUTPUT_DIRECTORY',
      `${path}: expected a directory, not a file or symlink`,
      { path, target },
    )
  }
}

async function preflight(
  destinations: readonly { output: WrittenArtifact }[],
  root: string,
  overwrite: boolean,
) {
  const seen = new Set<string>()
  await checkDirectory(root)
  for (const {
    output: { path, target },
  } of destinations) {
    // Conservative on case-insensitive filesystems, even before any path exists.
    const key = path.toLowerCase()
    if (seen.has(key))
      throw new Diagnostic('DUPLICATE_OUTPUT', path, { path, target })
    seen.add(key)
    // oxlint-disable-next-line no-await-in-loop -- Report conflicts in requested target order.
    await checkDirectory(dirname(path), target)
    // oxlint-disable-next-line no-await-in-loop -- Check the parent before inspecting its child.
    const existing = await stat(path)
    if (existing && (!overwrite || !existing.isFile())) {
      throw new Diagnostic(
        'OUTPUT_EXISTS',
        `${path}: will not replace existing destination${overwrite ? '' : ' without --overwrite'}`,
        { path, target },
      )
    }
  }
}

async function writeArtifact(
  output: WrittenArtifact,
  text: string,
  overwrite: boolean,
  written: WrittenArtifact[],
) {
  const { path } = output
  const dir = dirname(path)
  await mkdir(dir, { recursive: true })
  await checkDirectory(dir)
  const scratch = join(dir, `.themer-${randomUUID()}`)
  const handle = await open(scratch, 'wx')
  let renamed = false
  try {
    try {
      await handle.writeFile(text)
    } finally {
      await handle.close()
    }
    if (overwrite) {
      await rename(scratch, path)
      renamed = true
    } else {
      await link(scratch, path)
    }
    written.push(output)
  } finally {
    if (!renamed) await unlink(scratch)
  }
}

export async function writeArtifacts(
  artifacts: readonly Artifact[],
  out: string,
  overwrite: boolean,
) {
  const root = resolve(out)
  const destinations = artifacts.map(
    ({ target, basename, text, validation }) => ({
      output: { target, path: join(root, target, basename), validation },
      text,
    }),
  )
  await preflight(destinations, root, overwrite)
  const written: WrittenArtifact[] = []
  for (const { output, text } of destinations) {
    try {
      // oxlint-disable-next-line no-await-in-loop -- Stop publishing after the first write error.
      await writeArtifact(output, text, overwrite, written)
    } catch (error) {
      throw new OutputWriteError(output, written, error)
    }
  }
  return written
}
