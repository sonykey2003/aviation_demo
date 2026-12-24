import { useEffect, useState } from "react";
import { getDeals } from "../api/endpoints";
import type { DealsResponse } from "../api/types";
import { AdvisoriesStrip, AppDownloadBand, CabinsSection, DealsSection, ExploreDestinations, Hero, StraitsMilesBand } from "../components/home/Sections";
import { BookingWidget } from "../components/home/BookingWidget";

export function HomePage() {
  const [deals, setDeals] = useState<DealsResponse["deals"]>([]);
  const [loadingDeals, setLoadingDeals] = useState(true);

  useEffect(() => {
    setLoadingDeals(true);
    void getDeals("SIN", 8)
      .then((response) => {
        setDeals(response.deals);
      })
      .catch(() => {
        setDeals([]);
        console.warn("Deals section hidden because live deals are unavailable.");
      })
      .finally(() => setLoadingDeals(false));
  }, []);

  return (
    <>
      <Hero />
      <div className="container">
        <BookingWidget />
      </div>
      <DealsSection deals={deals} loading={loadingDeals} />
      <ExploreDestinations />
      <StraitsMilesBand />
      <CabinsSection />
      <AdvisoriesStrip />
      <AppDownloadBand />
    </>
  );
}
