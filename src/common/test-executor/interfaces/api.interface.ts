export interface APIResponse<T>{
    status: number;
    data: T;
    headers: Record<string, string>;
    success: boolean;
    statusText: string;
    error?: any;
}