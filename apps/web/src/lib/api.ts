export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'
).replace(/\/+$/, '');

export function apiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalized}`;
}

export interface ApiHealthResponse {
  status: string;
  version: string;
  service: string;
  country: string;
  timezone: string;
  database: {
    mode: 'postgresql' | 'in-memory' | string;
    connected: boolean;
  };
  timestamp: string;
}

interface ApiErrorPayload {
  message?: string | string[];
  title?: string;
  issues?: Array<{ path?: Array<string | number>; message?: string }>;
}

export class ApiRequestError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
  }
}

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as ApiErrorPayload;
    if (Array.isArray(data.issues) && data.issues.length > 0) {
      const details = data.issues
        .map((issue) => {
          const field = issue.path?.length ? `${issue.path.join('.')}: ` : '';
          return `${field}${issue.message ?? 'valor inválido'}`;
        })
        .join(' · ');
      return data.title ? `${data.title}: ${details}` : details;
    }
    if (Array.isArray(data.message)) {
      return data.message.join(' · ');
    }
    if (typeof data.message === 'string' && data.message.trim().length > 0) {
      return data.message;
    }
    if (typeof data.title === 'string' && data.title.trim().length > 0) {
      return data.title;
    }
  } catch {
    // Ignorar errores de parseo JSON
  }
  return `Error HTTP ${response.status} al comunicarse con la API.`;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (!headers.has('x-rubro-role')) {
    headers.set('x-rubro-role', 'OWNER');
  }

  let response: Response;
  try {
    response = await fetch(apiUrl(path), {
      ...init,
      headers,
      cache: 'no-store',
    });
  } catch {
    throw new ApiRequestError(
      `No se pudo conectar con la API en ${API_BASE_URL}. Verifica que el contenedor api esté activo.`,
      0,
    );
  }

  if (!response.ok) {
    throw new ApiRequestError(await parseErrorMessage(response), response.status);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export function apiGet<T>(path: string): Promise<T> {
  return request<T>(path, { method: 'GET' });
}

export function apiPost<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function apiPatch<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export function getHealthStatus(): Promise<ApiHealthResponse> {
  return apiGet<ApiHealthResponse>('/health');
}
