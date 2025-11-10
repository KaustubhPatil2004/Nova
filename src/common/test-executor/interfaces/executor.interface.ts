export interface ExecutorConfig{
    headless: boolean;
    timeout?: number;
    slowMo: number;
    viewport?: { width: number; height: number };
    recordVideo?: boolean;
    videoDir?: string;

}