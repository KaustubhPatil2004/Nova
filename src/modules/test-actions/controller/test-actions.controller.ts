import { Body, ConflictException, Controller, Get, NotFoundException, Post } from "@nestjs/common";
import { TestActionsService } from "../services/test-actions.service";
import { TestActionSaveDto } from "../dtos/test-action-save.dto";
import { TestActionCreateDto } from "../dtos/test-action-create.dto";
import { TestActionUpdateDto } from "../dtos/test-action-update.dto";

@Controller("test-actions")
export class TestActionsController {
    constructor(private readonly testActionsService: TestActionsService) { }
    @Get()
    async getPlaywrightActions() {
        return this.testActionsService.getAllPlaywrightActions();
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
    async updateTestAction(@Body() testActionUpdateDto: TestActionUpdateDto) {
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

}
