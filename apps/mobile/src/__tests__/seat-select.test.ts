import { hasDuplicateSeats, isSeatTakenByAnotherPassenger } from "../screens/checkin/SeatSelectScreen";

describe("seat selection validation", () => {
  it("rejects duplicate seats across passengers", () => {
    expect(
      hasDuplicateSeats([
        { passengerId: "P1", seat: "26A" },
        { passengerId: "P2", seat: "26A" },
      ]),
    ).toBe(true);
    expect(
      hasDuplicateSeats([
        { passengerId: "P1", seat: "26A" },
        { passengerId: "P2", seat: "26B" },
      ]),
    ).toBe(false);
  });

  it("flags seats already assigned to another passenger", () => {
    const assigned = { P1: "26A", P2: "26B" };
    expect(isSeatTakenByAnotherPassenger(assigned, "P2", "26A")).toBe(true);
    expect(isSeatTakenByAnotherPassenger(assigned, "P2", "26B")).toBe(false);
  });
});
