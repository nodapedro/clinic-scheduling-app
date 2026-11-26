export interface ValidationErrorDetail {
  field: string;
  code: string;
}

export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: ValidationErrorDetail[],
  ) {
    super(message);

    this.name = "AppError";

    Error.captureStackTrace(this, AppError);
  }
}