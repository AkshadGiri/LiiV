import { ConflictException, HttpException } from '@nestjs/common';
import { ZodValidationException } from 'nestjs-zod';
import { z } from 'zod';
import { describeException } from '../../src/common/api-exception.filter';
import { resolveRequestId } from '../../src/common/request-id';

describe('describeException', () => {
  it('hides the message of unexpected errors', () => {
    const { status, content } = describeException(new Error('password=hunter2'));
    expect(status).toBe(500);
    expect(content.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(content)).not.toContain('hunter2');
  });

  it('keeps deliberate HTTP errors', () => {
    expect(describeException(new ConflictException('Already exists'))).toEqual({
      status: 409,
      content: { code: 'CONFLICT', message: 'Already exists' },
    });
    expect(describeException(new HttpException('Teapot', 418)).content.code).toBe('BAD_REQUEST');
  });

  it('lists validation issues by path', () => {
    const result = z.object({ a: z.object({ b: z.string() }) }).safeParse({ a: { b: 1 } });
    const { status, content } = describeException(new ZodValidationException(result.error!));
    expect(status).toBe(422);
    expect(content.details).toEqual([{ path: 'a.b', message: expect.any(String) }]);
  });
});

describe('resolveRequestId', () => {
  it('keeps well-formed IDs', () => {
    expect(resolveRequestId('client-id-123')).toBe('client-id-123');
  });

  it.each([undefined, 'short', 'line\nbreak-injection', 'x'.repeat(65), ['a', 'b']])(
    'replaces %p',
    (value) => expect(resolveRequestId(value)).toMatch(/^[0-9a-f-]{36}$/),
  );
});
