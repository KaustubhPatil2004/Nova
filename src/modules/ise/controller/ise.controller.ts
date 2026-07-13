import { Controller, Get, Query, Res, Param, Delete, Req } from "@nestjs/common";
import { ApiTags, ApiOperation, ApiResponse, ApiParam, ApiQuery } from "@nestjs/swagger";
import type { Response } from 'express';
import { IseService } from "../services/ise.service";
import { BrowserSessionDto } from "../dtos/browser-session.dto";

@ApiTags('ise')
@Controller("ise")
export class IseController {
    constructor(private readonly iseService: IseService) { }

    @Get('start')
    @ApiOperation({ summary: 'Start browser session', description: 'Prepares a browser session for Interactive Session Editor (ISE)' })
    @ApiQuery({ name: 'width', required: false, description: 'Viewport width', example: 1280 })
    @ApiQuery({ name: 'height', required: false, description: 'Viewport height', example: 800 })
    @ApiQuery({ name: 'url', required: false, description: 'Initial URL', example: 'https://google.com' })
    @ApiResponse({ status: 200, description: 'Session prepared successfully' })
    @ApiResponse({ status: 500, description: 'Failed to prepare session' })
    async startSession(@Query() sessionDto: BrowserSessionDto, @Res() res: Response,) {
        try {
            // Don't create session here - just return connection info
            const { width = 1280, height = 800, url = 'https://google.com' } = sessionDto;
            
            res.json({
                message: `Ready to start session with viewport ${width}x${height}`,
                instructions: 'Connect via WebSocket to begin browser session',
                config: { width, height, url },
                websocketUrl: 'ws://localhost:3000'
            });
        } catch (error : any) {
            res.status(500).json({
                error: 'Failed to prepare session',
                message: error.message
            });
        }
    }

    @Get('status')
    @ApiOperation({ 
        summary: 'Get session status', 
        description: 'Retrieves status of all active browser sessions' 
    })
    @ApiResponse({ 
        status: 200, 
        description: 'Successfully retrieved session status',
        schema: {
            example: {
                activeSessions: 2,
                sessions: []
            }
        }
    })
    getSessionStatus() {
        return this.iseService.getSessionStatus();
    }

    @Get('session/:sessionId/status')
    @ApiOperation({ 
        summary: 'Get specific session status', 
        description: 'Retrieves status of a specific browser session' 
    })
    @ApiParam({ 
        name: 'sessionId', 
        description: 'Browser session ID', 
        example: 'session-abc123' 
    })
    @ApiResponse({ 
        status: 200, 
        description: 'Successfully retrieved session status',
        schema: {
            example: {
                sessionId: 'session-abc123',
                exists: true,
                active: true
            }
        }
    })
    getSpecificSessionStatus(@Param('sessionId') sessionId: string) {
        const page = this.iseService.getPageBySessionId(sessionId);
        return {
            sessionId,
            exists: !!page,
            active: !!page
        };
    }

    @Delete('session/:sessionId')
    @ApiOperation({ 
        summary: 'Close browser session', 
        description: 'Closes an active browser session and releases resources' 
    })
    @ApiParam({ 
        name: 'sessionId', 
        description: 'Browser session ID to close', 
        example: 'session-abc123' 
    })
    @ApiResponse({ 
        status: 200, 
        description: 'Session closed successfully',
        schema: {
            example: {
                message: 'Session session-abc123 closed successfully'
            }
        }
    })
    @ApiResponse({ status: 500, description: 'Failed to close session' })
    async closeSession(@Param('sessionId') sessionId: string, @Res() res: Response) {
        try {
            await this.iseService.closeUserSession(sessionId);
            res.json({
                message: `Session ${sessionId} closed successfully`
            });
        } catch (error : any) {
            res.status(500).json({
                error: 'Failed to close session',
                message: error.message
            });
        }
    }
}