import { Body, ConflictException, Controller, Get, Post } from "@nestjs/common";
import { TestActionsService } from "../services/test-actions.service";
import { TestActionSaveDto } from "../dtos/test-action-save.dto";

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
            if(error.statusCode && error.statusCode === 409) {
                throw new ConflictException(error.message);
            }
        }
    }
}