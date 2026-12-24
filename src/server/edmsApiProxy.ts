import { NextRequest, NextResponse } from 'next/server';

const FLASK_API_URL = process.env.NEXT_PUBLIC_FLASK_API_URL;
const FACE_RECOG_URL = process.env.FACE_RECOG_URL;
const DEFAULT_PROXY_TIMEOUT_MS = Number(process.env.API_PROXY_TIMEOUT_MS || 30000);
const AUTH_PROXY_TIMEOUT_MS = Number(process.env.AUTH_PROXY_TIMEOUT_MS || 30000);
const MAX_PROXY_RETRIES = 2;
const PROXY_RETRY_BASE_DELAY_MS = 500;
const PROXY_RETRYABLE_STATUSES = new Set([502, 503]);
const LONG_TIMEOUT_MS = 600000;
const LONG_TIMEOUT_ROUTES = [
  '/upload_document',
  '/cctv/incidents/',
  '/analyze_image',
  '/add_face',
  '/recognize_faces',
  '/analyze_image_stream',
];

export const EDMS_BACKLOG_DESKTOP_SOURCE = 'EDMS-Backlog-Uploader-Desktop';
export const EDMS_BACKLOG_DESKTOP_PREFIX = '/api/backlog-uploader';

export interface EdmsApiProxyOptions {
  path?: string;
  appSource?: string;
  retryMutations?: boolean;
  encapsulateErrors?: boolean;
  bufferRequestBody?: boolean;
}

function getTimeoutForPath(path: string): number {
  if (path.startsWith('/auth/')) return AUTH_PROXY_TIMEOUT_MS;
  if (LONG_TIMEOUT_ROUTES.some(route => path.startsWith(route))) return LONG_TIMEOUT_MS;
  return DEFAULT_PROXY_TIMEOUT_MS;
}

function getIisUser(req: NextRequest): string | null {
  return req.headers.get('x-iisnode-auth_user')
    || req.headers.get('x-iisnode-logon_user')
    || req.headers.get('x-iisnode-remote_user')
    || req.headers.get('x-iisnode-unencrypted_user')
    || req.headers.get('x-remote-user')
    || req.headers.get('remote-user')
    || req.headers.get('x-forwarded-user')
    || req.headers.get('x-authenticated-user');
}

function isNetworkError(error: unknown): boolean {
  if (error instanceof TypeError) return true;
  return false;
}

function isRetryableStatus(status: number): boolean {
  return PROXY_RETRYABLE_STATUSES.has(status);
}

function canRetryRequest(
  method: string,
  error: unknown,
  retryMutations: boolean,
  response?: Response,
): boolean {
  if (method === 'GET' || method === 'HEAD') {
    if (response && isRetryableStatus(response.status)) return true;
    if (!response && isNetworkError(error)) return true;
    return false;
  }

  return retryMutations && !response && isNetworkError(error);
}

async function fetchBackend(
  targetUrl: string,
  method: string,
  headers: Headers,
  body: BodyInit | null,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(targetUrl, {
      method,
      headers,
      body: method !== 'GET' && method !== 'HEAD' ? body : undefined,
      cache: 'no-store',
      signal: controller.signal,
      // @ts-ignore Node fetch requires duplex when forwarding a request stream.
      duplex: 'half',
    });
  } finally {
    clearTimeout(timeout);
  }
}

function sanitizeForwardedHeaders(headers: Headers): Headers {
  for (const header of [
    'host',
    'connection',
    'keep-alive',
    'proxy-authenticate',
    'proxy-authorization',
    'proxy-connection',
    'te',
    'trailer',
    'transfer-encoding',
    'upgrade',
    'content-length',
  ]) {
    headers.delete(header);
  }
  return headers;
}

function normalizeProxyPath(path: string): string {
  const normalized = `/${path.replace(/^\/+/, '')}`;
  return normalized === '/' ? '' : normalized.replace(/\/+$/, '');
}

function forwardedAppSource(req: NextRequest, configuredSource?: string): string {
  if (configuredSource) return configuredSource;
  const supplied = req.headers.get('x-app-source');
  return supplied === EDMS_BACKLOG_DESKTOP_SOURCE
    ? EDMS_BACKLOG_DESKTOP_SOURCE
    : 'smart-edms';
}

function cleanUpstreamError(text: string): string {
  if (text.includes('<!DOCTYPE') || text.includes('<html')) {
    return text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300);
  }
  return text;
}

function proxyErrorResponse(
  payload: Record<string, unknown>,
  upstreamStatus: number,
  encapsulateErrors: boolean,
): NextResponse {
  if (encapsulateErrors) {
    return NextResponse.json({
      ...payload,
      upstream_status: upstreamStatus,
      proxy_error: true,
    }, {
      status: 200,
      headers: {
        'X-EDMS-Upstream-Status': String(upstreamStatus),
        'X-EDMS-Proxy-Error': 'true',
        'Cache-Control': 'no-store',
      },
    });
  }

  return NextResponse.json(payload, { status: upstreamStatus });
}

