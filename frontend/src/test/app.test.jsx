import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "../auth/Auth";
import { App } from "../App";
import { money } from '../components/common/UI';
const json = (data, status = 200) => ({
  ok: status < 400,
  status,
  json: async () => data,
});
beforeEach(() => {
  sessionStorage.clear();
  vi.restoreAllMocks();
});
const renderApp = (path = "/") =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  );
describe("staff application", () => {
  it('preserves decimal cents in large amount displays', () => {
    expect(money('9999999999000000.01')).toContain('9,999,999,999,000,000.01');
  });
  it("waits for restoration and routes cashier to sales", async () => {
    let resolve;
    vi.stubGlobal(
      "fetch",
      vi.fn((url) => {
        if (url.endsWith("/auth/me"))
          return new Promise((r) => {
            resolve = r;
          });
        return Promise.resolve(
          json(
            url.includes("csrf")
              ? { data: { csrfToken: "token" } }
              : { data: [], meta: { total: 0, pageSize: 20 } },
          ),
        );
      }),
    );
    renderApp();
    expect(screen.getByText("Restoring your session…")).toBeInTheDocument();
    resolve(
      json({
        data: {
          user: {
            id: "1",
            email: "cashier@example.test",
            role: "BILLING_CASHIER",
          },
        },
      }),
    );
    expect(
      await screen.findByRole("heading", { name: "Record a sale" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Reports" }),
    ).not.toBeInTheDocument();
  });
  it("preserves login input on invalid credentials", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url) =>
        json(
          {
            error: {
              message: url.endsWith("/auth/login")
                ? "Invalid email or password"
                : "Please sign in",
            },
          },
          401,
        ),
      ),
    );
    renderApp("/login");
    await screen.findByRole("heading", { name: "Welcome back" });
    await userEvent.type(
      screen.getByLabelText("Email address"),
      "person@example.test",
    );
    await userEvent.type(screen.getByLabelText("Password"), "invalid");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Invalid email or password",
    );
    expect(screen.getByLabelText("Email address")).toHaveValue(
      "person@example.test",
    );
  });
  it("shows a recoverable backend unavailable state", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    renderApp("/medicines");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Cannot reach PharmFlow",
    );
    expect(
      screen.getByRole("button", { name: "Retry connection" }),
    ).toBeInTheDocument();
  });
  it("blocks management pages for a cashier", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url) =>
        json({
          data: url.endsWith("/auth/me")
            ? {
                user: {
                  id: "1",
                  email: "cashier@example.test",
                  role: "BILLING_CASHIER",
                },
              }
            : { csrfToken: "token" },
        }),
      ),
    );
    renderApp("/reports");
    expect(
      await screen.findByRole("heading", { name: "Access restricted" }),
    ).toBeInTheDocument();
  });
  it("uses original key after an ambiguous sale failure", async () => {
    const calls = [];
    sessionStorage.setItem(
      "pharmflow.pendingSale",
      JSON.stringify({
        userId: "1",
        key: "original-idempotency-key",
        body: { medicineId: "7", quantity: 2 },
      }),
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url, options) => {
        if (url.endsWith("/auth/me"))
          return json({
            data: {
              user: {
                id: "1",
                email: "cashier@example.test",
                role: "BILLING_CASHIER",
              },
            },
          });
        if (url.endsWith("/auth/csrf"))
          return json({ data: { csrfToken: "csrf" } });
        if (url.endsWith("/sales")) {
          calls.push(options);
          throw new TypeError("Connection lost");
        }
        return json({ data: [], meta: { total: 0, pageSize: 20 } });
      }),
    );
    renderApp("/sales/new");
    await userEvent.click(
      await screen.findByRole("button", { name: "Retry sale confirmation" }),
    );
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].headers["Idempotency-Key"]).toBe(
      "original-idempotency-key",
    );
    expect(
      JSON.parse(sessionStorage.getItem("pharmflow.pendingSale")).key,
    ).toBe("original-idempotency-key");
  });
});
