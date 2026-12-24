import { readFile } from "node:fs/promises";
import https from "node:https";

type Json = Record<string, unknown>;

export class K8sClient {
  private readonly host = "https://kubernetes.default.svc";
  private readonly tokenPath = "/var/run/secrets/kubernetes.io/serviceaccount/token";
  private readonly caPath = "/var/run/secrets/kubernetes.io/serviceaccount/ca.crt";

  private async request<T>(path: string, method = "GET", body?: Json, contentType = "application/json"): Promise<T> {
    const token = (await readFile(this.tokenPath, "utf8")).trim();
    const ca = await readFile(this.caPath);
    const payload = body ? JSON.stringify(body) : undefined;
    return new Promise<T>((resolve, reject) => {
      const req = https.request(
        `${this.host}${path}`,
        {
          method,
          ca,
          headers: {
            authorization: `Bearer ${token}`,
            ...(payload
              ? {
                  "content-type": contentType,
                  "content-length": Buffer.byteLength(payload).toString()
                }
              : {})
          }
        },
        (res) => {
          let data = "";
          res.setEncoding("utf8");
          res.on("data", (chunk) => {
            data += chunk;
          });
          res.on("end", () => {
            if (!res.statusCode || res.statusCode >= 300) {
              reject(new Error(`k8s request failed: ${res.statusCode ?? "no-status"} ${data}`));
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

  public async listPods(namespace: string, labelSelector: string): Promise<Array<Record<string, unknown>>> {
    const response = await this.request<{ items: Array<Record<string, unknown>> }>(
      `/api/v1/namespaces/${namespace}/pods?labelSelector=${encodeURIComponent(labelSelector)}`
    );
    return response.items ?? [];
  }

  public async deletePod(namespace: string, name: string, gracePeriodSeconds = 0): Promise<void> {
    await this.request(
      `/api/v1/namespaces/${namespace}/pods/${name}`,
      "DELETE",
      { gracePeriodSeconds }
    );
  }

  public async patchDeployment(namespace: string, name: string, patch: Json): Promise<void> {
    await this.request(
      `/apis/apps/v1/namespaces/${namespace}/deployments/${name}`,
      "PATCH",
      patch,
      "application/strategic-merge-patch+json"
    );
  }

  public async getDeployment(namespace: string, name: string): Promise<Record<string, unknown>> {
    return this.request(`/apis/apps/v1/namespaces/${namespace}/deployments/${name}`);
  }
}
