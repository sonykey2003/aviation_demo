function findFirstAvailableSeat(rows) {
  for (const row of rows ?? []) {
    for (const seat of row?.seats ?? []) {
      if (seat?.status === "available" && seat.seat) {
        return seat.seat;
      }
    }
  }
  return null;
}

export function chooseCheckinSeat(seatmap) {
  return findFirstAvailableSeat(seatmap?.rows ?? []);
}

export function shouldPollBoardingPass(completeStatus) {
  return completeStatus === 202;
}

