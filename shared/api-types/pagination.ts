import { z } from 'zod';
import { firestoreIdSchema } from './primitives';

export const DEFAULT_PAGE_LIMIT = 25;
export const MAX_PAGE_LIMIT = 100;

export const paginationFieldsSchema = z.object({
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_LIMIT).default(DEFAULT_PAGE_LIMIT),
  startAfter: firestoreIdSchema.optional(),
  /** @deprecated Use startAfter — kept for backward compatibility */
  cursor: firestoreIdSchema.optional()
});

export const paginationQuerySchema = paginationFieldsSchema.transform(({ limit, startAfter, cursor }) => ({
  limit,
  startAfter: startAfter ?? cursor
}));

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export type PaginatedResult<T> = {
  items: T[];
  page: {
    limit: number;
    nextStartAfter: string | null;
    /** @deprecated Use nextStartAfter */
    nextCursor: string | null;
    hasMore: boolean;
    count: number;
  };
};
