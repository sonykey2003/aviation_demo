import { Test } from "@nestjs/testing";
import { AppModule } from "./app.module";
import { DbService } from "./db/db.service";

describe("AppModule DI", () => {
  test("resolves providers including ChaosService", async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule]
    })
      .overrideProvider(DbService)
      .useValue({
        query: jest.fn().mockResolvedValue([]),
        transaction: jest.fn()
      })
      .compile();
    await moduleRef.close();
  });
});
