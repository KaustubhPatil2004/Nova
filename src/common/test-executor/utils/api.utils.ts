import { ApiModel } from "src/modules/api/schema/api.schema";
import { APIResponse } from "../interfaces/api.interface";
import { CommonUtils } from "./common.utils";
import { ExecutionContext } from "../interfaces/executor.interface";

export class APIUtils {
    static async getApiResponse(apiData: ApiModel, executionContext): Promise<APIResponse<any>> {
        let url = apiData.url;
        const method = apiData.method;
        let headers: Record<string, string> = {};

        if(url.includes("{{$") && url.includes("}}")) {
            const splitValues = url.split("}}");
            let finalValue = "";
            for (const splitValue of splitValues) {
                let tempValue = splitValue;
                if (splitValue.includes("{{$")) {
                    tempValue = splitValue.split("{{$")[1];
                    finalValue = CommonUtils.getParameterValue({ value: tempValue.replace("}}", ""), name: tempValue.replace("}}", ""), type: "PARAMETER" }, executionContext);
                    url = url.replace(`{{$${tempValue}}}`, finalValue);
                }
            }
        }

        for (const header of apiData.headers) {
            console.log('Processing header:', header);
            if (header.value.isParameter || header.value.value.includes("->") || header.value.value.startsWith("{{$")) {
                let headerValue = header.value.value;
                if (headerValue.includes("{{$") && headerValue.includes("}}")) {
                    const splitValues = headerValue.split("{{$");
                    let finalHeaderValue = "";
                    for (const splitValue of splitValues) {
                        let tempValue = splitValue;
                        if (splitValue.includes("}}")) {
                            tempValue = splitValue.split("}}")[0];
                        }
                        if (tempValue.includes("->")) {
                            console.log('Parsing API response for header value');
                            finalHeaderValue += await APIUtils.parseApiResponse(tempValue, executionContext);
                            // headers[header.key] = await APIUtils.parseApiResponse(header.value.value, executionContext);
                            console.log(`Parsed header ${header.key}: ${headers[header.key]}`);
                        } else {
                            console.log('Getting parameter value for header value');
                            // headers[header.key] = CommonUtils.getParameterValue({ value: header.value.value.replace("{{$", "").replace("}}", ""), name: header.value.value.replace("{{$", "").replace("}}", ""), type: "PARAMETER" }, executionContext);
                            finalHeaderValue += CommonUtils.getParameterValue({ value: tempValue.replace("}}", ""), name: tempValue.replace("}}", ""), type: "PARAMETER" }, executionContext);
                        }
                    }
                    headers[header.key] = finalHeaderValue;
                }
                else {
                    console.log('Header value is parameter or API response reference');
                    if (header.value.value.includes("->")) {
                        console.log('Parsing API response for header value');
                        headers[header.key] = await APIUtils.parseApiResponse(header.value.value, executionContext);
                        console.log(`Parsed header ${header.key}: ${headers[header.key]}`);
                    } else {
                        console.log('Getting parameter value for header value');
                        headers[header.key] = CommonUtils.getParameterValue({ value: header.value.value.replace("{{$", "").replace("}}", ""), name: header.value.value.replace("{{$", "").replace("}}", ""), type: "PARAMETER" }, executionContext);
                    }
                }
            } else {
                console.log('Header value is static');
                headers[header.key] = header.value.value;
            }
        }
        console.log('Final headers:', headers);
        const requestType = apiData.requestType;
        headers['Content-Type'] = requestType;
        let requestBody: any = apiData.body.raw;
        if (requestBody) {
            const parameters = requestBody.match(/{{(\$.*?)}}/g);
            if (parameters) {
                parameters.forEach(param => {
                    const paramName = param.replace('{{$', '').replace('}}', '');
                    let paramValue: string = "";
                    if (paramName.includes("->")) {
                        const variableParts = paramName.split("->");
                        const apiResponseParameterName = variableParts[0];
                        const apiResponse = CommonUtils.getParameterValue({ name: apiResponseParameterName, value: apiResponseParameterName, type: "PARAMETER" }, executionContext);
                        if (apiResponse) {
                            let parsedResponse = JSON.parse(apiResponse);
                            for (let i = 1; i < variableParts.length; i++) {
                                const part = variableParts[i].trim();
                                if (parsedResponse.hasOwnProperty(part)) {
                                    paramValue = parsedResponse[part];
                                }
                                parsedResponse = parsedResponse[part];
                            }
                        }
                    }
                    else {
                        paramValue = CommonUtils.getParameterValue({ value: paramName, name: paramName, type: "PARAMETER" }, executionContext);
                    }
                    const isNumber = paramValue.trim() !== '' && !isNaN(Number(paramValue));
                    requestBody = requestBody.replace(param, (requestType === 'application/xml') ? paramValue : `"${paramValue}"`);
                });
            }
            if (requestType === 'application/json') {
                requestBody = JSON.parse(requestBody);
            }
            else if (requestType === 'multipart/form-data') {
                // Don't set Content-Type header for multipart/form-data
                // FormData will set it with boundary automatically
                delete headers['Content-Type'];

                const formData = new FormData();
                const bodyData = apiData.body.structured as any;

                if (bodyData && bodyData.fields) {
                    Object.entries(bodyData.fields).forEach(([key, field]: [string, any]) => {
                        let value = field.value;

                        if (field.isParameter) {
                            value = CommonUtils.getParameterValue({
                                value: field.value,
                                name: field.value,
                                type: "PARAMETER"
                            }, executionContext);
                        }

                        if (field.isFile) {
                            // Handle file upload - value should be file path or blob
                            // For now, just append as text
                            formData.append(key, value);
                        } else {
                            formData.append(key, value);
                        }
                    });
                }

                requestBody = formData;

            }
        }
        const response = await APIUtils.sendHttpRequest(url, method, headers, requestBody);
        return response;
    }

    static async sendHttpRequest(url: string, method: string, headers: Record<string, string>, body?: any): Promise<APIResponse<any>> {
        try {
            const options: RequestInit = {
                method,
                headers,
            };

            if (body && (method !== 'GET' && method !== 'HEAD')) {
                if (body instanceof FormData) {
                    // For FormData, don't stringify
                    options.body = body;
                } else if (typeof body === 'string') {
                    options.body = body;
                } else {
                    options.body = JSON.stringify(body);
                }
            }

            const response = await fetch(url, options);

            const data = await response.text().then(text => {
                try { return JSON.parse(text); } catch { return text; }
            });

            return {
                success: response.ok,
                status: response.status,
                statusText: response.statusText,
                headers: Object.fromEntries(response.headers.entries()),
                data,
            };
        } catch (error) {
            return {
                success: false,
                status: 0,
                statusText: 'Error',
                error: error.message,
                data: null,
                headers: {},
            };
        }
    }

    static async parseApiResponse(value: string, executionContext: ExecutionContext): Promise<string> {
        let finalValue: string = value;
        if (value.includes("->")) {
            const variableParts = value.split("->");
            const apiResponseParameterName = variableParts[0];
            const apiResponse = CommonUtils.getParameterValue({ name: apiResponseParameterName, value: apiResponseParameterName, type: "PARAMETER" }, executionContext);
            if (apiResponse) {
                let parsedResponse = JSON.parse(apiResponse);
                for (let i = 1; i < variableParts.length; i++) {
                    const part = variableParts[i].trim();
                    if (parsedResponse.hasOwnProperty(part)) {
                        finalValue = parsedResponse[part];
                    }
                    parsedResponse = parsedResponse[part];
                }
            }
        }
        return finalValue.toString();
    }
}