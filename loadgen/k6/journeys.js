import http from "k6/http";
import { check, group, sleep } from "k6";
import { cabins, members, routes } from "./lib/data.js";
import { chooseCheckinSeat, shouldPollBoardingPass } from "./lib/checkin.js";
import { newTraceparent } from "./lib/traceparent.js";

const BASE_URL = __ENV.BASE_URL || "http://localhost:8080";
const DEMO_MEMBER_PASSWORD = __ENV.DEMO_MEMBER_PASSWORD || "Straits2026!";
const VUS = Number(__ENV.VUS || "5");
const DURATION = __ENV.DURATION || "10m";
const JOURNEY_WEIGHTS = [
  ["browseJourney", 0.3],
  ["searchJourney", 0.25],
  ["bookJourney", 0.15],
  ["redeemJourney", 0.1],
  ["checkinJourney", 0.1],
  ["assistantJourney", 0.1],
];

export const options = {
  scenarios: {
    journeys: { executor: "constant-vus", vus: Math.max(1, VUS), duration: DURATION, exec: "weightedJourney" },
  },
  thresholds: {
    http_req_failed: ["rate<0.05"],
  },
};

function headers(extra = {}) {
  return {
    "User-Agent": "straits-loadgen/1.0",
    Accept: "application/json",
    "Content-Type": "application/json; charset=utf-8",
    traceparent: newTraceparent(),
    ...extra,
  };
}

function plusDays(days) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function apiGet(path, tags = {}) {
  return http.get(`${BASE_URL}${path}`, { headers: headers(), tags });
}

function apiPost(path, body, tags = {}, extraHeaders = {}) {
  return http.post(`${BASE_URL}${path}`, JSON.stringify(body), {
    headers: headers(extraHeaders),
    tags,
  });
}

function pickWeightedJourney() {
  const roll = Math.random();
  let cumulative = 0;
  for (const [journeyName, weight] of JOURNEY_WEIGHTS) {
    cumulative += weight;
    if (roll <= cumulative) {
      return journeyName;
    }
  }
  return "assistantJourney";
}

function createCheckinBooking() {
  const date = plusDays(10 + Math.floor(Math.random() * 5));
  const lastName = `Load${Math.random().toString(16).slice(2, 6).toUpperCase()}`;
  const create = apiPost(
    "/api/bookings",
    {
      segments: [{ flightNo: "SX318", date, origin: "SIN", destination: "LHR", cabin: "economy", fareFamily: "value" }],
      passengers: [{ type: "adult", title: "MS", firstName: "Checkin", lastName, dateOfBirth: "1990-04-12", memberId: "SM10000001" }],
      contact: { email: "checkin.loadgen@example.com", phone: "+65 8000 0042" },
      payment: { method: "card", cardLast4: "4242", cardholderName: "Checkin Loadgen" },
      channel: "loadgen",
    },
    { name: "POST /api/bookings" }
  );
  if (create.status !== 201) {
    return null;
  }
  const body = JSON.parse(create.body);
  const pnr = body?.pnr;
  if (!pnr) {
    return null;
  }
  return { pnr, lastName };
}

export function weightedJourney() {
  const selected = pickWeightedJourney();
  const handlers = {
    browseJourney,
    searchJourney,
    bookJourney,
    redeemJourney,
    checkinJourney,
    assistantJourney,
  };
  handlers[selected]();
}

export function browseJourney() {
  group("browse", () => {
    const r1 = apiGet("/api/fares/deals?origin=SIN&limit=8", { name: "GET /api/fares/deals" });
    check(r1, { "deals ok": (r) => r.status < 500 });
    const r2 = apiGet("/api/airports?q=sin", { name: "GET /api/airports" });
    check(r2, { "airports ok": (r) => r.status < 500 });
  });
  sleep(1);
}

export function searchJourney() {
  const [from, to] = pick(routes);
  const cabin = pick(cabins);
  const date = plusDays(7 + Math.floor(Math.random() * 14));
  const r = apiGet(
    `/api/flights/search?from=${from}&to=${to}&date=${date}&cabin=${cabin}&adults=1&children=0&infants=0&redeem=false`,
    { name: "GET /api/flights/search" }
  );
  check(r, { "search ok": (res) => res.status < 500 });
  sleep(1);
}

