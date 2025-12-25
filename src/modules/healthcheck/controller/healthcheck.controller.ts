import { Controller, Get } from "@nestjs/common";
import { ApiTags, ApiOperation, ApiResponse } from "@nestjs/swagger";
import { Public } from "src/auth/public.decorator";

@ApiTags('health')
@Controller()
export class HealthcheckController {
  @Public()
  @Get("/health-check")
  @ApiOperation({ 
    summary: 'Health check endpoint', 
    description: 'Returns application health status. Use this endpoint to verify the service is running.' 
  })
  @ApiResponse({ 
    status: 200, 
    description: 'Application is healthy',
    schema: { 
      example: { status: 'ok' } 
    } 
  })
  check() {
    return { status: "ok" };
  }
  
  @Public()
  @Get("/health")
  @ApiOperation({ 
    summary: 'Alternative health check', 
    description: 'Returns application health status. Alternative endpoint for health monitoring.' 
  })
  @ApiResponse({ 
    status: 200, 
    description: 'Application is healthy',
    schema: { 
      example: { status: 'ok' } 
    } 
  })
  checkHealth() {
    return { status: "ok" };
  }
}
