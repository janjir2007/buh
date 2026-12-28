import { clearToken, getToken } from "./auth";
import type { Page } from "./types";

export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4400").replace(/\/$/, "");
export const DEMO = process.env.NEXT_PUBLIC_DEMO === "true";

export type ItemError = { wrestlerId: number; name: string | null; reason: string };

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    // Which items failed and why (adding many wrestlers at once)
    public errors?: ItemError[],
  ) {
    super(message);
  }
  // The server did not answer: we cannot know whether the change was saved
  get unknown() {
    return this.status === 0 || this.status >= 500;
  }
}

type Method = "GET" | "POST" | "PUT" | "DELETE";
type Options = { method?: Method; body?: unknown };

async function request(path: string, { method = "GET", body }: Options = {}): Promise<Response> {
  const token = getToken();
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const isForm = body instanceof FormData;
  if (body !== undefined && !isForm) headers["Content-Type"] = "application/json";

  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/admin${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
      // A dead connection must fail, not hang. Photos may take longer.
      signal: AbortSignal.timeout(isForm ? 60_000 : 12_000),
      cache: "no-store",
    });
  } catch {
    throw new ApiError(0, "Сервертэй холбогдож чадсангүй. Интернэт холболтоо шалгаад дахин оролдоно уу.");
  }

  if (!res.ok) {
    const data = await res.json().catch(() => null);
    // Expired or revoked token: log out. Only if it is still the token this request used.
    if (res.status === 401 && path !== "/login" && token && getToken() === token) clearToken(true);
    throw new ApiError(res.status, data?.message || "Алдаа гарлаа. Дахин оролдоно уу.", data?.errors);
  }
  return res;
}

export async function api<T = unknown>(path: string, options?: Options): Promise<T> {
  const res = await request(path, options);
  try {
    return await res.json();
  } catch {
    throw new ApiError(0, "Сервертэй холбогдож чадсангүй. Интернэт холболтоо шалгаад дахин оролдоно уу.");
  }
}

// Private photos need the token, so they are fetched and shown from memory.
export const apiBlob = async (path: string) => (await request(path)).blob();

export async function fetchAll<T>(path: string): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; ; page++) {
    const data = await api<Page<T>>(`${path}${path.includes("?") ? "&" : "?"}limit=100&page=${page}`);
    items.push(...data.items);
    if (page >= data.pages) return items;
  }
}

export function toQuery(params: Record<string, string | number | boolean | undefined | null>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") q.set(k, String(v));
  const s = q.toString();
  return s ? `?${s}` : "";
}