export async function proxyEdmsApiRequest(
  req: NextRequest,
  options: EdmsApiProxyOptions = {},
): Promise<NextResponse> {
  const path = normalizeProxyPath(
    options.path ?? req.nextUrl.pathname.replace(/^\/api/, ''),
  );
  const startTime = Date.now();
  const faceRecogRoutes = [
    '/analyze_image',
    '/add_face',
    '/recognize_faces',
    '/analyze_image_stream',
  ];
  const targetApiBaseUrl = faceRecogRoutes.some(route => path.startsWith(route))
    ? FACE_RECOG_URL
    : FLASK_API_URL;

  if (!targetApiBaseUrl) {
    return proxyErrorResponse(
      {
        detail: 'The Smart EDMS proxy cannot reach the EDMS API because NEXT_PUBLIC_FLASK_API_URL is not configured on the server.',
        error: 'EDMS API proxy target is not configured on the Smart EDMS server.',
      },
      503,
      options.encapsulateErrors ?? false,
    );
  }

  const finalPath = path.startsWith('/cache/') ? path : `/api${path}`;
  const targetUrl = `${targetApiBaseUrl.replace(/\/+$/, '')}${finalPath}${req.nextUrl.search}`;
  const headers = sanitizeForwardedHeaders(new Headers(req.headers));
  headers.set('X-App-Source', forwardedAppSource(req, options.appSource));
  headers.set('Accept', 'application/json');

  let requestBody: BodyInit | null = null;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    requestBody = options.bufferRequestBody
      ? new Uint8Array(await req.arrayBuffer())
      : req.body;
  }

  if (path.includes('/auth/sso')) {
    const iisUser = getIisUser(req);
    if (iisUser) {
      headers.set('X-Remote-User', iisUser);
    } else if (process.env.NODE_ENV !== 'production' && process.env.USERNAME) {
      const domain = process.env.USERDOMAIN ? `${process.env.USERDOMAIN}\\` : '';
      headers.set('X-Remote-User', `${domain}${process.env.USERNAME}`);
    } else {
      return proxyErrorResponse(
        {
          detail: 'Windows authentication was not supplied by IIS to the Smart EDMS proxy.',
          error: 'Windows-integrated sign-in is unavailable.',
        },
        401,
        options.encapsulateErrors ?? false,
      );
    }
  }

  const timeoutMs = getTimeoutForPath(path);
  const retryMutations = options.retryMutations ?? false;
  let lastError: unknown;
  let lastResponse: Response | undefined;

  for (let attempt = 0; attempt <= MAX_PROXY_RETRIES; attempt++) {
    try {
      const response = await fetchBackend(
        targetUrl,
        req.method,
        headers,
        requestBody,
        timeoutMs,
      );

      if (
        isRetryableStatus(response.status)
        && canRetryRequest(req.method, null, retryMutations, response)
        && attempt < MAX_PROXY_RETRIES
      ) {
        lastResponse = response;
        const delay = PROXY_RETRY_BASE_DELAY_MS * Math.pow(2, attempt);
        console.warn(
          `[Proxy] ${req.method} ${path} returned ${response.status}, retrying in ${delay}ms (attempt ${attempt + 1}/${MAX_PROXY_RETRIES})`,
        );
        await new Promise(resolve => setTimeout(resolve, delay));
        continue;
      }

      const duration = Date.now() - startTime;
      if (!response.ok) {
        console.warn(`[Proxy] ${req.method} ${path} -> ${response.status} (${duration}ms)`);
      }

      const contentType = response.headers.get('content-type');
      const isJson = contentType?.includes('application/json');
      let responseBody: BodyInit | null = response.body;

      if (!response.ok) {
        if (isJson) {
          const json = await response.json().catch(() => null);
          if (json) {
            if (json.detail && !json.error) {
              json.error = typeof json.detail === 'string'
                ? json.detail
                : Array.isArray(json.detail)
                  ? json.detail.map((entry: { msg?: string }) => entry.msg ?? '').join(', ')
                  : JSON.stringify(json.detail);
            }
            if (!json.detail && json.error) {
              json.detail = json.error;
            }
            responseBody = JSON.stringify(json);
          }
        } else {
          const text = await response.text().catch(() => '');
          const cleanMessage = cleanUpstreamError(text);
          responseBody = JSON.stringify({
            detail: cleanMessage
              || response.statusText
              || `Request failed with status ${response.status}`,
            error: cleanMessage
              || response.statusText
              || `Request failed with status ${response.status}`,
          });
        }
      }

      const newHeaders = new Headers(response.headers);
      newHeaders.delete('content-length');
      newHeaders.delete('content-encoding');
      if (!response.ok) {
        newHeaders.set('content-type', 'application/json');
      }

      // @ts-ignore Preserve separate Set-Cookie headers emitted by FastAPI.
      if (typeof response.headers.getSetCookie === 'function') {
        // @ts-ignore
        const cookies = response.headers.getSetCookie();
        if (cookies.length > 0) {
          newHeaders.delete('set-cookie');
          for (const cookie of cookies) {
            newHeaders.append('set-cookie', cookie);
          }
        }
      }

      const encapsulateError =
        !response.ok && (options.encapsulateErrors ?? false);
      if (encapsulateError) {
        let errorPayload: Record<string, unknown>;
        if (typeof responseBody === 'string') {
          try {
            const parsed = JSON.parse(responseBody);
            errorPayload = parsed && typeof parsed === 'object'
              ? parsed as Record<string, unknown>
              : { detail: String(parsed) };
          } catch {
            errorPayload = { detail: responseBody };
          }
        } else {
          errorPayload = {
            detail: `The EDMS API returned ${response.status}.`,
          };
        }
        responseBody = JSON.stringify({
          ...errorPayload,
          upstream_status: response.status,
          proxy_error: true,
        });
        newHeaders.set('X-EDMS-Upstream-Status', String(response.status));
        newHeaders.set('X-EDMS-Proxy-Error', 'true');
        newHeaders.delete('www-authenticate');
        newHeaders.set('Cache-Control', 'no-store');
      }

      return new NextResponse(responseBody, {
        status: encapsulateError ? 200 : response.status,
        statusText: encapsulateError ? 'OK' : response.statusText,
        headers: newHeaders,
      });
    } catch (error) {
      lastError = error;

      if (error instanceof Error && error.name === 'AbortError') {
        const duration = Date.now() - startTime;
        console.error(`[Proxy] ${req.method} ${path} timed out after ${duration}ms`);
        return proxyErrorResponse(
          {
            detail: `EDMS API request timed out after ${timeoutMs}ms.`,
            error: `Backend request timed out after ${timeoutMs}ms.`,
          },
          504,
          options.encapsulateErrors ?? false,
        );
      }

      if (
        canRetryRequest(req.method, error, retryMutations)
        && attempt < MAX_PROXY_RETRIES
      ) {
        const delay = PROXY_RETRY_BASE_DELAY_MS * Math.pow(2, attempt);
        console.warn(
          `[Proxy] ${req.method} ${path} network error, retrying in ${delay}ms (attempt ${attempt + 1}/${MAX_PROXY_RETRIES}):`,
          error,
        );
        await new Promise(resolve => setTimeout(resolve, delay));
        continue;
      }

      const duration = Date.now() - startTime;
      console.error(
        `[Proxy] ${req.method} ${path} failed after ${attempt + 1} attempt(s) (${duration}ms):`,
        error,
      );
      return proxyErrorResponse(
        {
          detail: 'Smart EDMS could not forward the request to the EDMS API.',
          error: 'Error forwarding request to the backend.',
        },
        502,
        options.encapsulateErrors ?? false,
      );
    }
  }

  console.error(
    `[Proxy] ${path} exhausted ${MAX_PROXY_RETRIES + 1} attempts`,
    lastError,
  );
  if (lastResponse) {
    return proxyErrorResponse(
      {
        detail: `The EDMS API returned ${lastResponse.status} after retries.`,
        error: `Backend returned ${lastResponse.status} after ${MAX_PROXY_RETRIES + 1} attempts.`,
      },
      lastResponse.status,
      options.encapsulateErrors ?? false,
    );
  }

  return proxyErrorResponse(
    {
      detail: 'Smart EDMS could not complete the EDMS API request.',
      error: 'Error forwarding request to the backend.',
    },
    502,
    options.encapsulateErrors ?? false,
  );
}

