// Error types and helpers for the skill-upgrade tooling.

/** Error raised for invalid locks/pending data, failed fetches, or guard violations. */
export class SkillUpgradeError extends Error {
  override name = "SkillUpgradeError";
  /** HTTP status attached to failed fetch errors, when available. */
  status?: number;
}

/** Typed HTTP failure thrown before the retry wrapper converts it to a SkillUpgradeError. */
export class HttpStatusError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`HTTP ${status}`);
    this.name = "HttpStatusError";
    this.status = status;
  }
}

/** Convert an unknown thrown value into a human-readable message. */
export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Read an HTTP status from our typed errors, when available. */
export function errorStatus(error: unknown): number | undefined {
  if (error instanceof HttpStatusError || error instanceof SkillUpgradeError) {
    return error.status;
  }
  return undefined;
}
