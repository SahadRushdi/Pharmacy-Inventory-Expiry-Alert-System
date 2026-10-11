import { useEffect, useState } from "react";
import { api } from "../api/client";
export function useResource(path, { poll = false } = {}) {
  const [state, setState] = useState({
      data: null,
      meta: null,
      loading: true,
      error: null,
    }),
    [version, setVersion] = useState(0);
  useEffect(() => {
    const refresh = () => setVersion((v) => v + 1);
    window.addEventListener("pharmflow:changed", refresh);
    const interval = poll
      ? setInterval(() => {
          if (document.visibilityState === "visible") refresh();
        }, 60000)
      : null;
    return () => {
      window.removeEventListener("pharmflow:changed", refresh);
      clearInterval(interval);
    };
  }, [poll]);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    api(path, { signal: controller.signal })
      .then((r) => setState({ ...r, loading: false, error: null }))
      .catch((error) => {
        if (error.name !== "AbortError")
          setState({ data: null, meta: null, loading: false, error });
      });
    return () => controller.abort();
  }, [path, version]);
  return { ...state, refresh: () => setVersion((v) => v + 1) };
}
export function useDebounced(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}
