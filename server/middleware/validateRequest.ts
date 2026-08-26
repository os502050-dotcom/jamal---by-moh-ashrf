import type { NextFunction, Request, Response } from 'express';
import { z, type ZodTypeAny } from 'zod';

export type ValidationIssue = {
  path: string;
  message: string;
};

function formatZodIssues(error: z.ZodError): ValidationIssue[] {
  return error.issues.map(issue => ({
    path: issue.path.join('.') || 'body',
    message: issue.message
  }));
}

export function validateBody<TSchema extends ZodTypeAny>(schema: TSchema) {
  type Body = z.infer<TSchema>;
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      return res.status(400).json({
        error: 'Request body validation failed.',
        issues: formatZodIssues(result.error)
      });
    }
    (req as Request & { validatedBody: Body }).validatedBody = result.data;
    next();
  };
}

export function validateParams<TSchema extends ZodTypeAny>(schema: TSchema) {
  type Params = z.infer<TSchema>;
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.params ?? {});
    if (!result.success) {
      return res.status(400).json({
        error: 'Route parameter validation failed.',
        issues: formatZodIssues(result.error)
      });
    }
    (req as Request & { validatedParams: Params }).validatedParams = result.data;
    next();
  };
}

export function validateQuery<TSchema extends ZodTypeAny>(schema: TSchema) {
  type Query = z.infer<TSchema>;
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.query ?? {});
    if (!result.success) {
      return res.status(400).json({
        error: 'Query parameter validation failed.',
        issues: formatZodIssues(result.error)
      });
    }
    (req as Request & { validatedQuery: Query }).validatedQuery = result.data;
    next();
  };
}

import type { ApiUser } from '../../shared/api-types';

export type ValidatedRequest<
  TBody = unknown,
  TParams = Record<string, string>,
  TQuery = Record<string, string | undefined>
> = import('express').Request & {
  validatedBody?: TBody;
  validatedParams?: TParams;
  validatedQuery?: TQuery;
  user?: ApiUser;
};
