import { Injectable } from '@nestjs/common';
import { ExecutionContext } from '../interfaces/executor.interface';
import { StatementCondition, ConditionItem } from 'src/modules/test-actions/schema/playwright-step.schema';
import { stepExecutor } from '../utils/executor.utils';
import { ActionUtils } from '../utils/action.utils';
import { AssertionUtils } from '../utils/assertion.utils';
import { CommonUtils } from '../utils/common.utils';
import { APIUtils } from '../utils/api.utils';

@Injectable()
export class ConditionEvaluatorService {
    constructor(
        private readonly actionUtils: ActionUtils,
        private readonly assertionUtils: AssertionUtils
    ) { }

    async evaluate(condition: StatementCondition, context: ExecutionContext): Promise<boolean> {
        if (condition.type === "SIMPLE") {
            return await this.evaluateConditionItem(condition.conditions[0], context);
        } else if (condition.type === "COMPOUND") {
            const results: boolean[] = [];
            for (const condItem of condition.conditions) {
                const conditionResult = await this.evaluateConditionItem(condItem, context);
                results.push(conditionResult);
            }

            if (condition.operator === "AND") {
                return results.every(res => res === true);
            } else if (condition.operator === "OR") {
                return results.some(res => res === true);
            } else {
                throw new Error(`Unsupported operator in COMPOUND condition: ${condition.operator}`);
            }
        }
        return false;
    }

    async evaluateConditionItem(conditionItem: ConditionItem, context: ExecutionContext): Promise<boolean> {
        switch (conditionItem.conditionType) {
            case "EXPRESSION":
                return this.evaluateExpression(conditionItem, context);
            case "ACTION":
                return this.evaluateAction(conditionItem, context);
            default:
                throw new Error(`Unsupported condition type: ${conditionItem.conditionType}`);
        }
    }

    private async evaluateExpression(conditionItem: ConditionItem, context: ExecutionContext): Promise<boolean> {
        let rightOperandValue = conditionItem.rightOperandType === "PARAMETER"
            ? CommonUtils.getParameterValue({ name: conditionItem.rightOperand || "", type: "PARAMETER", value: conditionItem.rightOperand }, context)
            : conditionItem.rightOperand || "";
        let leftOperandValue = conditionItem.leftOperandType === "PARAMETER"
            ? CommonUtils.getParameterValue({ name: conditionItem.leftOperand || "", type: "PARAMETER", value: conditionItem.leftOperand }, context)
            : conditionItem.leftOperand || "";
        if(rightOperandValue.includes("->")) {
            rightOperandValue = await APIUtils.parseApiResponse(rightOperandValue, context);
        }
        if(leftOperandValue.includes("->")) {
            leftOperandValue = await APIUtils.parseApiResponse(leftOperandValue, context);
        }
        const comparison = conditionItem.comparison;
        switch (comparison) {
            case "==":
                return leftOperandValue == rightOperandValue;
            case "!=":
                return leftOperandValue != rightOperandValue;
            case ">":
                return Number(leftOperandValue) > Number(rightOperandValue);
            case "<":
                return Number(leftOperandValue) < Number(rightOperandValue);
            case ">=":
                return Number(leftOperandValue) >= Number(rightOperandValue);
            case "<=":
                return Number(leftOperandValue) <= Number(rightOperandValue);
            case "contains":
                return leftOperandValue.includes(rightOperandValue);
            case "exists":
                return leftOperandValue !== undefined && leftOperandValue !== null && leftOperandValue !== "";
            case "not_exists":
                return leftOperandValue === undefined || leftOperandValue === null || leftOperandValue === "";
            default:
                throw new Error(`Unsupported comparison operator: ${comparison}`);
        }
    }

    private async evaluateAction(conditionItem: ConditionItem, context: ExecutionContext): Promise<boolean> {
        const locatorName = conditionItem.parameters?.find(p => p.name === "locator") || { name: "locator", value: "" };
        const valueParam = conditionItem.parameters?.find(p => p.name === "value") || { name: "value", value: "" };
        const value = valueParam.type === "PARAMETER" ? CommonUtils.getParameterValue({ name: valueParam.value, type: "PARAMETER", value: "" }, context) : valueParam.value || "";
        const negate = conditionItem.negate || false;
        switch (conditionItem.action) {
            case 'textEquals':
                const text = await stepExecutor(context.page, CommonUtils.getLocatorsByName(context.locators!, locatorName.value), this.actionUtils.getText.bind(this.actionUtils));
                return this.checkAndNegate(text === value, negate);
            case 'isVisible':
                try {
                    await stepExecutor(context.page, CommonUtils.getLocatorsByName(context.locators!, locatorName.value), this.assertionUtils.assertVisible.bind(this.assertionUtils));
                    return this.checkAndNegate(true, negate);
                } catch {
                    return this.checkAndNegate(false, negate);
                }
            case 'isEnabled':
                try {
                    await stepExecutor(context.page, CommonUtils.getLocatorsByName(context.locators!, locatorName.value), this.assertionUtils.assertIsEnabled.bind(this.assertionUtils));
                    return this.checkAndNegate(true, negate);
                }
                catch {
                    return this.checkAndNegate(false, negate);
                }
            case 'textContains':
                try{
                    const actualText = await stepExecutor(context.page, CommonUtils.getLocatorsByName(context.locators!, locatorName.value), this.actionUtils.getText.bind(this.actionUtils));
                    return this.checkAndNegate(actualText.includes(value), negate);
                }
                catch{
                    return this.checkAndNegate(false, negate);
                }
            case 'isSelected':
                try {
                    const isSelected = await stepExecutor(context.page, CommonUtils.getLocatorsByName(context.locators!, locatorName.value), this.actionUtils.isSelected.bind(this.actionUtils));
                    return this.checkAndNegate(isSelected, negate);
                } catch {
                    return this.checkAndNegate(false, negate);
                }
            default:
                throw new Error(`Unsupported action in condition item: ${conditionItem.action}`);
        }
    }


    private checkAndNegate(result: boolean, negate: boolean): boolean {
        return negate ? !result : result;
    }
}