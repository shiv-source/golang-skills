// Error helpers shared by the vendored-skill refresh modules.

/** Error raised for invalid lock data, unsafe paths, or failed refresh checks. */
export class RefreshError extends Error {
  override name = "RefreshError";
}

/** Convert an unknown thrown value into a human-readable message. */
export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
