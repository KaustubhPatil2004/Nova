export class LocatorNotFoundError extends Error {
    context:string;
    testCase: string;
    constructor(message: string, context: string, testCase: string) {
        super(message);
        this.context = context;
        this.testCase = testCase;
    }
}

export class PlaywrightActionNotFoundError extends Error {
    action:string;
    testCase: string;
    constructor(message: string, action: string, testCase: string) {
        super(message);
        this.action = action;
        this.testCase = testCase;
    }
}

export class TestActionNotFoundError extends Error {
    actionId:string
    testCase: string;
    constructor(message: string, actionId: string, testCase: string) {
        super(message);
        this.actionId = actionId;
        this.testCase = testCase;
    }
}