export function bookJourney() {
  const date = plusDays(10);
  const r = apiPost(
    "/api/bookings",
    {
      segments: [{ flightNo: "SX318", date, origin: "SIN", destination: "LHR", cabin: "economy", fareFamily: "value" }],
      passengers: [{ type: "adult", title: "MS", firstName: "Load", lastName: "Tester", dateOfBirth: "1990-04-12", memberId: "SM10000001" }],
      contact: { email: "load.tester@example.com", phone: "+65 8000 0001" },
      payment: { method: "card", cardLast4: "4242", cardholderName: "Load Tester" },
      channel: "loadgen",
    },
    { name: "POST /api/bookings" }
  );
  check(r, { "book created or conflict": (res) => [201, 409, 502].includes(res.status) });
  sleep(1);
}

function loginMember(memberId) {
  const r = apiPost(
    "/api/loyalty/auth/login",
    { memberId, password: DEMO_MEMBER_PASSWORD },
    { name: "POST /api/loyalty/auth/login" }
  );
  if (r.status !== 200) {
    return null;
  }
  return JSON.parse(r.body).token;
}

export function redeemJourney() {
  const memberId = pick(members);
  const token = loginMember(memberId);
  if (!token) {
    sleep(1);
    return;
  }
  const date = plusDays(12);
  const r = apiPost(
    "/api/loyalty/me/redemptions",
    {
      type: "award-flight",
      segments: [{ flightNo: "SX976", date, origin: "SIN", destination: "BKK", cabin: "economy", fareFamily: "saver" }],
      expectedMiles: 7500,
      passengers: [{ type: "adult", title: "MR", firstName: "Redeem", lastName: "Member", dateOfBirth: "1991-04-10", memberId }],
      contact: { email: "redeem.member@example.com", phone: "+65 8000 0011" },
      channel: "loadgen",
    },
    { name: "POST /api/loyalty/me/redemptions" },
    { Authorization: `Bearer ${token}` }
  );
  check(r, { "redeem accepted": (res) => [201, 409, 502].includes(res.status) });
  sleep(1);
}

export function checkinJourney() {
  const booking = createCheckinBooking();
  if (!booking) {
    sleep(1);
    return;
  }

  const lookup = apiPost(
    "/api/checkin/lookup",
    { pnr: booking.pnr, lastName: booking.lastName, channel: "loadgen" },
    { name: "POST /api/checkin/lookup" }
  );
  if (lookup.status !== 200) {
    sleep(1);
    return;
  }
  const lookupBody = JSON.parse(lookup.body);
  const sessionId = lookupBody.sessionId;
  const seatmap = apiGet(`/api/checkin/${booking.pnr}/seatmap?sessionId=${sessionId}`, { name: "GET /api/checkin/{pnr}/seatmap" });
  if (seatmap.status !== 200) {
    sleep(1);
    return;
  }
  const seatmapBody = JSON.parse(seatmap.body);
  const seat = chooseCheckinSeat(seatmapBody);
  if (!seat) {
    sleep(1);
    return;
  }
  const complete = apiPost(
    `/api/checkin/${booking.pnr}/complete`,
    { sessionId, channel: "loadgen", passengers: [{ passengerId: "P1", seat }] },
    { name: "POST /api/checkin/{pnr}/complete" }
  );
  check(complete, { "checkin accepted": (res) => [202, 409].includes(res.status) });
  if (!shouldPollBoardingPass(complete.status)) {
    sleep(1);
    return;
  }
  for (let i = 0; i < 30; i += 1) {
    const bp = apiGet(`/api/checkin/${booking.pnr}/boarding-passes?sessionId=${sessionId}`, {
      name: "GET /api/checkin/{pnr}/boarding-passes",
    });
    if (bp.status === 200) {
      const body = JSON.parse(bp.body);
      if (body.status === "READY") {
        break;
      }
    }
    sleep(2);
  }
}

export function assistantJourney() {
  const prompts = [
    "Is SX318 on time today?",
    "How many miles do I have?",
    "Find flights from Singapore to Tokyo next Friday",
    "What is the baggage allowance for Economy Lite?",
    "Can I upgrade my trip with miles?",
  ];
  const r = apiPost(
    "/api/assistant/chat",
    { sessionId: `as_${Math.random().toString(16).slice(2, 10)}`, message: pick(prompts), memberId: "SM10000001", channel: "loadgen", locale: "en-SG" },
    { name: "POST /api/assistant/chat" }
  );
  check(r, { "assistant replied": (res) => [200, 504, 502].includes(res.status) });
  sleep(1);
}

