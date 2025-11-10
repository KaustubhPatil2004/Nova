import { Injectable } from "@nestjs/common";
import { TestActionDocument, TestActionSchema } from "../schema/test-actions.schema";
import { InjectModel } from "@nestjs/mongoose/dist/common/mongoose.decorators";
import { Model } from "mongoose";
import playwrightActions from "../data/playwright-actions.json";
import { PlaywrightActionDto, PlaywrightActionDtoInterface } from "../dtos/playwright-action.dto";
import { TestActionSaveDto } from "../dtos/test-action-save.dto";

@Injectable()
export class TestActionsService {
    constructor(@InjectModel(TestActionSchema.name) private testActionModel: Model<TestActionDocument>) { }

    async getAllPlaywrightActions(): Promise<PlaywrightActionDto[]> {
        return playwrightActions.map(action => ({
            action: action.action,
            actionId: action.actionId,
            description: action.description,
            parameters: action.parameters?.map(param => ({
                name: param.name,
                type: param.type,
                required: param.required,
                description: param.description,
            })) || null
        }));
    }

    async saveTestAction(testActionSaveDto: TestActionSaveDto): Promise<any> {
        const existingAction = await this.testActionModel.findOne({ actionName: testActionSaveDto.actionName });
        if (existingAction) {
            throw {
                success: false,
                message: `Context with name "${existingAction.actionName}" already exists`,
                error: 'Conflict',
                statusCode: 409
            };
        }
        const newTestAction = new this.testActionModel(testActionSaveDto);
        newTestAction.isActive = true;
        newTestAction.createdBy = "tanmay";
        newTestAction.modifiedBy = "tanmay";
        return await newTestAction.save();
    }

    async getTestActionById(actionId: string): Promise<TestActionDocument | null> {
        return this.testActionModel.findOne({ _id: actionId }).exec();
    }
}