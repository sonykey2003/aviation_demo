import {
  DeleteFunctionConcurrencyCommand,
  GetFunctionCommand,
  GetFunctionConcurrencyCommand,
  GetFunctionConfigurationCommand,
  LambdaClient,
  PutFunctionConcurrencyCommand,
  UpdateFunctionConfigurationCommand
} from "@aws-sdk/client-lambda";
import { config } from "../config";

export class LambdaApi {
  private readonly client: LambdaClient;

  public constructor(client?: LambdaClient) {
    this.client = client ?? new LambdaClient({ region: config.awsRegion });
  }

  public async setThrottle(functionName: string): Promise<void> {
    await this.client.send(
      new PutFunctionConcurrencyCommand({
        FunctionName: functionName,
        ReservedConcurrentExecutions: 0
      })
    );
  }

  public async clearThrottle(functionName: string): Promise<void> {
    await this.client.send(new DeleteFunctionConcurrencyCommand({ FunctionName: functionName }));
  }

  public async getConcurrency(functionName: string): Promise<number | null> {
    const result = await this.client.send(
      new GetFunctionConcurrencyCommand({ FunctionName: functionName })
    );
    return result.ReservedConcurrentExecutions ?? null;
  }

  public async getFunctionConfig(functionName: string): Promise<{
    lastModified: string | null;
    state: string | null;
    env: Record<string, string>;
  }> {
    const response = await this.client.send(
      new GetFunctionConfigurationCommand({ FunctionName: functionName })
    );
    return {
      lastModified: response.LastModified ?? null,
      state: response.State ?? null,
      env: response.Environment?.Variables ?? {}
    };
  }

  public async updateEnv(functionName: string, env: Record<string, string>): Promise<void> {
    await this.client.send(
      new UpdateFunctionConfigurationCommand({
        FunctionName: functionName,
        Environment: { Variables: env }
      })
    );
  }

  public async exists(functionName: string): Promise<boolean> {
    try {
      await this.client.send(new GetFunctionCommand({ FunctionName: functionName }));
      return true;
    } catch {
      return false;
    }
  }
}
