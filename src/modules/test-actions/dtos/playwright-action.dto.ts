export interface PlaywrightActionDtoInterface {
    action: string,
    actionId: string,
    description: string,
    parameters: string[] | null,
}

export class PlaywrightActionDto implements PlaywrightActionDtoInterface {
    readonly action: string;
    readonly actionId: string;
    readonly description: string;
    readonly parameters: string[] | null;
}