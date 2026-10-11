export const base = import.meta.env.VITE_API_BASE_URL || "/api";
let csrfToken = null;
export const setCsrf = (value) => {
  csrfToken = value;
};
export class ApiError extends Error {
  constructor(message, status, details, code) {
    super(message);
    Object.assign(this, { status, details, code });
  }
}
export async function api(
  path,
  { method = "GET", body, headers = {}, signal, download = false } = {},
) {
  const mutation = !["GET", "HEAD"].includes(method);
  if (mutation && path !== "/auth/login" && !csrfToken) {
    const response = await api("/auth/csrf");
    csrfToken = response.data.csrfToken;
  }
  let response;
  try {
    response = await fetch(`${base}${path}`, {
      method,
      credentials: "include",
      signal,
      headers: {
        ...(mutation
          ? {
              "Content-Type": "application/json",
              "X-CSRF-Token": csrfToken ?? "",
            }
          : {}),
        ...headers,
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new ApiError(
      "Cannot reach PharmFlow. Check that the backend is running and try again.",
      0,
    );
  }
  if (!response.ok) {
    let payload;
    try {
      payload = await response.json();
    } catch {
      payload = {};
    }
    if (response.status === 401 && path !== "/auth/login") {
      setCsrf(null);
      window.dispatchEvent(new Event("pharmflow:unauthorized"));
    }
    throw new ApiError(
      payload.error?.message ?? `Request failed (${response.status})`,
      response.status,
      payload.error?.details,
      payload.error?.code,
    );
  }
  return download ? response.blob() : response.json();
}
export function invalidate() {
  window.dispatchEvent(new Event("pharmflow:changed"));
}
export async function downloadCsv(path) {
  const blob = await api(path, { download: true });
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = `pharmflow-report-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
