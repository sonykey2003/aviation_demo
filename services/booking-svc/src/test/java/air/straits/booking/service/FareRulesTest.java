package air.straits.booking.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class FareRulesTest {

  @Test
  void milesEarnedAndLabelsMatchContract() {
    FareRules rules = new FareRules();
    assertEquals(3520, rules.milesEarned("economy", "value", 880));
    assertEquals("Economy Value", rules.fareName("economy", "value"));
    assertEquals(20, rules.baggageKg("economy", "lite"));
    assertFalse(rules.refundable("value"));
    assertNull(rules.changeFee("lite"));
    assertTrue(rules.refundable("standard"));
  }
}

