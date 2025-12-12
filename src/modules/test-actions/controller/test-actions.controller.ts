import { Body, ConflictException, Controller, Get, HttpCode, NotFoundException, Param, Post } from "@nestjs/common";
import { TestActionsService } from "../services/test-actions.service";
import { TestActionSaveDto } from "../dtos/test-action-save.dto";
import { TestActionCreateDto } from "../dtos/test-action-create.dto";
import { TestActionUpdateDto } from "../dtos/test-action-update.dto";

@Controller("test-actions")
export class TestActionsController {
    constructor(private readonly testActionsService: TestActionsService) { }
    @Get("playwright/commands")
    async getPlaywrightActions() {
        return this.testActionsService.getAllPlaywrightActions();
    }
    
    @Get("playwright/conditions")
    async getPlaywrightConditions() {
        return this.testActionsService.getAllPlaywrightConditions();
    }

    @Post("save")
    async saveTestAction(@Body() testActionSaveDto: TestActionSaveDto) {
        try {
            const result = await this.testActionsService.saveTestAction(testActionSaveDto);
            return result;
        } catch (error) {
            if (error.statusCode && error.statusCode === 409) {
                throw new ConflictException(error.message);
            }
        }
    }

    @Post("create")
    async createTestAction(@Body() testActionCreateDto: TestActionCreateDto) {
        try {
            return this.testActionsService.createTestAction(testActionCreateDto);
        } catch (error) {
            if (error.statusCode && error.statusCode === 409) {
                throw new ConflictException(error.message);
            }
            else if (error.statusCode && error.statusCode === 404) {
                throw new NotFoundException(error.message);
            }
        }
    }

    @Post("update/:actionId")
    async updateTestAction(@Body() testActionUpdateDto: TestActionUpdateDto, @Param("actionId") actionId: string) {
        try {
            return await this.testActionsService.updateTestAction(testActionUpdateDto.id, testActionUpdateDto);
        } catch (error) {
            if (error.statusCode && error.statusCode === 409) {
                throw new ConflictException(error.message);
            }
            else if (error.statusCode && error.statusCode === 404) {
                throw new NotFoundException(error.message);
            }
        }
    }

    @Get("all")
    async getAllActions(){
        const data = await this.testActionsService.getAllTestActions();
        return {
            success: true,
            message: "Test actions retrieved successfully",
            data: data
        };
    }

    @Get(":actionId")
    async getTestActionById(@Param("actionId") actionId: string) {
        const action = await this.testActionsService.getTestActionById(actionId);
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
    async getActionsSummary(@Body() body: { actionIds: string[] }) {
        const actions = await this.testActionsService.getActionsSummary(body.actionIds);
        return {
            success: true,
            message: "Actions summary retrieved successfully",
            data: actions
        };
    }

    @Post("/summary/all")
    @HttpCode(200)
    async getAllActionsSummary() {
        const actions = await this.testActionsService.getActionsSummary(null);
        return {
            success: true,
            message: "Actions summary retrieved successfully",
            data: actions
        };
    }
}
