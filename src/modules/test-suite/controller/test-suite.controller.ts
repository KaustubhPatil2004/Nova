import { Controller, Get, Post, Put, Delete, Body, Param, Query, Req, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam, ApiQuery, ApiBody } from '@nestjs/swagger';
import { TestSuiteService } from '../service/test-suite.service';
import { CreateSuiteDto, SuiteScheduleDto } from '../dtos/create-suite.dto';
import { UpdateSuiteDto } from '../dtos/update-suite.dto';
import { TriggerSuiteDto } from '../dtos/trigger-suite.dto';
import { JwtPayload } from 'src/auth/jwt-payload.interface';

@ApiTags('Test Suites')
@ApiBearerAuth()
@Controller('test-suites')
export class TestSuiteController {
  constructor(private readonly testSuiteService: TestSuiteService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new test suite' })
  @ApiResponse({ status: 201, description: 'Suite created successfully' })
  @ApiResponse({ status: 409, description: 'Suite with same name already exists' })
  async createSuite(@Body() dto: CreateSuiteDto, @Req() req: any) {
    const jwtPayload = req.user as JwtPayload;
    const suite = await this.testSuiteService.createSuite(dto, jwtPayload);
    return {
      success: true,
      message: 'Suite created successfully',
      data: suite,
    };
  }

  @Get()
  @ApiOperation({ summary: 'Get all test suites' })
  @ApiResponse({ status: 200, description: 'List of test suites' })
  async getAllSuites(@Req() req: any) {
    const jwtPayload = req.user as JwtPayload;
    const suites = await this.testSuiteService.getAllSuites(jwtPayload);
    return {
      success: true,
      data: suites,
    };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a test suite by ID' })
  @ApiParam({ name: 'suiteId', description: 'Suite ID' })
  @ApiResponse({ status: 200, description: 'Suite details' })
  @ApiResponse({ status: 404, description: 'Suite not found' })
  async getSuiteById(@Param('id') id: string, @Req() req: any) {
    const jwtPayload = req.user as JwtPayload;
    const suite = await this.testSuiteService.getSuiteById(id, jwtPayload);
    return {
      success: true,
      data: suite,
    };
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a test suite' })
  @ApiParam({ name: 'suiteId', description: 'Suite ID' })
  @ApiResponse({ status: 200, description: 'Suite updated successfully' })
  @ApiResponse({ status: 404, description: 'Suite not found' })
  async updateSuite(
    @Param('id') id: string,
    @Body() dto: UpdateSuiteDto,
    @Req() req: any,
  ) {
    const jwtPayload = req.user as JwtPayload;
    const suite = await this.testSuiteService.updateSuite(id, dto, jwtPayload);
    return {
      success: true,
      message: 'Suite updated successfully',
      data: suite,
    };
  }

  @Delete(':suiteId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a test suite' })
  @ApiParam({ name: 'suiteId', description: 'Suite ID' })
  @ApiResponse({ status: 200, description: 'Suite deleted successfully' })
  @ApiResponse({ status: 404, description: 'Suite not found' })
  async deleteSuite(@Param('suiteId') suiteId: string, @Req() req: any) {
    const jwtPayload = req.user as JwtPayload;
    await this.testSuiteService.deleteSuite(suiteId, jwtPayload);
    return {
      success: true,
      message: 'Suite deleted successfully',
    };
  }

  @Post(':suiteId/execute')
  @ApiOperation({ summary: 'Execute a test suite' })
  @ApiParam({ name: 'suiteId', description: 'Suite ID' })
  @ApiResponse({ status: 200, description: 'Suite execution started' })
  @ApiResponse({ status: 400, description: 'Suite is already running or has no test cases' })
  async executeSuite(@Param('suiteId') suiteId: string, @Query('triggerType') triggerType: 'MANUAL' | 'CRON' = 'MANUAL', @Req() req: any) {
    const jwtPayload = req.user as JwtPayload;
    const result = await this.testSuiteService.executeSuite(suiteId, jwtPayload, triggerType);
    return {
      success: true,
      ...result,
    };
  }

  @Post(':suiteId/run')
  @ApiOperation({
    summary: 'Run a test suite',
    description:
      'Triggers the suite via the Azure pipeline. An external caller (e.g. DeltaTest) may ' +
      'send an optional body identifying itself and where results should be reported; the ' +
      'body is optional, so existing callers are unaffected.',
  })
  @ApiParam({ name: 'suiteId', description: 'Suite ID' })
  @ApiBody({ type: TriggerSuiteDto, required: false })
  @ApiResponse({ status: 200, description: 'Suite execution started' })
  @ApiResponse({ status: 400, description: 'Suite is already running or has no test cases' })
  async runSuite(
    @Param('suiteId') suiteId: string,
    @Req() req: any,
    @Body() trigger?: TriggerSuiteDto,
  ) {
    const jwtPayload = req.user as JwtPayload;
    const result = await this.testSuiteService.runSuite(suiteId, jwtPayload, 'MANUAL', trigger);
    return {
      success: true,
      ...result,
    };
  }

  @Get(':suiteId/runs')
  @ApiOperation({ summary: 'Get execution history for a suite' })
  @ApiParam({ name: 'suiteId', description: 'Suite ID' })
  @ApiQuery({ name: 'limit', required: false, description: 'Max results (default: 20)' })
  @ApiResponse({ status: 200, description: 'Suite run history' })
  async getSuiteRuns(
    @Param('suiteId') suiteId: string,
    @Query('limit') limit: string,
    @Req() req: any,
  ) {
    const jwtPayload = req.user as JwtPayload;
    const runs = await this.testSuiteService.getSuiteRuns(suiteId, jwtPayload, parseInt(limit) || 20);
    return {
      success: true,
      data: runs,
      buildUrl: "https://dev.azure.com/BFHL/eBH/_build/results?buildId=",
    };
  }

  @Get(':suiteId/runs/:runId')
  @ApiOperation({ summary: 'Get details of a specific run' })
  @ApiParam({ name: 'suiteId', description: 'Suite ID' })
  @ApiParam({ name: 'runId', description: 'Run ID' })
  @ApiResponse({ status: 200, description: 'Run details' })
  @ApiResponse({ status: 404, description: 'Run not found' })
  async getRunById(
    @Param('suiteId') suiteId: string,
    @Param('runId') runId: string,
    @Req() req: any,
  ) {
    const jwtPayload = req.user as JwtPayload;
    const run = await this.testSuiteService.getRunById(suiteId, runId, jwtPayload);
    return {
      success: true,
      data: run,
    };
  }

  @Post(':suiteId/recipients')
  @ApiOperation({ summary: 'Add email recipients for suite execution results' })
  @ApiParam({ name: 'suiteId', description: 'Suite ID' })
  @ApiResponse({ status: 200, description: 'Recipients added successfully' })
  @ApiResponse({ status: 404, description: 'Suite not found' })
  async addRecipients(@Param('suiteId') suiteId: string,@Body() body: { emails: string[] },@Req() req: any,) {
    const jwtPayload = req.user as JwtPayload;
    await this.testSuiteService.addRecipients(suiteId, body.emails, jwtPayload);
    return {
      success: true,
      message: 'Recipients added successfully',
    };
  }

  @Delete(':suiteId/recipients')
  @ApiOperation({ summary: 'Remove email recipients for suite execution results' })
  @ApiParam({ name: 'suiteId', description: 'Suite ID' })
  @ApiResponse({ status: 200, description: 'Recipients removed successfully' })
  @ApiResponse({ status: 404, description: 'Suite not found' })
  async removeRecipients(@Param('suiteId') suiteId: string,@Body() body: { emails: string[] },@Req() req: any,) {
    const jwtPayload = req.user as JwtPayload;
    await this.testSuiteService.removeRecipients(suiteId, body.emails, jwtPayload);
    return {
      success: true,
      message: 'Recipients removed successfully',
    };
  }

  @Put(':suiteId/cron')
  @ApiOperation({ summary: 'Set up a cron schedule for the test suite' })
  @ApiParam({ name: 'suiteId', description: 'Suite ID' })
  @ApiResponse({ status: 200, description: 'Cron schedule set successfully' })
  @ApiResponse({ status: 404, description: 'Suite not found' })
  async setCronSchedule(@Param('suiteId') suiteId: string,@Body() body: SuiteScheduleDto,@Req() req: any,) {
    const jwtPayload = req.user as JwtPayload;
    await this.testSuiteService.setCronSchedule(suiteId, body, jwtPayload);
    return {
      success: true,  
      message: 'Cron schedule set successfully',
    };
  }
}