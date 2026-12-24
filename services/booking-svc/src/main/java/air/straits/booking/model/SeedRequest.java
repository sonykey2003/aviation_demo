package air.straits.booking.model;

import java.util.List;

public record SeedRequest(
    List<Airport> airports, List<ScheduleInput> schedules, List<SeedBooking> bookings) {
  public record ScheduleInput(
      String flightNo,
      String origin,
      String destination,
      String departureTime,
      int durationMinutes,
      String aircraft,
      String daysOfWeek,
      String terminal,
      String gatePrefix) {}

  public record SeedBooking(
      String pnr,
      String status,
      String channel,
      String createdAt,
      List<SeedSegment> segments,
      List<SeedPassenger> passengers,
      SeedContact contact,
      SeedPayment payment,
      double totalPrice,
      Integer milesUsed,
      Integer milesEarned) {}

  public record SeedSegment(
      String segmentId,
      String flightNo,
      String date,
      String cabin,
      String fareFamily,
      double unitPrice,
      Integer milesRequired) {}

  public record SeedPassenger(
      String passengerId,
      String type,
      String title,
      String firstName,
      String lastName,
      String dateOfBirth,
      String memberId,
      String seat,
      boolean checkedIn) {}

  public record SeedContact(String email, String phone) {}

  public record SeedPayment(String method, String cardLast4, String memberId, Integer milesAmount) {}
}

