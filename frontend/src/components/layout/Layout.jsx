import { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../../auth/Auth";
import { ErrorBanner } from "../common/UI";
export function Layout() {
  const { user, logout } = useAuth(),
    [open, setOpen] = useState(false),
    [error, setError] = useState(null),
    [busy, setBusy] = useState(false);
  const manager = user.role !== "BILLING_CASHIER";
  async function signout() {
    setBusy(true);
    setError(null);
    try {
      await logout();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  const links = [
    ...(manager
      ? [["/dashboard", "Overview"]]
      : [["/sales/new", "Record a sale"]]),
    ["/medicines", "Medicines"],
    ...(manager
      ? [
          ["/inventory", "Inventory"],
          ["/alerts/expiry", "Expiry alerts"],
          ["/alerts/low-stock", "Low stock"],
        ]
      : []),
    ["/sales", "Sale history"],
    ...(manager ? [["/reports", "Reports"]] : []),
  ];
  return (
    <div className="app-shell">
      <aside id="mobile-navigation" className={`sidebar ${open ? "is-open" : ""}`}>
        <div className="brand">
          <span className="brand-mark">
            P<span>+</span>
          </span>
          <div>
            PharmFlow<small>INVENTORY & EXPIRY</small>
          </div>
        </div>
        <p className="nav-caption">WORKSPACE</p>
        <nav aria-label="Main navigation">
          {links.map(([url, label]) => (
            <NavLink key={url} to={url} end onClick={() => setOpen(false)}>
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">
          One pharmacy. Clear inventory.
          <br />
          <span>Asia/Colombo · LKR</span>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <button
            className="btn btn-outline-primary menu-button"
            aria-expanded={open}
            aria-controls="mobile-navigation"
            onClick={() => setOpen(!open)}
          >
            Menu
          </button>
          <span className="topbar-label">Pharmacy workspace</span>
          <div className="user-info">
            <strong>{user.email}</strong>
            <small>{user.role.replaceAll("_", " ")}</small>
          </div>
          <button
            className="btn btn-outline-secondary btn-sm"
            disabled={busy}
            onClick={signout}
          >
            Log out
          </button>
        </header>
        <main>
          <ErrorBanner error={error} />
          <Outlet />
        </main>
      </div>
    </div>
  );
}
