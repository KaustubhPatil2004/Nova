import { Body, Controller, Delete, ForbiddenException, Get, Put, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { JwtPayload } from 'src/auth/jwt-payload.interface';
import { AccessControlService } from 'src/common/test-executor/service/access-control.service';
import { DeltaTestService } from '../service/delta-test.service';
import { DeltaTestConfigStatusDto, SaveDeltaTestConfigDto } from '../dtos/delta-test-config.dto';

/**
 * DeltaTest management — where NOVA reports suite results to.
 *
 * **Admin only.** This holds a credential that lets NOVA write test results into another
 * system, so it is gated on the admin role rather than merely on being signed in. The API
 * key is write-only: no route returns it, and status reports only whether one is stored.
 */
@ApiTags('DeltaTest Integration')
@ApiBearerAuth()
@Controller('delta-test')
export class DeltaTestConfigController {
  constructor(
    private readonly deltaTestService: DeltaTestService,
    private readonly accessControlService: AccessControlService,
  ) {}

  private requireAdmin(req: any): JwtPayload {
    const jwtPayload = req.user as JwtPayload;
    if (!this.accessControlService.isAdmin(jwtPayload)) {
      throw new ForbiddenException('Admin access is required to manage the DeltaTest integration');
    }
    return jwtPayload;
  }

  @Get('config')
  @ApiOperation({
    summary: 'Get DeltaTest integration status',
    description: 'Never returns the API key — only whether one is configured.',
  })
  @ApiResponse({ status: 200, type: DeltaTestConfigStatusDto })
  @ApiResponse({ status: 403, description: 'Admin access required' })
  async getConfig(@Req() req: any) {
    this.requireAdmin(req);
    return { success: true, data: await this.deltaTestService.getStatus() };
  }

  @Put('config')
  @ApiOperation({
    summary: 'Save DeltaTest base url / API key / enabled flag',
    description:
      'Omit apiKey to keep the stored one (so the base url can be edited without re-typing ' +
      'the secret); send an empty string to clear it.',
  })
  @ApiResponse({ status: 200, type: DeltaTestConfigStatusDto })
  @ApiResponse({ status: 403, description: 'Admin access required' })
  async saveConfig(@Body() dto: SaveDeltaTestConfigDto, @Req() req: any) {
    const jwtPayload = this.requireAdmin(req);
    await this.deltaTestService.saveConfig(dto, jwtPayload?.email);
    return {
      success: true,
      message: 'DeltaTest settings saved',
      data: await this.deltaTestService.getStatus(),
    };
  }

  @Delete('config/api-key')
  @ApiOperation({ summary: 'Remove the stored DeltaTest API key (keeps the base url)' })
  @ApiResponse({ status: 403, description: 'Admin access required' })
  async clearApiKey(@Req() req: any) {
    const jwtPayload = this.requireAdmin(req);
    await this.deltaTestService.clearApiKey(jwtPayload?.email);
    return {
      success: true,
      message: 'DeltaTest API key removed',
      data: await this.deltaTestService.getStatus(),
    };
  }
}
