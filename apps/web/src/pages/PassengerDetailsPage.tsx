import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { ErrorBanner } from "../components/common/ErrorBanner";
import { useAuth } from "../state/AuthContext";
import { useBookingDraft, type PassengerDraft } from "../state/BookingDraftContext";

const memberIdPattern = /^SM\d{8}$/;

function defaultTitleForType(type: PassengerDraft["type"]): PassengerDraft["title"] {
  return type === "adult" ? "MR" : "MSTR";
}

function allowedTitles(type: PassengerDraft["type"]): PassengerDraft["title"][] {
  if (type === "adult") {
    return ["MR", "MS", "MRS", "DR"];
  }
  return ["MSTR", "MISS"];
}

function buildPassengerSlots(
  adults: number,
  children: number,
  infants: number,
  member?: { title: string; firstName: string; lastName: string; memberId: string; email: string }
): PassengerDraft[] {
  const slots: PassengerDraft[] = [];
  for (let i = 0; i < adults; i += 1) {
    slots.push({
      type: "adult",
      title: i === 0 && member ? (member.title as PassengerDraft["title"]) : "MR",
      firstName: i === 0 && member ? member.firstName : "",
      lastName: i === 0 && member ? member.lastName : "",
      dateOfBirth: "",
      memberId: i === 0 && member ? member.memberId : ""
    });
  }
  for (let i = 0; i < children; i += 1) {
    slots.push({
      type: "child",
      title: "MSTR",
      firstName: "",
      lastName: "",
      dateOfBirth: "",
      memberId: ""
    });
  }
  for (let i = 0; i < infants; i += 1) {
    slots.push({
      type: "infant",
      title: "MSTR",
      firstName: "",
      lastName: "",
      dateOfBirth: "",
      memberId: ""
    });
  }
  return slots;
}

function hasMatchingTypeMix(passengers: PassengerDraft[], search: { adults: number; children: number; infants: number } | null): boolean {
  if (!search) return false;
  if (passengers.length !== search.adults + search.children + search.infants) return false;
  let adults = 0;
  let children = 0;
  let infants = 0;
  for (const passenger of passengers) {
    if (passenger.type === "adult") adults += 1;
    if (passenger.type === "child") children += 1;
    if (passenger.type === "infant") infants += 1;
  }
  return adults === search.adults && children === search.children && infants === search.infants;
}

export function PassengerDetailsPage() {
  const { member } = useAuth();
  const draft = useBookingDraft();
  const location = useLocation();
  const navigate = useNavigate();
  const search = draft.search;
  const count = useMemo(() => (search ? search.adults + search.children + search.infants : 1), [search]);
  const [email, setEmail] = useState(member?.email ?? draft.contact.email);
  const [phone, setPhone] = useState(draft.contact.phone || "+65 ");
  const [passengers, setPassengers] = useState<PassengerDraft[]>(() => {
    if (hasMatchingTypeMix(draft.passengers, search)) return draft.passengers;
    return buildPassengerSlots(search?.adults ?? 1, search?.children ?? 0, search?.infants ?? 0, member ?? undefined);
  });
  const [error, setError] = useState<{ message: string; traceId?: string } | null>(null);

  useEffect(() => {
    if (!search?.redeem || member) return;
    const returnTo = encodeURIComponent(location.pathname + location.search);
    navigate(`/straitsmiles/login?returnTo=${returnTo}`, { replace: true });
  }, [location.pathname, location.search, member, navigate, search?.redeem]);

  useEffect(() => {
    if (!search) return;
    if (hasMatchingTypeMix(draft.passengers, search)) {
      setPassengers(draft.passengers);
      return;
    }
    setPassengers(buildPassengerSlots(search.adults, search.children, search.infants, member ?? undefined));
  }, [count, draft.passengers, member, search]);

  if (!search) {
    return (
      <div className="container" style={{ padding: "24px 0" }}>
        <p>No booking in progress. Start with a flight search.</p>
      </div>
    );
  }

  const saveAndContinue = () => {
    const validationErrors: string[] = [];
    for (const [index, passenger] of passengers.entries()) {
      if (!passenger.firstName.trim() || !passenger.lastName.trim() || !passenger.dateOfBirth) {
        validationErrors.push(`Passenger ${index + 1} needs first name, last name and date of birth.`);
      }
      if (passenger.memberId && !memberIdPattern.test(passenger.memberId)) {
        validationErrors.push(`Passenger ${index + 1} StraitsMiles number must match SM########.`);
      }
    }
    if (!email.trim() || !phone.trim()) {
      validationErrors.push("Contact email and phone are required.");
    }
    if (validationErrors.length > 0) {
      setError({ message: validationErrors[0] });
      return;
    }
    setError(null);
    draft.setPassengers(passengers);
    draft.setContact({ email, phone });
    navigate("/booking/payment");
  };

  return (
    <div className="container" style={{ padding: "24px 0", display: "grid", gap: 16 }}>
      <h1>Passenger details</h1>
      {error ? <ErrorBanner message={error.message} traceId={error.traceId} /> : null}
      {passengers.map((p, index) => (
        <fieldset key={`p-${index}`} style={{ border: "1px solid var(--color-border)", borderRadius: 8, padding: 12 }}>
          <legend>
            Passenger {index + 1} ({p.type})
          </legend>
          <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(2,minmax(0,1fr))" }}>
            <label>
              Title
              <select
                value={p.title}
                onChange={(event) =>
                  setPassengers((prev) => {
                    const next = [...prev];
                    next[index] = { ...next[index], title: event.target.value as PassengerDraft["title"] };
                    return next;
                  })
                }
              >
                {allowedTitles(p.type).map((title) => (
                  <option key={title} value={title}>
                    {title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Date of birth
              <input
                type="date"
                value={p.dateOfBirth}
                onChange={(event) =>
                  setPassengers((prev) => {
                    const next = [...prev];
                    next[index] = { ...next[index], dateOfBirth: event.target.value };
                    return next;
                  })
                }
              />
            </label>
            <label>
              First name
              <input
                value={p.firstName}
                onChange={(event) =>
                  setPassengers((prev) => {
                    const next = [...prev];
                    next[index] = { ...next[index], firstName: event.target.value };
                    return next;
                  })
                }
              />
            </label>
            <label>
              Last name
              <input
                value={p.lastName}
                onChange={(event) =>
                  setPassengers((prev) => {
                    const next = [...prev];
                    next[index] = { ...next[index], lastName: event.target.value };
                    return next;
                  })
                }
              />
            </label>
            <label>
              StraitsMiles number (optional)
              <input
                value={p.memberId}
                onChange={(event) =>
                  setPassengers((prev) => {
                    const next = [...prev];
                    next[index] = { ...next[index], memberId: event.target.value.toUpperCase() };
                    if (!allowedTitles(next[index].type).includes(next[index].title)) {
                      next[index] = { ...next[index], title: defaultTitleForType(next[index].type) };
                    }
                    return next;
                  })
                }
              />
            </label>
          </div>
        </fieldset>
      ))}
      <fieldset style={{ border: "1px solid var(--color-border)", borderRadius: 8, padding: 12 }}>
        <legend>Contact</legend>
        <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(2,minmax(0,1fr))" }}>
          <label>
            Email
            <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
          </label>
          <label>
            Phone
            <input value={phone} onChange={(event) => setPhone(event.target.value)} />
          </label>
        </div>
      </fieldset>
      <button type="button" className="btn btn-primary" onClick={saveAndContinue}>
        Continue to payment
      </button>
    </div>
  );
}
