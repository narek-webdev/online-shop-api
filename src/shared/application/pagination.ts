export class InvalidCursor extends Error {}

export type PageQuery = { limit: number; cursor?: string };
export type Page<T> = { items: T[]; next: string | null };
