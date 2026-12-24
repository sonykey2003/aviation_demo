import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Cabin, FareFamily, PaxType } from "../api/types";
import { getBookingDraft, setBookingDraft } from "../lib/storage";

export interface SearchDraft {
  trip: "oneway" | "return";
  from: string;
  to: string;
  depart: string;
  returnDate: string;
  cabin: Cabin;
  adults: number;
  children: number;
  infants: number;
  redeem: boolean;
}

export interface DraftSelection {
  flightNo: string;
  date: string;
  fareFamily: FareFamily;
  price: number;
  milesRequired: number | null;
}

export interface PassengerDraft {
  type: PaxType;
  title: "MR" | "MS" | "MRS" | "MSTR" | "MISS" | "DR";
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  memberId: string;
}

interface PersistedDraft {
  search: SearchDraft | null;
  outbound: DraftSelection | null;
  inbound: DraftSelection | null;
  passengers: PassengerDraft[];
  contact: { email: string; phone: string };
}

interface BookingDraftState extends PersistedDraft {
  setSearch: (value: SearchDraft) => void;
  setOutbound: (value: DraftSelection | null) => void;
  setInbound: (value: DraftSelection | null) => void;
  setPassengers: (value: PassengerDraft[]) => void;
  setContact: (value: { email: string; phone: string }) => void;
  clear: () => void;
}

const BookingDraftContext = createContext<BookingDraftState | null>(null);

const emptyDraft: PersistedDraft = {
  search: null,
  outbound: null,
  inbound: null,
  passengers: [],
  contact: { email: "", phone: "" }
};

export function BookingDraftProvider({ children }: { children: React.ReactNode }) {
  const [draft, setDraft] = useState<PersistedDraft>(() => getBookingDraft<PersistedDraft>() ?? emptyDraft);

  useEffect(() => {
    setBookingDraft(draft as never);
  }, [draft]);

  const setSearch = useCallback((value: SearchDraft) => {
    setDraft((prev) => ({ ...prev, search: value }));
  }, []);

  const setOutbound = useCallback((value: DraftSelection | null) => {
    setDraft((prev) => ({ ...prev, outbound: value }));
  }, []);

  const setInbound = useCallback((value: DraftSelection | null) => {
    setDraft((prev) => ({ ...prev, inbound: value }));
  }, []);

  const setPassengers = useCallback((value: PassengerDraft[]) => {
    setDraft((prev) => ({ ...prev, passengers: value }));
  }, []);

  const setContact = useCallback((value: { email: string; phone: string }) => {
    setDraft((prev) => ({ ...prev, contact: value }));
  }, []);

  const clear = useCallback(() => {
    setDraft(emptyDraft);
    setBookingDraft(null);
  }, []);

  const value = useMemo<BookingDraftState>(
    () => ({
      ...draft,
      setSearch,
      setOutbound,
      setInbound,
      setPassengers,
      setContact,
      clear
    }),
    [clear, draft, setContact, setInbound, setOutbound, setPassengers, setSearch]
  );

  return <BookingDraftContext.Provider value={value}>{children}</BookingDraftContext.Provider>;
}

export function useBookingDraft(): BookingDraftState {
  const ctx = useContext(BookingDraftContext);
  if (!ctx) {
    throw new Error("useBookingDraft must be used inside BookingDraftProvider");
  }
  return ctx;
}
