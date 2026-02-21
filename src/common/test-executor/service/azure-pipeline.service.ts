import { Injectable } from "@nestjs/common";
import axios from "axios";

@Injectable()
export class AzurePipelineService {
    async triggerPipeline(suiteId: string, triggerType: 'MANUAL' | 'CRON'): Promise<{ pipelineId: string; message: string }> {
        const pipelineId = `7297`;
        const organization = "BFHL";
        const project = "eBH";
        const pat = process.env.AZURE_PAT!;
        const auth = Buffer.from(`:${pat}`).toString("base64");
        try {
            const response = await axios.post(
                `https://dev.azure.com/${organization}/${project}/_apis/pipelines/${pipelineId}/runs?api-version=7.0`,
                {
                    resources: {
                        repositories: {
                            self: {
                                refName: "refs/heads/feature/test_suites"
                            }
                        }
                    },
                    templateParameters: {
                        testSuiteId: suiteId,
                        timeoutMinutes: 120,
                        triggerType: triggerType
                    }
                },
                {
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Basic ${auth}`
                    }
                }
            );

            console.log("Pipeline triggered successfully");
            console.log("Run ID:", response.data.id);
            return{
                pipelineId: response.data.id,
                message: "Pipeline triggered successfully"
            }
        } catch (error: any) {
            console.error("Failed:", error.response?.data || error.message);
            return{
                pipelineId: "",
                message: `Failed to trigger pipeline: ${error.response?.data?.message || error.message}`
            }
        }
    }
}