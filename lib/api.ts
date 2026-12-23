const TOKEN_KEY = 'securenet_token';
const DEVICE_KEY = 'securenet_device_id';
let volatileDeviceId: string | null = null;

function createDeviceId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function getDeviceId(): string {
  if (volatileDeviceId) return volatileDeviceId;
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = createDeviceId();
      localStorage.setItem(DEVICE_KEY, id);
    }
    volatileDeviceId = id;
    return id;
  } catch {
    volatileDeviceId = createDeviceId();
    return volatileDeviceId;
  }
}

export class ApiClientError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

type QueryValue = string | number | boolean | undefined | null;

export function buildQuery(params: Record<string, QueryValue>): string {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== '') {
      sp.set(key, String(val));
    }
  });
  const str = sp.toString();
  return str ? `?${str}` : '';
}

let unauthorizedHandler: (() => void) | null = null;
export function setUnauthorizedHandler(fn: (() => void) | null): void {
  unauthorizedHandler = fn;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  auth?: boolean;
  headers?: Record<string, string>;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<{ data: T; message?: string }> {
  const { method = 'GET', body, auth = true, headers = {} } = options;
  const reqHeaders: Record<string, string> = {
    Accept: 'application/json',
    'X-Device-ID': getDeviceId(),
    ...headers,
  };

  if (body !== undefined) {
    reqHeaders['Content-Type'] = 'application/json';
  }

  if (auth) {
    const token = getStoredToken();
    if (token) {
      reqHeaders.Authorization = `Bearer ${token}`;
    }
  }

  let response: Response;
  try {
    response = await fetch(path, {
      method,
      headers: reqHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiClientError(0, 'network_error', 'Unable to reach SecureNet server. Please verify the backend is running.');
  }

  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json') ? await response.json().catch(() => null) : null;

  if (!response.ok) {
    const err = payload?.error;
    const code = err?.code || `http_${response.status}`;
    const message = err?.message || `Request failed with status ${response.status}.`;
    if (
      response.status === 401 &&
      auth &&
      unauthorizedHandler &&
      (code === 'invalid_token' || code === 'token_expired' || code === 'missing_token' || code === 'account_inactive')
    ) {
      unauthorizedHandler();
    }
    throw new ApiClientError(response.status, code, message, err?.details);
  }

  return {
    data: (payload?.data ?? null) as T,
    message: payload?.message,
  };
}

export async function downloadCsvReport(type: string, days: number): Promise<string> {
  const token = getStoredToken();
  const response = await fetch(`/api/v1/reports/export?type=${encodeURIComponent(type)}&days=${days}`, {
    method: 'GET',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new ApiClientError(
      response.status,
      payload?.error?.code || 'export_failed',
      payload?.error?.message || 'Failed to export CSV report.'
    );
  }

  const blob = await response.blob();
  const disposition = response.headers.get('content-disposition') || '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || `securenet_${type}_${days}d.csv`;

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
  return filename;
}

export async function downloadPdfReport(days: number): Promise<string> {
  const token = getStoredToken();
  const response = await fetch(`/api/v1/reports/export.pdf?days=${days}`, {
    method: 'GET',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new ApiClientError(
      response.status,
      payload?.error?.code || 'export_failed',
      payload?.error?.message || 'Failed to export PDF report.'
    );
  }
  const blob = await response.blob();
  const disposition = response.headers.get('content-disposition') || '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || `securenet_security_${days}d.pdf`;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
  return filename;
}
