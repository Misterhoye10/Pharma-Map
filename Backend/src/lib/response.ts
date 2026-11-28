import type { Response } from 'express';

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
}

export function ok<T>(res: Response, data: T, statusCode = 200): Response {
  return res.status(statusCode).json({ data });
}

export function okList<T>(
  res: Response,
  data: T[],
  meta: PaginationMeta,
  statusCode = 200,
): Response {
  return res.status(statusCode).json({ data, meta });
}

export function parsePagination(query: Record<string, unknown>): {
  page: number;
  pageSize: number;
  skip: number;
} {
  const pageRaw = Number(query.page ?? 1);
  const sizeRaw = Number(query.pageSize ?? 20);
  const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;
  const pageSize =
    Number.isFinite(sizeRaw) && sizeRaw >= 1 ? Math.min(Math.floor(sizeRaw), 100) : 20;
  return { page, pageSize, skip: (page - 1) * pageSize };
}
