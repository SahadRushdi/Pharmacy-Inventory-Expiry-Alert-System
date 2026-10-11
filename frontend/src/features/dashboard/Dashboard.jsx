import { Link } from "react-router-dom";
import { useResource } from "../../hooks/useResource";
import { Badge, PageTitle, Resource, Table } from "../../components/common/UI";
export function Dashboard() {
  const resource = useResource("/dashboard", { poll: true }),
    data = resource.data;
  return (
    <>
      <PageTitle
        title="Inventory overview"
        description="A clear view of your pharmacy, from stock levels to expiry dates."
      />
      <Resource resource={resource}>
        {data && (
          <>
            <div className="metric-grid">
              {[
                ["Medicines", data.medicineCount, "/medicines"],
                ["Physical quantity", data.physicalQuantity, "/inventory"],
                ["Available quantity", data.availableQuantity, "/inventory"],
                [
                  "Low-stock medicines",
                  data.lowStockCount,
                  "/alerts/low-stock",
                ],
                [
                  "Out-of-stock medicines",
                  data.outOfStockCount,
                  "/alerts/low-stock?stock=OUT_OF_STOCK",
                ],
                [
                  "Near-expiry batches",
                  data.nearExpiryBatchCount,
                  "/alerts/expiry?status=NEAR_EXPIRY",
                ],
                [
                  "Expired batches",
                  data.expiredBatchCount,
                  "/alerts/expiry?status=EXPIRED",
                ],
              ].map(([label, value, url]) => (
                <Link className="metric-card" key={label} to={url}>
                  <span>{label}</span>
                  <strong>{value.toLocaleString()}</strong>
                  <small>View details ↗</small>
                </Link>
              ))}
            </div>
            <p className="small text-secondary my-3">
              Quantities aggregate different stock units; they are not monetary
              values. Low-stock counts include out-of-stock medicines. Business
              date: {data.businessDate}.
            </p>
            <div className="row g-4">
              <section className="col-xl-6">
                <div className="panel h-100">
                  <div className="section-heading">
                    <h2>Replenishment needed</h2>
                    <Link to="/alerts/low-stock">View all</Link>
                  </div>
                  <Table
                    rows={data.replenishment}
                    columns={[
                      {
                        key: "name",
                        label: "Medicine",
                        render: (r) => (
                          <Link to={`/medicines/${r.id}`}>{r.name}</Link>
                        ),
                      },
                      { key: "availableQuantity", label: "Available" },
                      { key: "reorderLevel", label: "Reorder at" },
                      {
                        key: "stockStatus",
                        label: "Status",
                        render: (r) => <Badge status={r.stockStatus} />,
                      },
                    ]}
                    empty="No medicines currently need replenishment."
                  />
                </div>
              </section>
              <section className="col-xl-6">
                <div className="panel h-100">
                  <div className="section-heading">
                    <h2>Expiry attention</h2>
                    <Link to="/alerts/expiry">View all</Link>
                  </div>
                  <Table
                    rows={data.expiry}
                    columns={[
                      { key: "name", label: "Medicine" },
                      { key: "batchNumber", label: "Batch" },
                      { key: "expiryDate", label: "Expiry" },
                      {
                        key: "status",
                        label: "Status",
                        render: (r) => <Badge status={r.status} />,
                      },
                    ]}
                    empty="No expiry alerts at the moment."
                  />
                </div>
              </section>
            </div>
          </>
        )}
      </Resource>
    </>
  );
}
