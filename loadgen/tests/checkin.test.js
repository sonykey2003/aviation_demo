import test from "node:test";
import assert from "node:assert/strict";

import { chooseCheckinSeat, shouldPollBoardingPass } from "../k6/lib/checkin.js";

test("chooseCheckinSeat selects the first available seat from seatmap rows", () => {
  const seat = chooseCheckinSeat({
    rows: [
      { row: 31, seats: [{ seat: "31A", status: "occupied" }, null, { seat: "31C", status: "occupied" }] },
      { row: 32, seats: [{ seat: "32A", status: "occupied" }, { seat: "32B", status: "available" }, { seat: "32C", status: "available" }] },
    ],
  });
  assert.equal(seat, "32B");
});

test("chooseCheckinSeat returns null when no seats are available", () => {
  const seat = chooseCheckinSeat({
    rows: [{ row: 31, seats: [{ seat: "31A", status: "occupied" }] }],
  });
  assert.equal(seat, null);
});

test("shouldPollBoardingPass only polls after accepted check-in", () => {
  assert.equal(shouldPollBoardingPass(202), true);
  assert.equal(shouldPollBoardingPass(409), false);
  assert.equal(shouldPollBoardingPass(500), false);
});

