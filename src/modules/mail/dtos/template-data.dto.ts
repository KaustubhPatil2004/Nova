export interface TestCaseResult {
  name: string;
  status: 'Passed' | 'Failed' | string;
  reportUrl: string;
}

export interface TemplateDataDto {
  suiteName: string;
  buildId: string;
  status: 'PASSED' | 'FAILED' | string;
  passed: number;
  failed: number;
  toRecipients: string;
  testCases: TestCaseResult[];
  triggerType: string;
  team: string;
  squad: string;
  detailedReportUrl: string;
}

export interface genericTemplateData {
  subject: string;
  toRecipients: string;
  data:any;
}