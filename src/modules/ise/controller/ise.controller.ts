import { Controller, Get, Query, Res } from "@nestjs/common";
import type { Response } from 'express';
import { IseService } from "../services/ise.service";
import { BrowserSessionDto } from "../dtos/browser-session.dto";

@Controller("ise")
export class IseController {
    constructor(private readonly iseService: IseService) { }

    @Get('start')
    async startSession(@Query() sessionDto: BrowserSessionDto, @Res() res: Response,) {
        try {
            const result = await this.iseService.startBrowserSession(sessionDto);
            res.send(`Session started with viewport ${result.width}x${result.height}`);
        } catch (error) {
            res.status(500).send('Failed to start session: ' + error.message);
        }
    }

    @Get('status')
    getSessionStatus() {
        return this.iseService.getSessionStatus();
    }
}