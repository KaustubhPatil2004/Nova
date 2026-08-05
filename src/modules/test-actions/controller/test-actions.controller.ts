import { Body, ConflictException, Controller, Get, HttpCode, NotFoundException, Param, Post, Req } from "@nestjs/common";
import { ApiTags, ApiOperation, ApiResponse, ApiParam, ApiBody } from "@nestjs/swagger";
import { TestActionsService } from "../services/test-actions.service";
import { TestActionSaveDto } from "../dtos/test-action-save.dto";
import { TestActionCreateDto } from "../dtos/test-action-create.dto";
import { TestActionUpdateDto } from "../dtos/test-action-update.dto";
import { JwtPayload } from "src/auth/jwt-payload.interface";
import { TestActionOperationDto } from "../dtos/test-action-operation.dto";

@ApiTags('test-actions')
@Controller("test-actions")
export class TestActionsController {
    constructor(private readonly testActionsService: TestActionsService) { }
    
    @Get('export/:actionId')
    @ApiOperation({
        summary: 'Export test actions',
        description: 'Exports specified test actions as JSON file'
    })
    @ApiBody({
        description: 'Array of action IDs to export',
        type: [String]
    })
    async exportAction(@Param('actionId') actionId: string, @Req() req: any) {
        const jwtPayload = req.user as JwtPayload;
        const actions = await this.testActionsService.exportAction(actionId, jwtPayload);
        return {
            success: true,
            message: "Test actions exported successfully",
            data: actions
        };
    }

    
    @Get("playwright/commands")
    @ApiOperation({
        summary: 'Get Playwright commands',
        description: 'Retrieves all available Playwright action commands (click, type, navigate, etc.)'
    })
    @ApiResponse({
        status: 200,
        description: 'Successfully retrieved Playwright commands',
        schema: {
            example: [
                { name: 'click', category: 'interaction', params: ['selector'] },
                { name: 'fill', category: 'interaction', params: ['selector', 'value'] }
            ]
        }
    })
    async getPlaywrightActions() {
        return this.testActionsService.getAllPlaywrightActions();
    }

    @Get("playwright/conditions")
    @ApiOperation({
        summary: 'Get Playwright conditions',
        description: 'Retrieves all available Playwright conditions for assertions (isVisible, hasText, etc.)'
    })
    @ApiResponse({
        status: 200,
        description: 'Successfully retrieved Playwright conditions',
        schema: {
            example: [
                { name: 'toBeVisible', category: 'visibility' },
                { name: 'toHaveText', category: 'content' }
            ]
        }
    })
    async getPlaywrightConditions() {
        return this.testActionsService.getAllPlaywrightConditions();
    }

    @Post("save")
    @ApiOperation({
        summary: 'Save test action',
        description: 'Saves a test action to the database'
    })
    @ApiBody({ type: TestActionSaveDto })
    @ApiResponse({
        status: 201,
        description: 'Test action saved successfully'
    })
    @ApiResponse({ status: 409, description: 'Test action already exists' })
    async saveTestAction(@Body() testActionSaveDto: TestActionSaveDto, @Req() req: any) {
        try {
            const jwtPayload = req.user as JwtPayload;
            const result = await this.testActionsService.saveTestAction(testActionSaveDto, jwtPayload);
            return result;
        } catch (error : any) {
            if (error.statusCode && error.statusCode === 409) {
                throw new ConflictException(error.message);
            }
        }
    }

    @Post("create")
    @ApiOperation({
        summary: 'Create test action',
        description: 'Creates a new test action with specified name, context, and description'
    })
    @ApiBody({ type: TestActionCreateDto })
    @ApiResponse({
        status: 201,
        description: 'Test action created successfully',
        schema: {
            example: {
                success: true,
                message: 'Test action created successfully',
                data: { _id: '507f1f77bcf86cd799439011', actionName: 'Click Login Button' }
            }
        }
    })
    @ApiResponse({ status: 409, description: 'Test action already exists' })
    @ApiResponse({ status: 404, description: 'Context not found' })
    async createTestAction(@Body() testActionCreateDto: TestActionCreateDto, @Req() req: any) {
        const jwtPayload = req.user as JwtPayload;
        try {
            return this.testActionsService.createTestAction(testActionCreateDto, jwtPayload);
        } catch (error : any) {
            if (error.statusCode && error.statusCode === 409) {
                throw new ConflictException(error.message);
            }
            else if (error.statusCode && error.statusCode === 404) {
                throw new NotFoundException(error.message);
            }
        }
    }

    @Post("update/:actionId")
    @ApiOperation({
        summary: 'Update test action',
        description: 'Updates an existing test action'
    })
    @ApiParam({
        name: 'actionId',
        description: 'Test action ID',
        example: '507f1f77bcf86cd799439011'
    })
    @ApiBody({ type: TestActionUpdateDto })
    @ApiResponse({
        status: 200,
        description: 'Test action updated successfully'
    })
    @ApiResponse({ status: 404, description: 'Test action not found' })
    @ApiResponse({ status: 409, description: 'Update conflict' })
    async updateTestAction(@Body() testActionUpdateDto: TestActionUpdateDto, @Param("actionId") actionId: string, @Req() req: any) {
        const jwtPayload = req.user as JwtPayload;
        try {
            return await this.testActionsService.updateTestAction(testActionUpdateDto.id, testActionUpdateDto, jwtPayload);
        } catch (error : any) {
            if (error.statusCode && error.statusCode === 409) {
                throw new ConflictException(error.message);
            }
            else if (error.statusCode && error.statusCode === 404) {
                throw new NotFoundException(error.message);
            }
        }
    }

