import { Controller, Get } from "@nestjs/common";

@Controller()
export class HealthcheckController {
  @Get("/health-check")
  check() {
    return { status: "ok" };
  }
  @Get("/health")
  checkHealth() {
    return { status: "ok" };
  }
}
