import { Navigate, Route, Routes, Link } from "react-router-dom";
import { Protected, useAuth } from "./auth/Auth";
import { Layout } from "./components/layout/Layout";
import { Login } from "./features/auth/Login";
import { Dashboard } from "./features/dashboard/Dashboard";
import {
  Medicines,
  MedicineForm,
  MedicineDetail,
  ReceiveBatch,
} from "./features/medicines/Medicines";
import { Inventory } from "./features/inventory/Inventory";
import { Expiry } from "./features/alerts/Expiry";
import { NewSale, SaleHistory, SaleDetail } from "./features/sales/Sales";
import { Reports } from "./features/reports/Reports";
const management = ["PHARMACIST", "STOCK_MANAGER"];
const guard = (element, roles) => (
  <Protected roles={roles}>{element}</Protected>
);
function Home() {
  const { user } = useAuth();
  return (
    <Navigate
      to={user.role === "BILLING_CASHIER" ? "/sales/new" : "/dashboard"}
      replace
    />
  );
}
export function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={guard(<Layout />)}>
        <Route index element={<Home />} />
        <Route path="dashboard" element={guard(<Dashboard />, management)} />
        <Route path="medicines" element={<Medicines />} />
        <Route
          path="medicines/new"
          element={guard(<MedicineForm />, ["STOCK_MANAGER"])}
        />
        <Route path="medicines/:id" element={<MedicineDetail />} />
        <Route
          path="medicines/:id/edit"
          element={guard(<MedicineForm />, ["STOCK_MANAGER"])}
        />
        <Route
          path="medicines/:id/receive"
          element={guard(<ReceiveBatch />, ["STOCK_MANAGER"])}
        />
        <Route path="inventory" element={guard(<Inventory />, management)} />
        <Route path="alerts/expiry" element={guard(<Expiry />, management)} />
        <Route
          path="alerts/low-stock"
          element={guard(<Inventory lowStock />, management)}
        />
        <Route
          path="sales/new"
          element={guard(<NewSale />, ["BILLING_CASHIER"])}
        />
        <Route path="sales" element={<SaleHistory />} />
        <Route path="sales/:id" element={<SaleDetail />} />
        <Route path="reports" element={guard(<Reports />, management)} />
        <Route
          path="forbidden"
          element={
            <section className="panel">
              <h1>Access restricted</h1>
              <p>Your role does not have permission to view this page.</p>
              <Link to="/">Return to your workspace</Link>
            </section>
          }
        />
        <Route
          path="*"
          element={
            <section className="panel">
              <h1>Page not found</h1>
              <Link to="/">Return to your workspace</Link>
            </section>
          }
        />
      </Route>
    </Routes>
  );
}
