# Frontend

React 19, JavaScript, Vite and Bootstrap 5. Run `npm ci`, copy `.env.example` to `.env`, then `npm run dev`. Open http://localhost:5173 with the backend running on port 5000. Vite proxies `/api` to the backend. The only frontend setting is public `VITE_API_BASE_URL=/api`.

Commands: `npm run lint`, `npm test`, `npm run build`, `npm run preview`, `npm run test:e2e`. Production builds go to `dist/`; Express can serve them through SERVE_FRONTEND. Vite preview alone does not provide a backend or represent production deployment.

AuthProvider restores the session before protected routing and keeps the CSRF token in memory. The browser never reads the authentication cookie. The API client includes credentials and handles connection failures and expired sessions. Input events send at most one activity request per minute; background reads do not extend sessions.

Staff screens obtain all operational data from the API. Search is debounced and superseded requests are aborted. Polling runs every 60 seconds only while the document is visible; each resource refreshes after local mutations. Forms preserve input on failure and show server validation errors. Navigation, selects and confirmations use React state and native accessible elements, without Bootstrap DOM plugins.

A pending sale stores only its cashier ID, medicine ID, quantity and idempotency key in session storage. A lost response retains that request for retry, including after reload. A key is cleared only on success or a definitive rejection. A conflict retains the pending request for operator investigation rather than silently creating a second sale. Another account cannot recover the pending sale because it is keyed to the signed-in cashier. All sale amounts and allocations are authoritative backend results.

## Browser tests

Install a browser using `node node_modules/@playwright/test/cli.js install chromium`. Run against isolated test servers and accounts manager@e2e.example.test, pharmacist@e2e.example.test and cashier@e2e.example.test; provide their generated password through E2E_PASSWORD. An optional E2E_BASE_URL overrides localhost:5173. Do not target live inventory. The backend's `scripts/verify-local.js` can create a disposable local MySQL instance, provision randomized accounts, run both servers and execute the browser suite. See the backend verification document.
