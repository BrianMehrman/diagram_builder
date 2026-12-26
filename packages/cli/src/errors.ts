/** A failure with a message meant for the person at the terminal: no stack trace is shown */
export class CliError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'CliError'
  }
}
