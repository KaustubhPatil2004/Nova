export interface PlaywrightActionDtoInterface {
    action: string,
    actionId: string,
    description: string,
    parameters: parameterInterface[] | null,
}

export interface parameterInterface {
    name: string,
    type: string,
    required: boolean,
    description: string,
}

export class PlaywrightActionDto implements PlaywrightActionDtoInterface {
    readonly action: string;
    readonly actionId: string;
    readonly description: string;
    readonly parameters: parameterInterface[] | null;
}

interface ComparisionOperator {
    value: string;
    label: string;
}

interface PlaywrightConditionDtoInterface {
    action:string,
    label:string,
    hasLocator: boolean,
    hasValue?: boolean,
}

export class PlaywrightConditionDto {
    comparisonOperators: ComparisionOperator[];
    conditionActions: PlaywrightConditionDtoInterface[];
}