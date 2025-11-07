import { BadRequestException, Body, ConflictException, Controller, Get, Post } from "@nestjs/common";
import { ContextService } from "../services/context.service";
import { CreateContextDto } from "../dtos/create-context.dto";
import { ContextResponseDto } from "../dtos/context-response.dto";

@Controller("context")
export class ContextController {
    constructor(private readonly contextService: ContextService) { }

    @Post()
    async createContext(@Body() body: CreateContextDto) {
        if (!body.name?.trim()) {
            throw new BadRequestException('Context name is required');
        }
        try {
            const context = await this.contextService.createContext(body);
            return {
                success: true,
                data: context,
                message: 'Context created successfully'
            };
        } catch (error) {
            if(error.statusCode && error.message) {
                throw new ConflictException({
                    success: false,
                    message: error.message,
                    error: error.error || 'Conflict',
                    statusCode: error.statusCode || 409
                });
            }
            throw error;
        }
    }

    @Get()
    async getAllContexts() {
        const contexts = await this.contextService.getAllContexts();
        return {
            success: true,
            data: contexts,
            message: contexts.length > 0 ? 'Contexts retrieved successfully' : 'No contexts found',
            count: contexts.length
        };
    }
}