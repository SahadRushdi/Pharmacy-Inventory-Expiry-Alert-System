import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useDebounced, useResource } from "../../hooks/useResource";
import { batchColumns } from "../medicines/Medicines";
import {
  Field,
  PageTitle,
  Pagination,
  Resource,
  Table,
  timestamp,
} from "../../components/common/UI";
export function Expiry() {
  const [url] = useSearchParams(),
    [search, setSearch] = useState(""),
    [status, setStatus] = useState(url.get("status") ?? ""),
    [page, setPage] = useState(1),
    term = useDebounced(search),
    resource = useResource(
      `/alerts/expiry?${new URLSearchParams({ search: term, page, ...(status ? { status } : {}) })}`,
      { poll: true },
    );
  return (
    <>
      <PageTitle
        title="Expiry alert centre"
        description="Positive-stock batches needing attention, with the earliest expiry first."
      />
      <section className="panel">
        <div className="filter-bar">
          <Field
            label="Search medicines"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <Field
            label="Expiry status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Near expiry and expired</option>
            <option value="NEAR_EXPIRY">Near expiry</option>
            <option value="EXPIRED">Expired</option>
          </Field>
        </div>
        <Resource resource={resource}>
          <Table
            columns={[{ key: "name", label: "Medicine" }, ...batchColumns]}
            rows={resource.data}
          />
          <Pagination meta={resource.meta} page={page} onPage={setPage} />
          <p className="small text-secondary mt-3">
            Business date: {resource.meta?.businessDate}. Negative days indicate
            overdue batches. Last successful background scan:{" "}
            {resource.meta?.lastSuccessfulScan
              ? timestamp(resource.meta.lastSuccessfulScan)
              : "Not yet available"}
            .
          </p>
        </Resource>
      </section>
    </>
  );
}
