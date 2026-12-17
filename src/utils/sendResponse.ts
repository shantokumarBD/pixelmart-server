import type { Response } from "express";

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface SendResponseOptions<T> {
  statusCode?: number;
  message?: string;
  data: T;
  meta?: PaginationMeta;
}

interface ResponseBody<T> {
  success: true;
  message?: string;
  data: T;
  meta?: PaginationMeta;
}

export function sendResponse<T>(
  res: Response,
  { statusCode = 200, message, data, meta }: SendResponseOptions<T>
): void {
  const body: ResponseBody<T> = {
    success: true,
    data,
  };

  if (message) {
    body.message = message;
  }

  if (meta) {
    body.meta = meta;
  }

  res.status(statusCode).json(body);
}