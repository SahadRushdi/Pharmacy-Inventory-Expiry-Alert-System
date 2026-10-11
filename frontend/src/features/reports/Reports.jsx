import { useState } from "react";
import { useDebounced, useResource } from "../../hooks/useResource";
import { downloadCsv } from "../../api/client";
import { batchColumns, inventoryColumns } from "../medicines/Medicines";
import {
  ErrorBanner,
  Field,
  PageTitle,
  Pagination,
  Resource,
  Table,
  timestamp,
} from "../../components/common/UI";
export function Reports() {
  const [type, setType] = useState("inventory"),
    [search, setSearch] = useState(""),
    [category, setCategory] = useState(""),
    [status, setStatus] = useState(""),
    [page, setPage] = useState(1),
    [error, setError] = useState(null),
    [busy, setBusy] = useState(false),
    term = useDebounced(search),
    cat = useDebounced(category),
    params = new URLSearchParams({
      search: term,
      page,
      ...(cat ? { category: cat } : {}),
      ...(status ? { [type === "expiry" ? "status" : "stock"]: status } : {}),
    }),
    path = `/reports/${type}?${params}`,
    resource = useResource(path);
  async function exportCsv() {
    setBusy(true);
    setError(null);
    try {
      await downloadCsv(`${path}&format=csv`);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageTitle
        title="Inventory reports"
        description="Review current inventory and export all matching results."
      >
        <button
          className="btn btn-primary no-print"
          disabled={busy || resource.loading || !!resource.error}
          onClick={exportCsv}
        >
          {busy ? "Exporting…" : "Download CSV"}
        </button>
      </PageTitle>
      <section className="panel">
        <ErrorBanner error={error} />
        <div className="filter-bar no-print">
          <Field
            label="Report"
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setStatus("");
              setPage(1);
            }}
          >
            <option value="inventory">Inventory</option>
            <option value="expiry">Batch expiry</option>
            <option value="low-stock">Low stock</option>
          </Field>
          <Field
            label="Search medicines"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <Field
            label="Category"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
          />
          <Field
            label="Status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All applicable statuses</option>
            {(type === "expiry"
              ? ["NORMAL", "NEAR_EXPIRY", "EXPIRED", "DEPLETED"]
              : type === "low-stock"
                ? ["LOW_STOCK", "OUT_OF_STOCK"]
                : ["IN_STOCK", "LOW_STOCK", "OUT_OF_STOCK"]
            ).map((s) => (
              <option value={s} key={s}>
                {s.replaceAll("_", " ")}
              </option>
            ))}
          </Field>
        </div>
        <Resource resource={resource}>
          <Table
            rows={resource.data}
            columns={
              type === "expiry"
                ? [{ key: "name", label: "Medicine" }, ...batchColumns]
                : inventoryColumns
            }
          />
          <Pagination meta={resource.meta} page={page} onPage={setPage} />
          {resource.meta && (
            <p className="small text-secondary mt-3">
              Generated {timestamp(resource.meta.generatedAt)} ·{" "}
              {resource.meta.timezone}. CSV includes all matching results, up to
              50,000 rows. Current search: {term || "All medicines"}; category:{" "}
              {cat || "All"}; status: {status || "All applicable"}.
            </p>
          )}
        </Resource>
      </section>
    </>
  );
}
