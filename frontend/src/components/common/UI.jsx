import { useId } from "react";
export const money = (value) => {
  const [whole, fraction = '00'] = String(value).split('.');
  return new Intl.NumberFormat('en-LK', {style:'currency',currency:'LKR'})
    .formatToParts(BigInt(whole))
    .map(part => part.type === 'fraction' ? fraction.padEnd(2,'0') : part.value).join('');
};
export const timestamp = (value) =>
  new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Colombo",
  }).format(new Date(value));
export function ErrorBanner({ error }) {
  return error ? (
    <div className="alert alert-danger" role="alert">
      {error.message}
      {error.status === 403 && (
        <span>
          {" "}
          You may need to refresh or sign in with an authorized account.
        </span>
      )}
    </div>
  ) : null;
}
export function Field({ label, error, children, ...props }) {
  const id = useId();
  return (
    <div className="mb-3">
      <label className="form-label" htmlFor={id}>
        {label}
      </label>
      {children ? (
        <select
          id={id}
          className={`form-select ${error ? "is-invalid" : ""}`}
          aria-describedby={error ? `${id}-error` : undefined}
          {...props}
        >
          {children}
        </select>
      ) : (
        <input
          id={id}
          className={`form-control ${error ? "is-invalid" : ""}`}
          aria-describedby={error ? `${id}-error` : undefined}
          {...props}
        />
      )}{" "}
      {error && (
        <div id={`${id}-error`} className="invalid-feedback">
          {error}
        </div>
      )}
    </div>
  );
}
export const fieldErrors = (error) =>
  Object.fromEntries((error?.details ?? []).map((d) => [d.field, d.message]));
export function Badge({ status }) {
  const colour =
    {
      IN_STOCK: "success",
      NORMAL: "success",
      NEAR_EXPIRY: "warning",
      LOW_STOCK: "warning",
      OUT_OF_STOCK: "danger",
      EXPIRED: "danger",
      DEPLETED: "secondary",
    }[status] ?? "secondary";
  return (
    <span className={`badge text-bg-${colour}`}>
      {status?.replaceAll("_", " ")}
    </span>
  );
}
export function Table({ columns, rows, empty = "No matching records." }) {
  if (!rows?.length) return <div className="empty-state">{empty}</div>;
  return (
    <div className="table-responsive">
      <table className="table align-middle">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.id ?? r.batchId ?? i}>
              {columns.map((c) => (
                <td key={c.key}>
                  {c.render ? c.render(r) : String(r[c.key] ?? "—")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Pagination({ meta, page, onPage }) {
  if (!meta) return null;
  const pages = Math.max(1, Math.ceil(meta.total / meta.pageSize));
  return (
    <nav
      aria-label="Table pagination"
      className="d-flex align-items-center justify-content-between gap-3 mt-3"
    >
      <span className="text-secondary">
        {meta.total} records · Page {page} of {pages}
      </span>
      <div className="btn-group">
        <button
          className="btn btn-outline-primary"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
        >
          Previous
        </button>
        <button
          className="btn btn-outline-primary"
          disabled={page >= pages}
          onClick={() => onPage(page + 1)}
        >
          Next
        </button>
      </div>
    </nav>
  );
}
export function Resource({ resource, children }) {
  return (
    <>
      <ErrorBanner error={resource.error} />
      {resource.loading ? (
        <div className="py-4" role="status">
          Loading…
        </div>
      ) : !resource.error ? (
        children
      ) : null}
    </>
  );
}
export function PageTitle({ title, description, children }) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        {description && <p className="text-secondary mb-0">{description}</p>}
      </div>
      {children}
    </div>
  );
}
