import http from "node:http";

type Json = Record<string, unknown>;

export class DockerClient {
  public constructor(private readonly socketPath: string) {}

  private request<T>(path: string, method = "GET", body?: Json): Promise<T> {
    const payload = body ? JSON.stringify(body) : undefined;
    return new Promise<T>((resolve, reject) => {
      const req = http.request(
        {
          socketPath: this.socketPath,
          path,
          method,
          headers: payload
            ? {
                "content-type": "application/json",
                "content-length": Buffer.byteLength(payload)
              }
            : undefined
        },
        (res) => {
          let data = "";
          res.setEncoding("utf8");
          res.on("data", (chunk) => {
            data += chunk;
          });
          res.on("end", () => {
            if (!res.statusCode || res.statusCode >= 300) {
              reject(new Error(`docker request failed: ${res.statusCode ?? "no-status"} ${data}`));
              return;
            }
            resolve((data ? JSON.parse(data) : {}) as T);
          });
        }
      );
      req.on("error", reject);
      if (payload) {
        req.write(payload);
      }
      req.end();
    });
  }

  public async listContainers(projectName: string): Promise<Array<Record<string, unknown>>> {
    return this.request<Array<Record<string, unknown>>>(
      `/containers/json?all=0&filters=${encodeURIComponent(
        JSON.stringify({ label: [`com.docker.compose.project=${projectName}`] })
      )}`
    );
  }

  public async kill(containerId: string): Promise<void> {
    await this.request(`/containers/${containerId}/kill?signal=SIGKILL`, "POST");
  }

  public async start(containerId: string): Promise<void> {
    await this.request(`/containers/${containerId}/start`, "POST");
  }

  public async inspect(containerId: string): Promise<Record<string, unknown>> {
    return this.request(`/containers/${containerId}/json`);
  }
}
