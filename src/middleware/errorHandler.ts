import { Request, Response, NextFunction } from 'express';
import Database from 'better-sqlite3';

/**
 * Custom error types for application-specific errors
 */
export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export class RateLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RateLimitError';
  }
}

/**
 * Error codes for consistent error responses
 */
export enum ErrorCode {
  AI_SERVICE_ERROR = 'AI_SERVICE_ERROR',
  STORAGE_ERROR = 'STORAGE_ERROR',
  DATABASE_ERROR = 'DATABASE_ERROR',
  RATE_LIMIT_EXCEEDED = 'RATE_LIMIT_EXCEEDED',
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  INTERNAL_ERROR = 'INTERNAL_ERROR',
}

/**
 * Error response structure
 */
interface ErrorResponse {
  error: string;
  message: string;
  code: ErrorCode;
  details?: unknown;
}

/**
 * Express error handler middleware
 * Handles different error types and returns consistent error responses
 *
 * @param err - Error object
 * @param req - Express request object
 * @param res - Express response object
 * @param next - Express next function
 */
export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  next: NextFunction
): void {
  // Log all errors for debugging
  console.error('Error caught by error handler:', {
    name: err.name,
    message: err.message,
    stack: process.env['NODE_ENV'] === 'development' ? err.stack : undefined,
  });

  // If headers already sent, delegate to default Express error handler
  if (res.headersSent) {
    next(err);
    return;
  }

  let statusCode = 500;
  let errorCode = ErrorCode.INTERNAL_ERROR;
  let errorMessage = 'An unexpected error occurred';

  // Handle OpenRouter API errors (check for API-related errors in message)
  if (
    err.message.includes('OpenRouter API') ||
    err.message.includes('AI service') ||
    err.message.toLowerCase().includes('api error')
  ) {
    statusCode = 502;
    errorCode = ErrorCode.AI_SERVICE_ERROR;
    errorMessage = 'AI service is currently unavailable';
  }
  // Handle S3 storage errors
  else if (
    err.message.includes('S3') ||
    err.message.includes('upload') ||
    err.message.includes('storage')
  ) {
    statusCode = 503;
    errorCode = ErrorCode.STORAGE_ERROR;
    errorMessage = 'Storage service is currently unavailable';
  }
  // Handle SQLite database errors
  else if (err instanceof Database.SqliteError) {
    statusCode = 500;
    errorCode = ErrorCode.DATABASE_ERROR;
    errorMessage = 'Database operation failed';
  }
  // Handle rate limit errors
  else if (err instanceof RateLimitError) {
    statusCode = 429;
    errorCode = ErrorCode.RATE_LIMIT_EXCEEDED;
    errorMessage = 'Too many requests, please try again later';
  }
  // Handle validation errors
  else if (err instanceof ValidationError) {
    statusCode = 400;
    errorCode = ErrorCode.VALIDATION_ERROR;
    errorMessage = err.message;
  }
  // Default error handling
  else {
    statusCode = 500;
    errorCode = ErrorCode.INTERNAL_ERROR;
    errorMessage = 'An unexpected error occurred';
  }

  // Build error response
  const errorResponse: ErrorResponse = {
    error: errorMessage,
    message: err.message,
    code: errorCode,
  };

  // Include error details only in development mode
  if (process.env['NODE_ENV'] === 'development') {
    errorResponse.details = {
      name: err.name,
      stack: err.stack,
    };
  }

  // Send error response
  res.status(statusCode).json(errorResponse);
}
