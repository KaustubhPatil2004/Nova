import { Injectable, NotFoundException } from "@nestjs/common";
import { TestActionDocument, TestActionSchema } from "../schema/test-actions.schema";
import { InjectModel } from "@nestjs/mongoose/dist/common/mongoose.decorators";
import { Model } from "mongoose";
import playwrightActions from "../data/playwright-actions.json";
import playwrightConditions from "../data/playwright-conditions.json";
import { PlaywrightActionDto, PlaywrightConditionDto } from "../dtos/playwright-action.dto";
import { TestActionSaveDto } from "../dtos/test-action-save.dto";
import { TestActionCreateDto } from "../dtos/test-action-create.dto";
import { TestActionUpdateDto } from "../dtos/test-action-update.dto";
import { ContextService } from "src/modules/context/services/context.service";
import { TestActionSummaryDto } from "../dtos/test-action-summary.dto";
import { JwtPayload } from "src/auth/jwt-payload.interface";
import { TestActionOperationDto } from "../dtos/test-action-operation.dto";
import { PlaywrightStep } from "../schema/playwright-step.schema";
import { AccessControlService } from "src/common/test-executor/service/access-control.service";
import { LocatorService } from "src/modules/locators/services/locator.service";
import { ExportDataDto } from "../dtos/export-data.dto";

@Injectable()
export class TestActionsService {
    constructor(
        @InjectModel(TestActionSchema.name) private testActionModel: Model<TestActionDocument>,
        private readonly contextService: ContextService,
        private readonly accessControlService: AccessControlService,
        private readonly locatorService: LocatorService
    ) { }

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

    async getAllPlaywrightConditions(): Promise<PlaywrightConditionDto> {
        const comparisonOperators = playwrightConditions.comparisonOperators.map(operator => ({
            value: operator.value,
            label: operator.label,
        }));
        const conditionActions = playwrightConditions.conditionActions.map(condition => ({
            action: condition.action,
            label: condition.label,
            hasLocator: condition.hasLocator,
            hasValue: condition.hasValue,
        }));
        return {
            comparisonOperators,
            conditionActions
        };
    }


    async saveTestAction(testActionSaveDto: TestActionSaveDto, jwtPayload: JwtPayload): Promise<any> {
        const teamFilter = this.accessControlService.getTeamFilter(jwtPayload);
        const existingAction = await this.testActionModel.findOne({
            actionName: testActionSaveDto.actionName,
            ...teamFilter
        });
        if (existingAction) {
            throw {
                success: false,
                message: `Action with name "${existingAction.actionName}" already exists`,
                error: 'Conflict',
                statusCode: 409
            };
        }
        const { team, squad } = this.accessControlService.getActiveTeamSquad(jwtPayload);
        const newTestAction = new this.testActionModel(testActionSaveDto);
        newTestAction.isActive = true;
        newTestAction.createdBy = jwtPayload.email;
        newTestAction.modifiedBy = jwtPayload.email;
        newTestAction.squad = squad;
        newTestAction.team = team;
        return await newTestAction.save();
    }

    async getTestActionById(actionId: string, jwtPayload?: JwtPayload): Promise<TestActionDocument | null> {
        if (jwtPayload) {
            const teamFilter = this.accessControlService.getTeamFilter(jwtPayload);
            return this.testActionModel.findOne({
                _id: actionId,
                ...teamFilter
            }).exec();
        }
        return this.testActionModel.findOne({ _id: actionId }).exec();
    }

    async createTestAction(testActionCreateDto: TestActionCreateDto, jwtPayload: JwtPayload): Promise<{ id: string }> {
        const teamFilter = this.accessControlService.getTeamFilter(jwtPayload);
        const existingAction = await this.testActionModel.findOne({
            actionName: testActionCreateDto.actionName,
            ...teamFilter
        });
        if (existingAction) {
            throw {
                success: false,
                message: `Action with name "${existingAction.actionName}" already exists`,
                error: 'Conflict',
                statusCode: 409
            };
        }
        const savedContext = await this.contextService.getContextByName(testActionCreateDto.context, jwtPayload);
        if (!savedContext) {
            throw {
                success: false,
                message: `Action with name "${testActionCreateDto.context}" does not exist`,
                error: 'Not Found',
                statusCode: 404
            };
        }
        const { team, squad } = this.accessControlService.getActiveTeamSquad(jwtPayload);
        const newTestAction = new this.testActionModel(testActionCreateDto);
        newTestAction.isActive = true;
        newTestAction.createdBy = jwtPayload.email;
        newTestAction.modifiedBy = jwtPayload.email;
        newTestAction.squad = squad;
        newTestAction.team = team;
        const savedAction = await newTestAction.save();
        return { id: `${savedAction._id}` };
    }

    async updateTestAction(actionId: string, updateData: TestActionUpdateDto, jwtPayload: JwtPayload): Promise<TestActionDocument | null> {
        const savedContext = await this.contextService.getContextByName(updateData.context, jwtPayload);
        if (!savedContext) {
            throw {
                success: false,
                message: `Context with name "${updateData.context}" does not exist`,
                error: 'Not Found',
                statusCode: 404
            };
        }
        const teamFilter = this.accessControlService.getTeamFilter(jwtPayload);
        const existingAction = await this.testActionModel.findOne({
            actionName: updateData.actionName,
            ...teamFilter
        });
        if (existingAction && existingAction._id.toString() !== actionId) {
            throw {
                success: false,
                message: `Test Action with name "${updateData.actionName}" already exists`,
                error: 'Conflict',
                statusCode: 409
            };
        }
        const newTestAction: any = updateData;
        newTestAction.isActive = true;
        newTestAction.modifiedBy = jwtPayload.email;
        return this.testActionModel.findByIdAndUpdate(actionId, newTestAction, { new: true }).exec();
    }

