export class Diagnostic extends Error {
  constructor(code: string, message: string) {
    super(`${code}: ${message}`)
    this.name = 'Diagnostic'
  }
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
