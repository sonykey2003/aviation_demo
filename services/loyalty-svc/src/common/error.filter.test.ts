import { BadRequestException, Controller, Get, MethodNotAllowedException, Module, NotFoundException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { ApiError } from "./api-error";
import { AppErrorFilter } from "./error.filter";

@Controller()
class TestController {
  @Get("boom")
  public boom(): never {
    throw new ApiError(503, "SERVICE_UNAVAILABLE", "upstream unavailable");
  }

  @Get("bad-request")
  public badRequest(): never {
    throw new BadRequestException("bad request");
  }

  @Get("not-found")
  public notFound(): never {
    throw new NotFoundException("not found");
  }

  @Get("method-not-allowed")
  public methodNotAllowed(): never {
    throw new MethodNotAllowedException("method not allowed");
  }
}

@Module({ controllers: [TestController] })
class TestModule {}

describe("AppErrorFilter", () => {
  test("returns contract error shape and service header", async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [TestModule]
    }).compile();
    const app = moduleRef.createNestApplication();
    app.useGlobalFilters(new AppErrorFilter());
    await app.init();

    const response = await request(app.getHttpServer()).get("/boom").expect(503);
    expect(response.headers["x-service-name"]).toBe("loyalty-svc");
    expect(response.body.error).toMatchObject({
      code: "SERVICE_UNAVAILABLE",
      message: "upstream unavailable",
      status: 503,
      service: "loyalty-svc"
    });

    await app.close();
  });

  test("maps framework exceptions to contract error codes", async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [TestModule]
    }).compile();
    const app = moduleRef.createNestApplication();
    app.useGlobalFilters(new AppErrorFilter());
    await app.init();

    await request(app.getHttpServer())
      .get("/bad-request")
      .expect(400)
      .expect((response) => {
        expect(response.body.error.code).toBe("VALIDATION_ERROR");
      });

    await request(app.getHttpServer())
      .get("/not-found")
      .expect(404)
      .expect((response) => {
        expect(response.body.error.code).toBe("NOT_FOUND");
      });

    await request(app.getHttpServer())
      .get("/method-not-allowed")
      .expect(405)
      .expect((response) => {
        expect(response.body.error.code).toBe("METHOD_NOT_ALLOWED");
      });

    await app.close();
  });
});
