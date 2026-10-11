import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useDebounced, useResource } from "../../hooks/useResource";
import { inventoryColumns } from "../medicines/Medicines";
import {
  Field,
  PageTitle,
  Pagination,
  Resource,
  Table,
} from "../../components/common/UI";
export function Inventory({ lowStock = false }) {
  const [url] = useSearchParams(),
    [search, setSearch] = useState(""),
    [stock, setStock] = useState(url.get("stock") ?? ""),
    [page, setPage] = useState(1),
    term = useDebounced(search),
    resource = useResource(
      `${lowStock ? "/alerts/low-stock" : "/inventory"}?${new URLSearchParams({ search: term, page, ...(stock ? { stock } : {}) })}`,
      { poll: true },
    );
  return (
    <>
      <PageTitle
        title={lowStock ? "Low-stock monitoring" : "Inventory"}
        description={
          lowStock
            ? "Available stock at or below the reorder level, including zero."
            : "Physical stock includes expired batches. Available stock can be dispensed."
        }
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
            label="Stock status"
            value={stock}
            onChange={(e) => {
              setStock(e.target.value);
              setPage(1);
            }}
          >
            <option value="">
              {lowStock ? "All replenishment needs" : "All stock"}
            </option>
            <option value="LOW_STOCK">Low stock, including zero</option>
            <option value="OUT_OF_STOCK">Out of stock</option>
            {!lowStock && <option value="IN_STOCK">In stock</option>}
          </Field>
        </div>
        <Resource resource={resource}>
          <Table columns={inventoryColumns} rows={resource.data} />
          <Pagination meta={resource.meta} page={page} onPage={setPage} />
        </Resource>
      </section>
    </>
  );
}
