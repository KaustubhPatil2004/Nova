import { BadRequestException, Body, ConflictException, Controller, Get, Post } from "@nestjs/common";
import { ApiTags, ApiOperation, ApiResponse, ApiBody } from "@nestjs/swagger";
import { ContextService } from "../services/context.service";
import { CreateContextDto } from "../dtos/create-context.dto";
import { ContextResponseDto } from "../dtos/context-response.dto";

@ApiTags('context')
@Controller("context")
export class ContextController {
    constructor(private readonly contextService: ContextService) { }

    @Post()
    @ApiOperation({ summary: 'Create a new context', description: 'Creates a new context/scope for test actions' })
    @ApiBody({ type: CreateContextDto })
    @ApiResponse({ status: 201, description: 'Context created successfully' })
    @ApiResponse({ status: 400, description: 'Invalid context name' })
    @ApiResponse({ status: 409, description: 'Context already exists' })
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
    @ApiOperation({ summary: 'Get all contexts', description: 'Retrieves all available contexts' })
    @ApiResponse({ status: 200, description: 'Contexts retrieved successfully', schema: { example: { success: true, data: [], message: 'Contexts retrieved successfully', count: 0 } } })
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