export async function getBacklogDesktopConnectionStatus(): Promise<NextResponse> {
  if (!FLASK_API_URL) {
    return NextResponse.json(
      {
        gateway: 'smart-edms',
        status: 'unavailable',
        apiPrefix: EDMS_BACKLOG_DESKTOP_PREFIX,
        detail: 'NEXT_PUBLIC_FLASK_API_URL is not configured on the Smart EDMS server.',
      },
      {
        status: 503,
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(`${FLASK_API_URL.replace(/\/+$/, '')}/`, {
      method: 'GET',
      cache: 'no-store',
      headers: { 'X-App-Source': EDMS_BACKLOG_DESKTOP_SOURCE },
      signal: controller.signal,
    });
    if (!response.ok) {
      return NextResponse.json(
        {
          gateway: 'smart-edms',
          status: 'unavailable',
          apiPrefix: EDMS_BACKLOG_DESKTOP_PREFIX,
          detail: `The EDMS API health endpoint returned ${response.status}.`,
        },
        {
          status: 503,
          headers: { 'Cache-Control': 'no-store' },
        },
      );
    }

    return NextResponse.json(
      {
        gateway: 'smart-edms',
        status: 'ready',
        apiPrefix: EDMS_BACKLOG_DESKTOP_PREFIX,
        backend: 'reachable',
        desktopRoute: true,
        proxyRevision: '2026-12-24-buffered-post-v1',
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    const timedOut = error instanceof Error && error.name === 'AbortError';
    return NextResponse.json(
      {
        gateway: 'smart-edms',
        status: 'unavailable',
        apiPrefix: EDMS_BACKLOG_DESKTOP_PREFIX,
        detail: timedOut
          ? 'The Smart EDMS server timed out while contacting the EDMS API.'
          : 'The Smart EDMS server cannot contact the configured EDMS API.',
      },
      {
        status: 503,
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } finally {
    clearTimeout(timeout);
  }
}
