import React, { createContext, useContext, useEffect, useMemo, useState } from "react";

import { getStoredJson, setStoredJson, storageKeys } from "../lib/storage";

export interface SavedTrip {
  pnr: string;
  lastName: string;
}

interface TripsContextValue {
  trips: SavedTrip[];
  addTrip: (trip: SavedTrip) => Promise<void>;
  removeTrip: (pnr: string) => Promise<void>;
}

const TripsContext = createContext<TripsContextValue | null>(null);

export function TripsProvider({ children }: { children: React.ReactNode }) {
  const [trips, setTrips] = useState<SavedTrip[]>([]);

  useEffect(() => {
    void (async () => {
      const saved = await getStoredJson<SavedTrip[]>(storageKeys.trips);
      setTrips(saved ?? []);
    })();
  }, []);

  const value = useMemo<TripsContextValue>(
    () => ({
      trips,
      async addTrip(trip) {
        const next = [trip, ...trips.filter((item) => item.pnr !== trip.pnr)];
        setTrips(next);
        await setStoredJson(storageKeys.trips, next);
      },
      async removeTrip(pnr) {
        const next = trips.filter((item) => item.pnr !== pnr);
        setTrips(next);
        await setStoredJson(storageKeys.trips, next);
      },
    }),
    [trips],
  );

  return <TripsContext.Provider value={value}>{children}</TripsContext.Provider>;
}

export function useTrips() {
  const ctx = useContext(TripsContext);
  if (!ctx) {
    throw new Error("useTrips must be used within TripsProvider");
  }
  return ctx;
}
