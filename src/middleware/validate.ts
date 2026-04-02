/**
 * PATH: src/middleware/validate.ts
 *
 * Zod-based validation middleware factory.
 *
 * Usage:
 *   router.post('/', validate(createUserSchema), controller)
 *
 * Validates req.body by default. Pass 'query' or 'params' to
 * validate other parts of the request.
 *
 * On failure: returns 400 with a structured list of field errors.
 * On success: replaces req[target] with the Zod-parsed (and coerced) value,
 *             so controllers always receive clean, typed data.
 */

import { Request, Response, NextFunction } from 'express';
import { ZodSchema, ZodError } from 'zod';

type RequestTarget = 'body' | 'query' | 'params';

export function validate(schema: ZodSchema, target: RequestTarget = 'body') {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req[target]);

    if (!result.success) {
      const errors = formatZodErrors(result.error);
      res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors,
      });
      return;
    }

    // Replace with parsed & coerced value (e.g. string "123" → number 123)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (req as any)[target] = result.data;
    next();
  };
}

/**
 * Converts Zod's error format into a flat, frontend-friendly shape:
 *   [ { field: "email", message: "Invalid email address" }, ... ]
 */
function formatZodErrors(error: ZodError): Array<{ field: string; message: string }> {
  return error.errors.map((err) => ({
    field: err.path.join('.'),
    message: err.message,
  }));
}
