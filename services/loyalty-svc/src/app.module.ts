import { MiddlewareConsumer, Module, NestModule } from "@nestjs/common";
import { HealthController } from "./health/health.controller";
import { DbService } from "./db/db.service";
import { TokenService } from "./auth/token.service";
import { MembersService } from "./members/members.service";
import { MembersController } from "./members/members.controller";
import { RedemptionsController } from "./redemptions/redemptions.controller";
import { RedemptionsService } from "./redemptions/redemptions.service";
import { BookingClient } from "./clients/booking.client";
import { InternalController } from "./internal/internal.controller";
import { AdminTokenGuard } from "./internal/admin-token.guard";
import { ChaosService } from "./chaos/chaos.service";
import { TraceHeadersMiddleware } from "./common/trace-headers.middleware";
import { ChaosSpanMiddleware } from "./chaos/chaos-span.middleware";
import { AuthGuard } from "./auth/auth.guard";

@Module({
  imports: [],
  controllers: [HealthController, MembersController, RedemptionsController, InternalController],
  providers: [
    DbService,
    TokenService,
    MembersService,
    RedemptionsService,
    BookingClient,
    AdminTokenGuard,
    ChaosService,
    AuthGuard,
    ChaosSpanMiddleware,
    TraceHeadersMiddleware
  ]
})
export class AppModule implements NestModule {
  public configure(consumer: MiddlewareConsumer): void {
    consumer.apply(ChaosSpanMiddleware, TraceHeadersMiddleware).forRoutes("*");
  }
}
