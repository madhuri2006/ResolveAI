import { Controller, Get } from "@nestjs/common";

@Controller("health")
export class HealthController {
  @Get()
  check() {
    return {
      success: true,
      message: "ResolveAI backend is running!",
      service: "ResolveAI API",
      timestamp: new Date().toISOString(),
    };
  }
}