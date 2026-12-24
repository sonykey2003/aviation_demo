import type { FlightSearchResponse } from "../api/types";

export const flightSearchFixture: FlightSearchResponse = {
  query: {
    from: "SIN",
    to: "LHR",
    date: "2026-12-28",
    cabin: "economy",
    passengers: { adults: 1, children: 0, infants: 0 },
    redeem: false
  },
  currency: "SGD",
  dateStrip: [
    { date: "2026-12-25", lowestPrice: 1186.37, lowestMiles: null, available: true },
    { date: "2026-12-26", lowestPrice: 1200.0, lowestMiles: null, available: true },
    { date: "2026-12-27", lowestPrice: 1210.0, lowestMiles: null, available: true },
    { date: "2026-12-28", lowestPrice: 1138.18, lowestMiles: null, available: true },
    { date: "2026-12-29", lowestPrice: null, lowestMiles: null, available: false },
    { date: "2026-12-30", lowestPrice: 1190.0, lowestMiles: null, available: true },
    { date: "2026-12-31", lowestPrice: 1180.0, lowestMiles: null, available: true }
  ],
  flights: [
    {
      flightId: "SX318-2026-12-28",
      flightNo: "SX318",
      origin: "SIN",
      destination: "LHR",
      departure: "2026-12-28T23:35:00+08:00",
      arrival: "2026-12-29T06:15:00+00:00",
      durationMinutes: 880,
      stops: 0,
      aircraft: "Airbus A350-900",
      terminal: "3",
      fares: [
        {
          fareFamily: "lite",
          fareName: "Economy Lite",
          cabin: "economy",
          price: 1138.18,
          currency: "SGD",
          milesRequired: null,
          seatsLeft: 2,
          refundable: false,
          changeFee: null,
          baggageKg: 20,
          milesEarned: 1760
        },
        {
          fareFamily: "value",
          fareName: "Economy Value",
          cabin: "economy",
          price: 1343.05,
          currency: "SGD",
          milesRequired: null,
          seatsLeft: 8,
          refundable: false,
          changeFee: 150,
          baggageKg: 25,
          milesEarned: 3520
        }
      ]
    }
  ]
};
