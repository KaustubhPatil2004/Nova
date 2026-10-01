import axios from "axios";
import { addUserTemplate, buildSuiteReportTemplate } from "../utils/template-builder";
import { genericTemplateData, TemplateDataDto } from "../dtos/template-data.dto";
import { Injectable } from "@nestjs/common";

const SEND_MAIL_URL = "https://bfhldevapigw.healthrx.co.in/threshold-controller-automation/send-email";

@Injectable()
export class MailService {

    private async sendEmail(to: string, subject: string, html: string): Promise<any> {
        // No fallback literal here on purpose — a live gateway key has no business living in
        // source control. Fail loudly if it's missing rather than silently authenticating with
        // a checked-in credential.
        const apiKey = process.env.THRESHOLD_MAIL_API_KEY;
        if (!apiKey) {
            throw new Error("THRESHOLD_MAIL_API_KEY environment variable is not set");
        }

        const response = await axios.post(
            SEND_MAIL_URL,
            { to, cc: "", subject, html },
            { headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey } }
        );
        return response.data;
    }

    async sendSuiteReport(data: TemplateDataDto): Promise<any> {
        const html = buildSuiteReportTemplate(data);
        return this.sendEmail(
            data.toRecipients,
            `Suite Execution Report - ${data.suiteName} - ${data.status}`,
            html
        );
    }

    async sendMail(data: genericTemplateData, type: "ADD_USER"): Promise<any> {
        let html = "";
        switch(type) {
            case "ADD_USER":
                html = addUserTemplate(data.data);
                break;
            default:
                html = data.data;
        }
        return this.sendEmail(data.toRecipients, `${data.subject}`, html);
    }
}