import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../../auth/Auth";
import { useResource, useDebounced } from "../../hooks/useResource";
import { api, invalidate } from "../../api/client";
import {
  Badge,
  ErrorBanner,
  Field,
  PageTitle,
  Pagination,
  Resource,
  Table,
  fieldErrors,
  money,
} from "../../components/common/UI";
export const inventoryColumns = [
  { key: "code", label: "Code" },
  {
    key: "name",
    label: "Medicine",
    render: (r) => (
      <Link to={`/medicines/${r.id}`}>
        {r.name}
        <small className="d-block text-secondary">
          {r.strength} · {r.dosageForm}
        </small>
      </Link>
    ),
  },
  { key: "physicalQuantity", label: "Physical" },
  { key: "availableQuantity", label: "Available" },
  { key: "stockUnit", label: "Unit" },
  { key: "reorderLevel", label: "Reorder at" },
  {
    key: "stockStatus",
    label: "Status",
    render: (r) => <Badge status={r.stockStatus} />,
  },
];
export function Medicines() {
  const { user } = useAuth(),
    [search, setSearch] = useState(""),
    [category, setCategory] = useState(""),
    [stock, setStock] = useState(""),
    [sort, setSort] = useState("name"),
    [page, setPage] = useState(1),
    term = useDebounced(search),
    cat = useDebounced(category),
    cashier = user.role === "BILLING_CASHIER";
  const params = new URLSearchParams({
    search: term,
    page,
    sort,
    ...(cat ? { category: cat } : {}),
    ...(stock ? { stock } : {}),
  });
  const resource = useResource(`/medicines?${params}`);
  const columns = [
    ...inventoryColumns.filter(
      (c) =>
        !cashier ||
        !["physicalQuantity", "reorderLevel", "stockStatus"].includes(c.key),
    ),
    {
      key: "sellingPrice",
      label: "Unit price",
      render: (r) => money(r.sellingPrice),
    },
  ];
  return (
    <>
      <PageTitle
        title="Medicines"
        description="Your medicine catalogue and current availability."
      >
        {user.role === "STOCK_MANAGER" && (
          <Link className="btn btn-primary" to="/medicines/new">
            + Add medicine
          </Link>
        )}
      </PageTitle>
      <section className="panel">
        <div className="filter-bar">
          <Field
            label="Search medicines"
            placeholder="Code, name or generic name"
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
            label="Stock condition"
            value={stock}
            onChange={(e) => {
              setStock(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All stock</option>
            <option value="LOW_STOCK">Low stock (including zero)</option>
            <option value="OUT_OF_STOCK">Out of stock</option>
            <option value="IN_STOCK">In stock</option>
          </Field>
          <Field
            label="Sort by"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
          >
            <option value="name">Name</option>
            <option value="code">Code</option>
            <option value="availableQuantity">Available quantity</option>
          </Field>
        </div>
        <Resource resource={resource}>
          <Table columns={columns} rows={resource.data} />
          <Pagination meta={resource.meta} page={page} onPage={setPage} />
        </Resource>
      </section>
    </>
  );
}
const defaults = {
  code: "",
  name: "",
  genericName: "",
  category: "",
  dosageForm: "",
  strength: "",
  stockUnit: "",
  sellingPrice: "",
  reorderLevel: 0,
};
const labels = {
  code: "Medicine code",
  name: "Medicine name",
  genericName: "Generic name (optional)",
  category: "Category",
  dosageForm: "Dosage form",
  strength: "Strength",
  stockUnit: "Stock unit",
  sellingPrice: "Selling unit price (LKR)",
  reorderLevel: "Reorder level",
};
function MedicineEditor({ initial, id }) {
  const [form, setForm] = useState({
      ...defaults,
      ...Object.fromEntries(
        Object.keys(defaults).map((k) => [k, initial?.[k] ?? defaults[k]]),
      ),
    }),
    [error, setError] = useState(null),
    [busy, setBusy] = useState(false),
    navigate = useNavigate(),
    errors = fieldErrors(error);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api(id ? `/medicines/${id}` : "/medicines", {
        method: id ? "PATCH" : "POST",
        body: { ...form, reorderLevel: Number(form.reorderLevel) },
      });
      invalidate();
      navigate(`/medicines/${r.data.id}`);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="panel form-panel" onSubmit={submit}>
      <ErrorBanner error={error} />
      <div className="row">
        {Object.entries(labels).map(([key, label]) => (
          <div className="col-md-6" key={key}>
            <Field
              label={label}
              required={key !== "genericName"}
              value={form[key]}
              error={errors[key]}
              type={
                ["sellingPrice", "reorderLevel"].includes(key)
                  ? "number"
                  : "text"
              }
              min={key === "sellingPrice" ? "0.01" : "0"}
              step={key === "sellingPrice" ? "0.01" : "1"}
              onChange={(e) => setForm({ ...form, [key]: e.target.value })}
            />
          </div>
        ))}
      </div>
      <p className="small text-secondary">
        Stock units cannot change once batches or sales exist.
      </p>
      <button className="btn btn-primary" disabled={busy}>
        {busy ? "Saving…" : "Save medicine"}
      </button>{" "}
      <Link
        className="btn btn-outline-secondary"
        to={id ? `/medicines/${id}` : "/medicines"}
      >
        Cancel
      </Link>
    </form>
  );
}
export function MedicineForm() {
  const { id } = useParams(),
    resource = useResource(id ? `/medicines/${id}` : null);
  return (
    <>
      <PageTitle
        title={id ? "Edit medicine" : "Add medicine"}
        description="Keep master data accurate. Quantities are recorded through batch receipts."
      />
      {id ? (
        <Resource resource={resource}>
          {resource.data && (
            <MedicineEditor key={id} id={id} initial={resource.data} />
          )}
        </Resource>
      ) : (
        <MedicineEditor />
      )}
    </>
  );
}
export const batchColumns = [
  { key: "batchNumber", label: "Batch" },
  { key: "receivedDate", label: "Received" },
  { key: "expiryDate", label: "Expiry" },
  { key: "receivedQuantity", label: "Received quantity" },
  { key: "remainingQuantity", label: "Remaining" },
  { key: "daysUntilExpiry", label: "Days to expiry" },
  {
    key: "status",
    label: "Status",
    render: (r) => <Badge status={r.status} />,
  },
];
export function MedicineDetail() {
  const { id } = useParams(),
    { user } = useAuth(),
    [page, setPage] = useState(1),
    resource = useResource(`/medicines/${id}`),
    batches = useResource(
      user.role === "BILLING_CASHIER"
        ? null
        : `/medicines/${id}/batches?page=${page}`,
    );
  return (
    <>
      <PageTitle
        title={resource.data?.name ?? "Medicine detail"}
        description="Availability excludes batches expiring today or earlier."
      >
        {user.role === "STOCK_MANAGER" && (
          <div className="d-flex gap-2">
            <Link
              className="btn btn-outline-primary"
              to={`/medicines/${id}/edit`}
            >
              Edit medicine
            </Link>
            <Link className="btn btn-primary" to={`/medicines/${id}/receive`}>
              Receive batch
            </Link>
          </div>
        )}
      </PageTitle>
      <Resource resource={resource}>
        {resource.data && (
          <section className="panel mb-4">
            <dl className="detail-grid">
              {Object.entries(resource.data)
                .filter(
                  ([k]) =>
                    !["createdAt", "updatedAt", "active", "id"].includes(k),
                )
                .map(([k, v]) => (
                  <div key={k}>
                    <dt>{labels[k] ?? k.replace(/([A-Z])/g, " $1")}</dt>
                    <dd>
                      {k === "sellingPrice" ? money(v) : String(v || "—")}
                    </dd>
                  </div>
                ))}
            </dl>
          </section>
        )}
      </Resource>
      {user.role !== "BILLING_CASHIER" && (
        <section className="panel">
          <h2>Batch inventory</h2>
          <Resource resource={batches}>
            <Table columns={batchColumns} rows={batches.data} />
            <Pagination meta={batches.meta} page={page} onPage={setPage} />
          </Resource>
        </section>
      )}
    </>
  );
}
export function ReceiveBatch() {
  const { id } = useParams(),
    medicine = useResource(`/medicines/${id}`),
    [form, setForm] = useState({
      batchNumber: "",
      receivedDate: "",
      expiryDate: "",
      quantity: "",
    }),
    [error, setError] = useState(null),
    [busy, setBusy] = useState(false),
    navigate = useNavigate(),
    errors = fieldErrors(error);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api(`/medicines/${id}/batches`, {
        method: "POST",
        body: { ...form, quantity: Number(form.quantity) },
      });
      invalidate();
      navigate(`/medicines/${id}`);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageTitle
        title="Receive a batch"
        description={
          medicine.data
            ? `${medicine.data.name} · ${medicine.data.stockUnit}`
            : "Record a new stock receipt"
        }
      />
      <form className="panel form-panel" onSubmit={submit}>
        <ErrorBanner error={error} />
        {[
          ["batchNumber", "Batch number", "text"],
          ["receivedDate", "Received date", "date"],
          ["expiryDate", "Expiry date", "date"],
          ["quantity", "Received quantity", "number"],
        ].map(([key, label, type]) => (
          <Field
            key={key}
            label={label}
            type={type}
            required
            min={type === "number" ? 1 : undefined}
            step={1}
            value={form[key]}
            error={errors[key]}
            onChange={(e) => setForm({ ...form, [key]: e.target.value })}
          />
        ))}
        <p className="small text-secondary">
          Use an exact expiry date. Repeated receipts into an existing batch are
          not supported.
        </p>
        <button className="btn btn-primary" disabled={busy}>
          {busy ? "Receiving…" : "Receive batch"}
        </button>{" "}
        <Link className="btn btn-outline-secondary" to={`/medicines/${id}`}>
          Cancel
        </Link>
      </form>
    </>
  );
}
