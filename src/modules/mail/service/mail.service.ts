import axios from "axios";
import { addUserTemplate, buildSuiteReportTemplate } from "../utils/template-builder";
import FormData from 'form-data';
import { genericTemplateData, TemplateDataDto } from "../dtos/template-data.dto";
import { Injectable } from "@nestjs/common";

@Injectable()
export class MailService {

    async sendSuiteReport(data: TemplateDataDto): Promise<any> {
        const sendMailUrl = "https://bfhldevapigw.healthrx.co.in/tech-digital-cockpit-be/sendMail/send-email";

        const html = buildSuiteReportTemplate(data);

        const form = new FormData();

        form.append('toRecipients', data.toRecipients);
        form.append('subject', `Suite Execution Report - ${data.suiteName} - ${data.status}`);
        form.append('mailBody', html);

        const response = await axios.post(
            sendMailUrl,
            form,
            { headers: { ...form.getHeaders() } }
        );
        return response.data;
    }

    async sendMail(data: genericTemplateData, type: "ADD_USER"): Promise<any> {
        const sendMailUrl = "https://bfhldevapigw.healthrx.co.in/tech-digital-cockpit-be/sendMail/send-email";
        let html = "";
        switch(type) {
            case "ADD_USER":
                html = addUserTemplate(data.data);
                break;
            default:
                html = data.data;
        }

       

        const form = new FormData();

        form.append('toRecipients', data.toRecipients);
        form.append('subject', `${data.subject}`);
        form.append('mailBody', html);

        const response = await axios.post(
            sendMailUrl,
            form,
            { headers: { ...form.getHeaders() } }
        );
        return response.data;
    }
}