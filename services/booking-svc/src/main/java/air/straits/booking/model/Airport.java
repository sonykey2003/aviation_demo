package air.straits.booking.model;

public record Airport(
    String code,
    String name,
    String city,
    String country,
    String region,
    String utcOffset,
    boolean isHub) {}

