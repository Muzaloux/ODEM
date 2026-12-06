export class InventoryError extends Error {
  constructor(public readonly code: string, message: string, public readonly status = 400) {
    super(message);
    this.name = "InventoryError";
  }
}

export function publicError(error: unknown) {
  if (error instanceof InventoryError) return { error: error.message, status: error.status, code: error.code };
  return { error: "The request could not be completed.", status: 500, code: "INTERNAL_ERROR" };
}
