export class CoordinatorAccessConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CoordinatorAccessConflictError";
  }
}
