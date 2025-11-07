export class TestActionStepDto {
    stepOrder: number;
    action: string;
    actionId: string;
    parameters: {
        [key: string]: any;
    };
    timestamp: string;
}