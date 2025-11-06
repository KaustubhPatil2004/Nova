import { Controller, Get } from "@nestjs/common";
import { TestActionsService } from "../services/test-actions.service";

@Controller("test-actions")
export class TestActionsController { 
    constructor(private readonly testActionsService: TestActionsService) {}
    @Get()
    async getTestAction() {
        return this.testActionsService.getAllPlaywrightActions();
    }
}