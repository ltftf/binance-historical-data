export class IncorrectParamError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "IncorrectParamError";
  }
}