package air.straits.booking.web;

import air.straits.booking.model.AirportsResponse;
import air.straits.booking.repo.AirportRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class AirportController {
  private final AirportRepository airportRepository;

  public AirportController(AirportRepository airportRepository) {
    this.airportRepository = airportRepository;
  }

  @GetMapping("/api/airports")
  public AirportsResponse airports(@RequestParam(name = "q", required = false) String q) {
    return new AirportsResponse(airportRepository.findAll(q));
  }
}

