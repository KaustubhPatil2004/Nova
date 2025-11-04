import { Controller, Get, Query, Res, Param, Delete } from "@nestjs/common";
import type { Response } from 'express';
import { IseService } from "../services/ise.service";
import { BrowserSessionDto } from "../dtos/browser-session.dto";

@Controller("ise")
export class IseController {
    constructor(private readonly iseService: IseService) { }

    @Get('start')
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
        } catch (error) {
            res.status(500).json({
                error: 'Failed to prepare session',
                message: error.message
            });
        }
    }

    @Get('status')
    getSessionStatus() {
        return this.iseService.getSessionStatus();
    }

    @Get('session/:sessionId/status')
    getSpecificSessionStatus(@Param('sessionId') sessionId: string) {
        const page = this.iseService.getPageBySessionId(sessionId);
        return {
            sessionId,
            exists: !!page,
            active: !!page
        };
    }

    @Delete('session/:sessionId')
    async closeSession(@Param('sessionId') sessionId: string, @Res() res: Response) {
        try {
            await this.iseService.closeUserSession(sessionId);
            res.json({
                message: `Session ${sessionId} closed successfully`
            });
        } catch (error) {
            res.status(500).json({
                error: 'Failed to close session',
                message: error.message
            });
        }
    }
}