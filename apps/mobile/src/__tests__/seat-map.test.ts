import { buildSeatRenderCells } from "../components/SeatMap";

describe("seat map rendering", () => {
  it("uses columns to preserve aisles and seat order", () => {
    const cells = buildSeatRenderCells(
      {
        row: 31,
        seats: [
          { seat: "31A", status: "available" },
          { seat: "31B", status: "available" },
          { seat: "31C", status: "occupied" },
          { seat: "31D", status: "available" },
          { seat: "31E", status: "available" },
          { seat: "31F", status: "available" },
        ],
      },
      ["A", "B", "C", null, "D", "E", "F"],
    );

    expect(cells).toHaveLength(7);
    expect(cells.map((cell) => cell.kind)).toEqual([
      "seat",
      "seat",
      "seat",
      "aisle",
      "seat",
      "seat",
      "seat",
    ]);
  });
});
