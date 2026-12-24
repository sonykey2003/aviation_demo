import { useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router";
import { getRuntimeConfig } from "./config/runtimeConfig";
import { Layout } from "./components/layout/Layout";
import { OpsLayout } from "./components/layout/OpsLayout";
import { useAuth } from "./state/AuthContext";
import { HomePage } from "./pages/HomePage";
import { SearchResultsPage } from "./pages/SearchResultsPage";
import { PassengerDetailsPage } from "./pages/PassengerDetailsPage";
import { PaymentPage } from "./pages/PaymentPage";
import { ConfirmationPage } from "./pages/ConfirmationPage";
import { ManageBookingPage } from "./pages/ManageBookingPage";
import { CheckInPage } from "./pages/CheckInPage";
import { SeatSelectionPage } from "./pages/SeatSelectionPage";
import { BoardingPassPage } from "./pages/BoardingPassPage";
import { FlightStatusPage } from "./pages/FlightStatusPage";
import { StraitsMilesPage } from "./pages/StraitsMilesPage";
import { LoginPage } from "./pages/LoginPage";
import { DashboardPage } from "./pages/DashboardPage";
import { DealsPage, DestinationsPage, ExperiencePage, NotFoundPage, TravelInfoPage } from "./pages/StaticPages";
import { ChaosLabPage } from "./ops/chaos/ChaosLabPage";
import { recordRouteChange } from "./telemetry";

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { member } = useAuth();
  const location = useLocation();
  if (!member) {
    return <Navigate to={`/straitsmiles/login?returnTo=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  }
  return <>{children}</>;
}

function RouteTelemetry() {
  const location = useLocation();
  useEffect(() => {
    recordRouteChange(location.pathname);
  }, [location.pathname]);
  return null;
}

export default function App() {
  const config = getRuntimeConfig();
  return (
    <>
      <RouteTelemetry />
      <Routes>
        <Route path="/ops/chaos" element={config.chaosLabEnabled ? <OpsLayout><ChaosLabPage /></OpsLayout> : <NotFoundPage />} />
        <Route path="/" element={<Layout><HomePage /></Layout>} />
        <Route path="/booking/search" element={<Layout><SearchResultsPage /></Layout>} />
        <Route path="/booking/passengers" element={<Layout><PassengerDetailsPage /></Layout>} />
        <Route path="/booking/payment" element={<Layout><PaymentPage /></Layout>} />
        <Route path="/booking/confirmation/:pnr" element={<Layout><ConfirmationPage /></Layout>} />
        <Route path="/manage" element={<Layout><ManageBookingPage /></Layout>} />
        <Route path="/manage/:pnr" element={<Layout><ManageBookingPage /></Layout>} />
        <Route path="/checkin" element={<Layout><CheckInPage /></Layout>} />
        <Route path="/checkin/:pnr/seats" element={<Layout><SeatSelectionPage /></Layout>} />
        <Route path="/checkin/:pnr/boarding-pass" element={<Layout><BoardingPassPage /></Layout>} />
        <Route path="/flight-status" element={<Layout><FlightStatusPage /></Layout>} />
        <Route path="/straitsmiles" element={<Layout><StraitsMilesPage /></Layout>} />
        <Route path="/straitsmiles/login" element={<Layout><LoginPage /></Layout>} />
        <Route
          path="/straitsmiles/dashboard"
          element={
            <Layout>
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            </Layout>
          }
        />
        <Route path="/deals" element={<Layout><DealsPage /></Layout>} />
        <Route path="/destinations" element={<Layout><DestinationsPage /></Layout>} />
        <Route path="/experience" element={<Layout><ExperiencePage /></Layout>} />
        <Route path="/travel-info" element={<Layout><TravelInfoPage /></Layout>} />
        <Route path="*" element={<Layout><NotFoundPage /></Layout>} />
      </Routes>
    </>
  );
}
