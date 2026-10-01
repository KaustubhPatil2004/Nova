import { Injectable } from "@nestjs/common";
import axios from "axios";

@Injectable()
export class AzurePipelineService {
    async triggerPipeline(suiteId: string, triggerType: 'MANUAL' | 'CRON'): Promise<{ pipelineId: string; message: string }> {
        const pipelineId = `7297`;
        const organization = "BFHL";
        const project = "eBH";
        const pat = process.env.AZURE_PAT;
        if (!pat) {
            console.error("AZURE_PAT is not configured — cannot authenticate with Azure DevOps.");
            return {
                pipelineId: "",
                message: "Failed to trigger pipeline: AZURE_PAT environment variable is not set"
            };
        }
        const auth = Buffer.from(`:${pat}`).toString("base64");
        try {
            const response = await axios.post(
                `https://dev.azure.com/${organization}/${project}/_apis/pipelines/${pipelineId}/runs?api-version=7.0`,
                {
                    resources: {
                        repositories: {
                            self: {
                                refName: "refs/heads/main"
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

            // A failed/invalid PAT doesn't always surface as a 4xx — Azure DevOps can respond
            // 200 with its interactive HTML sign-in page instead of run JSON (axios then never
            // throws). Treat anything that isn't a real run object as a failure rather than
            // reporting false success with an undefined pipelineId.
            const runId = response.data?.id;
            const isValidRunId = (typeof runId === 'number' && Number.isFinite(runId))
                || (typeof runId === 'string' && runId.trim() !== '');
            if (!response.data || typeof response.data !== 'object' || !isValidRunId) {
                console.error("Azure DevOps did not return a valid pipeline run — likely an authentication failure (invalid/expired/missing AZURE_PAT or insufficient scope).");
                return {
                    pipelineId: "",
                    message: "Failed to trigger pipeline: unexpected response from Azure DevOps (check AZURE_PAT validity/scope)"
                };
            }

            console.log("Pipeline triggered successfully. Run ID:", response.data.id);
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