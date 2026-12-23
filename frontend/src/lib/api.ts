import type {
  BulkLookupResponse,
  ErrorResponse,
  FullIntelResponse,
  HealthResponse,
  NormalizedIpData,
} from "@/types/ip";

const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"
).replace(/\/+$/, "");

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code = "API_ERROR") {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...init?.headers,
      },
      cache: "no-store",
    });
  } catch {
    throw new ApiError(
      `Unable to reach backend API at ${API_BASE_URL}. Confirm the FastAPI server is running.`,
      0,
      "NETWORK_ERROR"
    );
  }

  if (!response.ok) {
    let message = `Request failed with status ${response.status}.`;
    let code = "HTTP_ERROR";
    try {
      const errorBody = (await response.json()) as Partial<ErrorResponse>;
      if (errorBody.detail) {
        message = errorBody.detail;
      }
      if (errorBody.code) {
        code = errorBody.code;
      }
    } catch {
      // Keep default HTTP message if response body is not JSON.
    }
    throw new ApiError(message, response.status, code);
  }

  return (await response.json()) as T;
}

export function getHealth(): Promise<HealthResponse> {
  return request<HealthResponse>("/api/health");
}

export function lookupIp(target: string): Promise<NormalizedIpData> {
  const params = new URLSearchParams({ target });
  return request<NormalizedIpData>(`/api/lookup?${params.toString()}`);
}

export function fetchIntel(target: string): Promise<FullIntelResponse> {
  const params = new URLSearchParams({ target });
  return request<FullIntelResponse>(`/api/intel?${params.toString()}`);
}

export function getMyIp(): Promise<NormalizedIpData> {
  return request<NormalizedIpData>("/api/my-ip");
}

export function bulkLookup(targets: string[]): Promise<BulkLookupResponse> {
  return request<BulkLookupResponse>("/api/bulk", {
    method: "POST",
    body: JSON.stringify({ targets }),
  });
}
