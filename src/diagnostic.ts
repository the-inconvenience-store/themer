interface DiagnosticDetails {
  target?: string
  path?: string
  field?: string
}

export class Diagnostic extends Error {
  constructor(
    readonly code: string,
    readonly detail: string,
    readonly details?: DiagnosticDetails,
  ) {
    super(`${code}: ${detail}`)
    this.name = 'Diagnostic'
  }
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