    @Get("all")
    @ApiOperation({
        summary: 'Get all test actions',
        description: 'Retrieves all test actions from the database'
    })
    @ApiResponse({
        status: 200,
        description: 'Successfully retrieved all test actions',
        schema: {
            example: {
                success: true,
                message: 'Test actions retrieved successfully',
                data: []
            }
        }
    })
    async getAllActions(@Req() req: any) {
        const jwtPayload = req.user as JwtPayload;
        const data = await this.testActionsService.getAllTestActions(jwtPayload);
        return {
            success: true,
            message: "Test actions retrieved successfully",
            data: data
        };
    }

    @Get(":actionId")
    @ApiOperation({
        summary: 'Get test action by ID',
        description: 'Retrieves a specific test action by its ID'
    })
    @ApiParam({
        name: 'actionId',
        description: 'Test action ID',
        example: '507f1f77bcf86cd799439011'
    })
    @ApiResponse({
        status: 200,
        description: 'Successfully retrieved test action',
        schema: {
            example: {
                success: true,
                message: 'Test action retrieved successfully',
                data: {}
            }
        }
    })
    @ApiResponse({ status: 404, description: 'Test action not found' })
    async getTestActionById(@Param("actionId") actionId: string, @Req() req: any) {
        const jwtPayload = req.user as JwtPayload;
        const action = await this.testActionsService.getTestActionById(actionId, jwtPayload);
        if (!action) {
            throw new NotFoundException(`Action with id "${actionId}" not found`);
        }
        return {
            success: true,
            message: "Test action retrieved successfully",
            data: action
        };
    }

    @Post("/summary")
    @HttpCode(200)
    @ApiOperation({
        summary: 'Get actions summary',
        description: 'Retrieves summary information for specific test actions by their IDs'
    })
    @ApiBody({
        description: 'Array of action IDs',
        schema: {
            example: {
                actionIds: ['507f1f77bcf86cd799439011', '507f1f77bcf86cd799439012']
            }
        }
    })
    @ApiResponse({
        status: 200,
        description: 'Successfully retrieved actions summary',
        schema: {
            example: {
                success: true,
                message: 'Actions summary retrieved successfully',
                data: []
            }
        }
    })
    async getActionsSummary(@Body() body: { actionIds: string[] }, @Req() req: any) {
        const jwtPayload = req.user as JwtPayload;
        const actions = await this.testActionsService.getActionsSummary(body.actionIds, jwtPayload);
        return {
            success: true,
            message: "Actions summary retrieved successfully",
            data: actions
        };
    }

    @Post("/summary/all")
    @HttpCode(200)
    @ApiOperation({
        summary: 'Get all actions summary',
        description: 'Retrieves summary information for all test actions'
    })
    @ApiResponse({
        status: 200,
        description: 'Successfully retrieved all actions summary',
        schema: {
            example: {
                success: true,
                message: 'Actions summary retrieved successfully',
                data: []
            }
        }
    })
    async getAllActionsSummary(@Req() req: any) {
        const jwtPayload = req.user as JwtPayload;
        const actions = await this.testActionsService.getActionsSummary(null, jwtPayload);
        return {
            success: true,
            message: "Actions summary retrieved successfully",
            data: actions
        };
    }

    @Post('clone')
    @ApiOperation({
        summary: 'Clone test action',
        description: 'Clones an existing test action using action ID'
    })
    @ApiBody({ type: TestActionOperationDto })
    @ApiResponse({ status: 201, description: 'Test action cloned successfully' })
    @ApiResponse({ status: 404, description: 'Source action not found' })
    @ApiResponse({ status: 409, description: 'Action name already exists' })
    async cloneTestAction(
        @Body() dto: TestActionOperationDto,
        @Req() req: any
    ) {
        const jwtPayload = req.user as JwtPayload;

        if (!dto.actionName) {
            throw new ConflictException('actionName is required for cloning');
        }

        try {
            return await this.testActionsService.cloneTestAction(dto, jwtPayload);
        } catch (error : any) {
            if (error.statusCode === 404) {
                throw new NotFoundException(error.message);
            }
            if (error.statusCode === 409) {
                throw new ConflictException(error.message);
            }
            throw error;
        }
    }

    @Post('delete')
    @ApiOperation({
        summary: 'Delete test action',
        description: 'Deletes a test action using ID'
    })
    @ApiBody({ type: TestActionOperationDto })
    @ApiResponse({ status: 200, description: 'Test action deleted successfully' })
    @ApiResponse({ status: 404, description: 'Test action not found' })
    async deleteTestAction(
        @Body() dto: TestActionOperationDto,
        @Req() req: any
    ) {
        const jwtPayload = req.user as JwtPayload;

        try {
            return await this.testActionsService.deleteTestAction(dto.id, jwtPayload);
        } catch (error : any) {
            if (error.statusCode === 404) {
                throw new NotFoundException(error.message);
            }
            throw error;
        }
    }

}
