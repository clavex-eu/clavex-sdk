export class AuthMigrationError extends Error {
 readonly code="password_login_removed";
 constructor(){super("password_login_removed: admin login creates an HttpOnly browser session; use apiKey with a tenant-scoped management API key or token with an independently authorized management JWT; user delegation requires Authorization Code + PKCE");this.name="AuthMigrationError";}
}
export class AuthConfigurationError extends Error {
 readonly code="auth_configuration_error";
 constructor(){super("auth_configuration_error: configure exactly one management token or Node-side apiKey and a canonical HTTP(S) base URL");this.name="AuthConfigurationError";}
}
import { LoginParams, LoginResponse } from "./types.js";

export class ClavexError extends Error {
  constructor(
    public readonly status: number,
    public readonly body: unknown,
    message: string,
  ) {
    super(message);
    this.name = "ClavexError";
  }

  /** Returns true when the server responded with 404 Not Found. */
  isNotFound(): boolean {
    return this.status === 404;
  }
}

export interface ClientOptions {
  /** Independently authorized management JWT. Mutually exclusive with apiKey. */
  token?: string;
  /** Node/server-side management API key; never put it into a browser bundle. */
  apiKey?: string;
  /** @deprecated Rejected locally with AuthMigrationError. */
  email?: string;
  /** @deprecated Never transmitted by this SDK. */
  password?: string;
  /** Organisation slug (leave empty for superadmin login). */
  orgSlug?: string;
  /** Custom fetch implementation (e.g. for testing). Defaults to global fetch. */
  fetch?: typeof fetch;
}

/**
 * Low-level HTTP client used by all service classes.
 * Applications should use `ClavexClient` from `index.ts` instead.
 */
export class HttpClient {
  private token: string | undefined;
  private readonly baseURL: string;
  private readonly fetchImpl: typeof fetch;

  private apiKey: string | undefined;

  constructor(baseURL: string, opts: ClientOptions = {}) {
    if (opts.email !== undefined || opts.password !== undefined) throw new AuthMigrationError();
    let u:URL;try{u=new URL(baseURL);}catch{throw new AuthConfigurationError();}
    if (!["https:","http:"].includes(u.protocol)||u.username||u.password||u.search||u.hash||(opts.token&&opts.apiKey)) throw new AuthConfigurationError();
    if(opts.apiKey && typeof window!=="undefined") throw new AuthConfigurationError();
    this.baseURL = baseURL.replace(/\/+$/, "");
    this.fetchImpl = (opts.fetch ?? globalThis.fetch).bind(globalThis);
    this.token = opts.token;
    this.apiKey = opts.apiKey;
  }

  /** Override the bearer token (e.g. after external rotation). */
  setToken(token: string): void {
    this.token = token;
    this.apiKey = undefined;
  }

  /** @deprecated Cookie-only admin login cannot return a JSON OAuth/admin token. */
  async login(_p: LoginParams): Promise<LoginResponse> { throw new AuthMigrationError(); }

  // ── Core request ────────────────────────────────────────────────────────────

  async request<T>(
    method: string,
    path: string,
    body?: unknown,
    auth = true,
    extraHeaders: Record<string,string> = {},
  ): Promise<T> {
    if(path==="/api/v1/auth/login")throw new AuthMigrationError();
    if(auth&&!this.token&&!this.apiKey)throw new AuthConfigurationError();

    const url = this.baseURL + path;
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json",
      ...extraHeaders,
    };
    if(auth&&this.apiKey)headers["X-API-Key"]=this.apiKey;
    else if (auth && this.token) {
      headers["Authorization"] = `Bearer ${this.token}`;
    }

    let res: Response;
    try { res = await this.fetchImpl(url, {
      method,
      headers,
      redirect: "manual",
      credentials: "omit",
      cache: "no-store",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }); } catch { throw new ClavexError(0,undefined,"management_transport_error"); }

    if (res.status === 204) return undefined as unknown as T;

    let resBody: unknown;
    const ct = res.headers.get("content-type") ?? "";
    if (ct.includes("application/json")) {
      resBody = await res.json();
    } else {
      resBody = await res.text();
    }

    if (!res.ok) {
      const redact=(value:string)=>[this.token,this.apiKey].reduce<string>((s,k)=>k?s.split(k).join("[REDACTED]"):s,value);
      if(resBody!==undefined) { try{resBody=JSON.parse(redact(JSON.stringify(resBody)));}catch{resBody="request rejected";} }
      const msg =
        typeof resBody === "object" &&
        resBody !== null &&
        "error" in resBody
          ? String((resBody as Record<string, unknown>)["error"])
          : `HTTP ${res.status}`;
      throw new ClavexError(res.status, resBody, msg);
    }

    return resBody as T;
  }

  get<T>(path: string): Promise<T> {
    return this.request<T>("GET", path);
  }

  post<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>("POST", path, body);
  }

  put<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>("PUT", path, body);
  }

  patch<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>("PATCH", path, body);
  }

  delete(path: string, body?: unknown): Promise<void> {
    return this.request<void>("DELETE", path, body);
  }

  // ── Path helpers ─────────────────────────────────────────────────────────────

  orgPath(orgID: string, suffix: string): string {
    return `/api/v1/organizations/${orgID}${suffix}`;
  }
}
