import { createContext, useContext, useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { api, setCsrf } from "../api/client";
const Context = createContext(null);
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(null);
  async function restore() {
    setLoading(true);
    setError(null);
    try {
      const r = await api("/auth/me");
      setUser(r.data.user);
      const csrf = await api("/auth/csrf");
      setCsrf(csrf.data.csrfToken);
    } catch (e) {
      setUser(null);
      if (e.status !== 401) setError(e);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    restore();
    const expired = () => {
      setUser(null);
      setCsrf(null);
    };
    window.addEventListener("pharmflow:unauthorized", expired);
    return () => window.removeEventListener("pharmflow:unauthorized", expired);
  }, []);
  useEffect(() => {
    if (!user) return;
    let last = 0;
    const activity = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < 60000)
        return;
      last = Date.now();
      api("/auth/activity", { method: "POST", body: {} }).catch(() => {});
    };
    window.addEventListener("pointerdown", activity);
    window.addEventListener("keydown", activity);
    return () => {
      window.removeEventListener("pointerdown", activity);
      window.removeEventListener("keydown", activity);
    };
  }, [user]);
  async function login(input) {
    const r = await api("/auth/login", { method: "POST", body: input });
    setCsrf(r.data.csrfToken);
    setUser(r.data.user);
  }
  async function logout() {
    await api("/auth/logout", { method: "POST", body: {} });
    setCsrf(null);
    setUser(null);
  }
  return (
    <Context.Provider value={{ user, loading, error, restore, login, logout }}>
      {children}
    </Context.Provider>
  );
}
export const useAuth = () => useContext(Context);
export function Protected({ roles, children }) {
  const { user, loading, error, restore } = useAuth(),
    location = useLocation();
  if (loading)
    return (
      <div className="p-5" role="status">
        Restoring your session…
      </div>
    );
  if (error)
    return (
      <div className="p-5">
        <p role="alert">{error.message}</p>
        <button className="btn btn-primary" onClick={restore}>
          Retry connection
        </button>
      </div>
    );
  if (!user)
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (roles && !roles.includes(user.role))
    return <Navigate to="/forbidden" replace />;
  return children;
}
