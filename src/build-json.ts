import { CrustError, defineExtension, defineExtensionId } from '@crustjs/core'
import { Diagnostic, errorMessage } from './diagnostic.ts'
import { OutputWriteError, type WrittenArtifact } from './writer.ts'

interface BuildDiagnostic {
  code: string
  message: string
  target?: string
  path?: string
  field?: string
}

export function buildJson(
  written: readonly WrittenArtifact[],
  diagnostic?: BuildDiagnostic,
) {
  return JSON.stringify({
    version: 1,
    ok: diagnostic === undefined,
    written,
    diagnostics: diagnostic === undefined ? [] : [diagnostic],
  })
}

function describe(error: unknown): BuildDiagnostic {
  if (error instanceof Diagnostic) {
    return { code: error.code, message: error.detail, ...error.details }
  }
  const usage =
    error instanceof CrustError &&
    (error.is('PARSE') ||
      error.is('VALIDATION') ||
      error.is('COMMAND_NOT_FOUND'))
  const path =
    error instanceof Error && 'path' in error && typeof error.path === 'string'
      ? error.path
      : undefined
  return {
    code: usage ? 'CLI_USAGE' : 'BUILD_FAILED',
    message: errorMessage(error),
    path,
  }
}

function requestedBeforeParse(argv: readonly string[]): boolean {
  // Crust has not bound flags after a syntax error. Respect the option terminator.
  let requested = false
  for (const arg of argv) {
    if (arg === '--') break
    if (arg === '--json' || arg === '--json=true') requested = true
    if (arg === '--no-json' || arg === '--json=false') requested = false
  }
  return requested
}

export const buildJsonErrors = defineExtension(
  defineExtensionId('themer:build-json'),
).onError((error, { argv, commandPath, flags, stdout }) => {
  if (commandPath[1] !== 'build') return false
  const requested = flags.json ?? requestedBeforeParse(argv)
  if (requested !== true) return false

  const written = error instanceof OutputWriteError ? error.written : []
  stdout(buildJson(written, describe(error)))
  return true
})
