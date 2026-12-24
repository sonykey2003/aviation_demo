package air.straits.booking.model;

public record Fare(
    String fareFamily,
    String fareName,
    String cabin,
    double price,
    String currency,
    Integer milesRequired,
    int seatsLeft,
    boolean refundable,
    Double changeFee,
    int baggageKg,
    int milesEarned) {}

