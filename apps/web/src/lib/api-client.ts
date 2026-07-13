const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/v1";

export class ApiError extends Error {
  constructor(
    public statusCode: number,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}

interface RequestOptions extends RequestInit {
  accessToken?: string | null;
}

async function parseResponse(res: Response) {
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (!res.ok) {
    throw new ApiError(res.status, body?.message ?? "Request failed", body?.fields);
  }
  return body?.data ?? body;
}

// Low-level fetch — used directly for the two auth endpoints that don't yet
// have an access token (login/register). Everything else goes through
// useAuth().apiFetch, which adds the token and retries once on 401.
export async function rawFetch(path: string, options: RequestOptions = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(options.accessToken ? { Authorization: `Bearer ${options.accessToken}` } : {}),
      ...options.headers,
    },
  });
  return parseResponse(res);
}

export { API_URL };
