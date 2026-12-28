import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { ApiErrorBody, ErrorCode } from '@liiv/shared';
import type { Request, Response } from 'express';
import { ZodValidationException } from 'nestjs-zod';
import { ZodError } from 'zod';
import { RateLimitedException } from './rate-limit.service';
import { requestIdOf } from './request-id';

const CODE_BY_STATUS: Record<number, ErrorCode> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  422: 'VALIDATION_FAILED',
  429: 'RATE_LIMITED',
  503: 'SERVICE_UNAVAILABLE',
};

type ErrorContent = Omit<ApiErrorBody['error'], 'requestId'>;

/** Maps any thrown value to a status and a client-safe body. */
export function describeException(exception: unknown): { status: number; content: ErrorContent } {
  if (exception instanceof ZodValidationException) {
    const cause = exception.getZodError();
    const issues = cause instanceof ZodError ? cause.issues : [];
    return {
      status: 422,
      content: {
        code: 'VALIDATION_FAILED',
        message: 'The request is invalid.',
        details: issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      },
    };
  }
  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    const code = CODE_BY_STATUS[status] ?? (status < 500 ? 'BAD_REQUEST' : 'INTERNAL_ERROR');
    return { status, content: { code, message: exception.message } };
  }
  // Express reports an oversized body with its own error class.
  if (exception instanceof Error && 'status' in exception && exception.status === 413) {
    return {
      status: 413,
      content: { code: 'PAYLOAD_TOO_LARGE', message: 'The upload is too large.' },
    };
  }
  return {
    status: 500,
    content: { code: 'INTERNAL_ERROR', message: 'Something went wrong on our side.' },
  };
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const response = http.getResponse<Response>();
    const requestId = requestIdOf(http.getRequest<Request>());
    const { status, content } = describeException(exception);

    if (status >= 500 && !(exception instanceof HttpException)) {
      const error = exception instanceof Error ? exception : new Error(String(exception));
      this.logger.error(`Unhandled error (request ${requestId})`, error.stack);
    }
    if (response.headersSent) {
      response.end();
      return;
    }
    if (exception instanceof RateLimitedException) {
      response.setHeader('retry-after', exception.retryAfterSeconds);
    }
    const body: ApiErrorBody = { error: { ...content, requestId } };
    response.status(status).json(body);
  }
}
