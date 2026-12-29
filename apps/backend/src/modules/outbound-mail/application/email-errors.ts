export class EmailSendError extends Error {
  /** The provider's status: an HTTP status, an SMTP reply code, or 0 when it never answered. */
  readonly status: number;

  constructor(status: number) {
    super(`The email provider refused the send with status ${status}`);
    this.name = "EmailSendError";
    this.status = status;
  }
}

/** The provider answered and took none of the recipients, so a retry cannot help. */
export class EmailRejectedError extends Error {
  constructor(recipients: string | readonly string[]) {
    super(`The email provider did not accept ${[recipients].flat().join(", ")} for delivery`);
    this.name = "EmailRejectedError";
  }
}
