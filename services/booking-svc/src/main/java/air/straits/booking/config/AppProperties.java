package air.straits.booking.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "straits")
public class AppProperties {
  private String serviceName;
  private String serviceVersion;
  private String baselineVersion;
  private String deploymentEnvironment;
  private String internalAdminToken;
  private String legacyFaresUrl;
  private String loyaltySvcUrl;
  private Chaos chaos = new Chaos();

  public static class Chaos {
    private String controlUrl;
    private long pollIntervalMs = 5000;
    private long staleAfterMs = 15000;
    private boolean restartOnVersionChange;
    private boolean badDeployActive;

    public String getControlUrl() {
      return controlUrl;
    }

    public void setControlUrl(String controlUrl) {
      this.controlUrl = controlUrl;
    }

    public long getPollIntervalMs() {
      return pollIntervalMs;
    }

    public void setPollIntervalMs(long pollIntervalMs) {
      this.pollIntervalMs = pollIntervalMs;
    }

    public long getStaleAfterMs() {
      return staleAfterMs;
    }

    public void setStaleAfterMs(long staleAfterMs) {
      this.staleAfterMs = staleAfterMs;
    }

    public boolean isRestartOnVersionChange() {
      return restartOnVersionChange;
    }

    public void setRestartOnVersionChange(boolean restartOnVersionChange) {
      this.restartOnVersionChange = restartOnVersionChange;
    }

    public boolean isBadDeployActive() {
      return badDeployActive;
    }

    public void setBadDeployActive(boolean badDeployActive) {
      this.badDeployActive = badDeployActive;
    }
  }

  public String getServiceName() {
    return serviceName;
  }

  public void setServiceName(String serviceName) {
    this.serviceName = serviceName;
  }

  public String getServiceVersion() {
    return serviceVersion;
  }

  public void setServiceVersion(String serviceVersion) {
    this.serviceVersion = serviceVersion;
  }

  public String getBaselineVersion() {
    return baselineVersion;
  }

  public void setBaselineVersion(String baselineVersion) {
    this.baselineVersion = baselineVersion;
  }

  public String getDeploymentEnvironment() {
    return deploymentEnvironment;
  }

  public void setDeploymentEnvironment(String deploymentEnvironment) {
    this.deploymentEnvironment = deploymentEnvironment;
  }

  public String getInternalAdminToken() {
    return internalAdminToken;
  }

  public void setInternalAdminToken(String internalAdminToken) {
    this.internalAdminToken = internalAdminToken;
  }

  public String getLegacyFaresUrl() {
    return legacyFaresUrl;
  }

  public void setLegacyFaresUrl(String legacyFaresUrl) {
    this.legacyFaresUrl = legacyFaresUrl;
  }

  public String getLoyaltySvcUrl() {
    return loyaltySvcUrl;
  }

  public void setLoyaltySvcUrl(String loyaltySvcUrl) {
    this.loyaltySvcUrl = loyaltySvcUrl;
  }

  public Chaos getChaos() {
    return chaos;
  }

  public void setChaos(Chaos chaos) {
    this.chaos = chaos;
  }
}

