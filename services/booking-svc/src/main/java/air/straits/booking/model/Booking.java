package air.straits.booking.model;

import java.util.List;

public record Booking(
    String pnr,
    String status,
    List<Segment> segments,
    List<Passenger> passengers,
    Contact contact,
    Payment payment,
    double totalPrice,
    String currency,
    int milesUsed,
    int milesEarned,
    String channel,
    String serviceVersion,
    String createdAt) {

  public record Contact(String email, String phone) {}

  public record Payment(String method, String cardLast4, String memberId, Integer milesAmount) {}
}

