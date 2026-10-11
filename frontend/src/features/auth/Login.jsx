import { useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../../auth/Auth";
import { ErrorBanner, Field } from "../../components/common/UI";
export function Login() {
  const { login, user, loading } = useAuth(),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [error, setError] = useState(null),
    [busy, setBusy] = useState(false);
  if (loading)
    return (
      <p className="p-5" role="status">
        Restoring your session…
      </p>
    );
  if (user)
    return (
      <Navigate
        to={user.role === "BILLING_CASHIER" ? "/sales/new" : "/dashboard"}
        replace
      />
    );
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login({ email, password });
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="login-page">
      <section className="login-intro">
        <div className="brand-mark">P+</div>
        <p className="eyebrow">PHARMFLOW</p>
        <h1>
          Clarity in every batch.
          <br />
          Confidence in every sale.
        </h1>
        <p>
          Manage medicine inventory, stay ahead of expiry dates and dispense
          with first-expiry-first-out guidance.
        </p>
        <div className="login-pills">
          <span>Inventory</span>
          <span>Expiry monitoring</span>
          <span>FEFO sales</span>
        </div>
      </section>
      <section className="login-panel">
        <form onSubmit={submit}>
          <p className="eyebrow text-primary">YOUR PHARMACY WORKSPACE</p>
          <h2>Welcome back</h2>
          <p className="text-secondary mb-4">
            Sign in with your staff account.
          </p>
          <ErrorBanner error={error} />
          <Field
            label="Email address"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Field
            label="Password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button className="btn btn-primary w-100 py-2" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
          </button>
          <p className="small text-secondary mt-4">
            Accounts are provided by your pharmacy operator.
          </p>
        </form>
      </section>
    </div>
  );
}
