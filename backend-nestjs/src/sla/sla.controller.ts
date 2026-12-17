import {
  Body,
  Controller,
  Get,
  Put,
  Req,
  UseGuards,
} from "@nestjs/common";
import { SlaService } from "./sla.service";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { Roles } from "../auth/decorators/roles.decorator";

@Controller("admin/sla")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("ADMIN")
export class SlaController {
  constructor(private readonly slaService: SlaService) {}

  @Get("policies")
  getPolicies(@Req() req: any) {
    return this.slaService.getPolicies(req.user.organizationId);
  }

  @Put("policies")
  updatePolicies(@Req() req: any, @Body() body: any) {
    return this.slaService.updatePolicies(
      req.user.organizationId,
      body?.policies,
    );
  }

  @Get("metrics")
  getMetrics(@Req() req: any) {
    return this.slaService.getMetrics(req.user.organizationId);
  }
}
