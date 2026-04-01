import { Injectable, Logger } from "@nestjs/common";
import { ReportingArcBody } from "../dtos/arc-report.dto";

@Injectable()
export class TestReportService {
    private readonly logger = new Logger(TestReportService.name);

    async reportingArcFunc(reportingArcBody: ReportingArcBody) {
        try {
            const response = await fetch(
                'https://dev-api.healthrx.co.in/automation-suite-statusreport-be/api/execution/insertData',
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        test_date: reportingArcBody.test_date,
                        environment: reportingArcBody.environment,
                        team_name: reportingArcBody.team_name,
                        squad_name: reportingArcBody.squad_name,
                        suite_name: reportingArcBody.suite_name,
                        total_tc: reportingArcBody.total_tc,
                        total_pass_tc: reportingArcBody.total_pass_tc,
                        total_failed_tc: reportingArcBody.total_failed_tc,
                        skipped_tc: reportingArcBody.skipped_tc,
                        azure_link: reportingArcBody.azure_link,
                        source: reportingArcBody.source,
                        company: reportingArcBody.company,
                    }),
                },
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data?.message || `HTTP error ${response.status}`);
            }

            this.logger.log(`ARC report for ${reportingArcBody.team_name}/${reportingArcBody.squad_name} submitted successfully`);
            return {
                success: true,
                message: `ARC report for ${reportingArcBody.team_name}/${reportingArcBody.squad_name} submitted successfully`,
                data,
            };
        } catch (error: any) {
            this.logger.error(`Failed to submit ARC report for ${reportingArcBody.team_name}/${reportingArcBody.squad_name}:`, error.message);
            return {
                success: false,
                message: `Failed to submit ARC report for ${reportingArcBody.team_name}/${reportingArcBody.squad_name}: ${error.message}`,
            };
        }
    }
}
