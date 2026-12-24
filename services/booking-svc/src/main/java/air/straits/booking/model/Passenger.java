package air.straits.booking.model;

public record Passenger(
    String passengerId,
    String type,
    String title,
    String firstName,
    String lastName,
    String memberId,
    String seat,
    boolean checkedIn) {}