    async getAllTestActions(jwtPayload: JwtPayload): Promise<TestActionDocument[]> {
        const teamFilter = this.accessControlService.getTeamFilter(jwtPayload);
        return this.testActionModel
            .find(teamFilter)
            .select({
                _id: 1,
                context: 1,
                actionName: 1,
                description: 1,
                isActive: 1,
                parameters: 1,
                createdAt: 1,
                modifiedAt: 1
            })
            .sort({ modifiedAt: -1 })
            .exec();
    }

    async getActionsSummary(actionIds: string[] | null, jwtPayload: JwtPayload): Promise<TestActionSummaryDto[]> {
        const teamFilter = this.accessControlService.getTeamFilter(jwtPayload);
        if (!actionIds || actionIds.length === 0) {
            return this.testActionModel
                .find(teamFilter)
                .select({
                    _id: 1,
                    actionName: 1,
                    parameters: 1
                })
                .exec();
        }
        return this.testActionModel
            .find({
                _id: { $in: actionIds },
                ...teamFilter
            })
            .select({
                _id: 1,
                actionName: 1,
                parameters: 1
            })
            .exec();
    }
    async cloneTestAction(
        dto: TestActionOperationDto,
        jwtPayload: JwtPayload
    ) {
        const sourceAction = await this.testActionModel.findById(dto.id);

        if (!sourceAction || !this.accessControlService.hasTeamAccess(jwtPayload, sourceAction.team)) {
            throw {
                success: false,
                message: 'Source action not found',
                error: 'Not Found',
                statusCode: 404
            };
        }

        const { team, squad } = this.accessControlService.getActiveTeamSquad(jwtPayload);

        // Prevent duplicate name in same context
        const duplicate = await this.testActionModel.findOne({
            actionName: dto.actionName,
            context: sourceAction.context,
            isActive: true,
            team: team
        });

        if (duplicate) {
            throw {
                success: false,
                message: `Test Action with name already exists`,
                error: 'Conflict',
                statusCode: 409
            };
        }

        // ✅ Convert to plain object
        const sourceObj = sourceAction.toObject() as Partial<typeof sourceAction>;

        // ✅ Remove Mongo identifiers
        delete sourceObj._id;
        delete sourceObj.__v;

        // ✅ Create fresh cloned action
        const newTestAction = new this.testActionModel({
            ...sourceObj,

            // 🔁 OVERRIDES
            actionName: dto.actionName,                     // NEW NAME
            description: dto.description ?? sourceObj.description,
            isActive: true,

            createdAt: new Date(),
            modifiedAt: new Date(),
            createdBy: jwtPayload.email,
            modifiedBy: jwtPayload.email,
            squad: squad,
            team: team,
        });

        await newTestAction.save();

        return {
            success: true,
            message: 'Test action cloned successfully',
            data: {
                _id: newTestAction._id,
                actionName: newTestAction.actionName,
            },
        };
    }


    async deleteTestAction(actionId: string, jwtPayload: JwtPayload) {
        const teamFilter = this.accessControlService.getTeamFilter(jwtPayload);
        const action = await this.testActionModel.findOne({
            _id: actionId,
            ...teamFilter
        });

        if (!action) {
            throw { statusCode: 404, message: 'Test action not found' };
        }
        await action.deleteOne();
        return {
            success: true,
            message: 'Test action deleted successfully'
        };
    }

    async getActionStepById(actionId: string): Promise<PlaywrightStep[] | null> {
        const action = await this.testActionModel.findById(actionId);
        if (!action) {
            throw { statusCode: 404, message: 'Test action not found' };
        }
        return action.steps;
    }

    async exportAction(actionId: string, jwtPayload: JwtPayload) {
        const teamFilter = this.accessControlService.getTeamFilter(jwtPayload);
        const action = await this.testActionModel.findOne({
            _id: actionId,
            ...teamFilter
        });
        if (!action) {
            throw new NotFoundException(`Test action with id ${actionId} not found`);
        }
        const locators = await this.locatorService.findLocatorsByContext(action.context, jwtPayload);

        const exportData: ExportDataDto[] = action.steps.map(step => {
            const exportStep: ExportDataDto = {
                stepOrder: step.stepOrder,
                action: step.action || "",
                actionId: step.actionId || "" 
            };
            const locatorInStep = step.parameters?.find(param => param.name === 'locator')
            if (locatorInStep) {
                const locatorDetails = locators?.locators.find(loc => loc.locatorName === locatorInStep.value);
                if (locatorDetails) {
                    exportStep.locator = {
                        name: locatorDetails.locatorName,
                        value: locatorDetails.locators.find(loc => loc.type === "xpath" || loc.type === "css")?.locator || ""
                    };
                }
            }
            return exportStep;
        });

        return exportData;
    }
}