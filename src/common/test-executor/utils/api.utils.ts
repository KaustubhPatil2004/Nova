import { ApiModel } from "src/modules/api/schema/api.schema";
import { APIResponse } from "../interfaces/api.interface";
import { CommonUtils } from "./common.utils";
import { ExecutionContext } from "../interfaces/executor.interface";

export class APIUtils {
    // XML element text can't contain these characters literally — a value with an
    // unescaped '&' or '<' (a password, a name with an apostrophe, etc.) produces
    // malformed XML or lets the value's content alter the document structure.
    private static escapeXml(value: string): string {
        return value
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&apos;');
    }

    static async getApiResponse(apiData: ApiModel, executionContext): Promise<APIResponse<any>> {
        let url = apiData.url;
        const method = apiData.method;
        let headers: Record<string, string> = {};

        if (url.includes("{{$") && url.includes("}}")) {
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
        // Respect an explicit Content-Type the user already configured as a custom header (e.g. for
        // SOAP requests, which need "text/xml" — not offered by the requestType dropdown) instead of
        // always stomping on it with requestType. Case-insensitive since HTTP header names are.
        const hasExplicitContentType = Object.keys(headers).some(key => key.toLowerCase() === 'content-type');
        if (!hasExplicitContentType) {
            headers['Content-Type'] = requestType;
        }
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
                    // Use the effective Content-Type (which reflects a custom header override, e.g.
                    // SOAP's "text/xml" — not offered by the requestType dropdown) rather than the raw
                    // requestType, and match any XML-flavored type, not just the literal string
                    // "application/xml". Otherwise substituted values get wrapped in JSON-style quotes
                    // and injected into XML element text, producing malformed XML.
                    const effectiveContentType = (headers['Content-Type'] || requestType || '').toLowerCase();
                    const isXmlBody = effectiveContentType.includes('xml');
                    const replacement = isXmlBody ? APIUtils.escapeXml(paramValue) : `"${paramValue}"`;
                    requestBody = requestBody.replace(param, replacement);
                });
            }
            if (requestType === 'application/json') {
                requestBody = JSON.parse(requestBody);
            }
            else if (requestType === 'multipart/form-data') {
                // Don't set Content-Type header for multipart/form-data — FormData supplies its
                // own boundary automatically. Match case-insensitively: a user-configured custom
                // header (e.g. "content-type") would otherwise survive this deletion and block
                // FormData from setting the boundary-bearing one it needs.
                Object.keys(headers).forEach(key => {
                    if (key.toLowerCase() === 'content-type') delete headers[key];
                });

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
        } catch (error : any) {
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
        if (!value) return value;

        const cleanValue = value.replace(/^\{\{\$/, '').replace(/\}\}$/, '');
        if (!cleanValue.includes("->")) return value;

        const variableParts = cleanValue.split("->");
        const apiResponseParameterName = variableParts[0].trim();

        // ✅ Look in localVariables first
        let apiResponse: string | undefined;
        const localVarKey = Object.keys(executionContext.localVariables || {}).find(
            key => key.trim().toLowerCase() === apiResponseParameterName.toLowerCase()
        );
        if (localVarKey) {
            apiResponse = executionContext.localVariables[localVarKey];
            console.log(`[parseApiResponse] Found "${apiResponseParameterName}" in localVariables`);
        }

        // ✅ Then look in outputVariables
        if (!apiResponse) {
            const outputVar = executionContext.outputVariables?.find(
                ov => ov.variableName.trim().toLowerCase() === apiResponseParameterName.toLowerCase()
            );
            if (outputVar) {
                apiResponse = outputVar.value;
                console.log(`[parseApiResponse] Found "${apiResponseParameterName}" in outputVariables`);
            }
        }

        // ✅ Fallback to CommonUtils
        if (!apiResponse) {
            apiResponse = CommonUtils.getParameterValue(
                { name: apiResponseParameterName, value: apiResponseParameterName, type: "PARAMETER" },
                executionContext
            );
        }

        if (!apiResponse) {
            console.log(`[parseApiResponse] Variable "${apiResponseParameterName}" not found in localVariables or outputVariables`);
            return value;
        }

        try {
            // ✅ Handle double-stringified JSON
            let parsedResponse: any = apiResponse;
            if (typeof parsedResponse === 'string') {
                parsedResponse = JSON.parse(parsedResponse);
            }
            if (typeof parsedResponse === 'string') {
                parsedResponse = JSON.parse(parsedResponse); // parse again if still string
            }

            console.log(`[parseApiResponse] Parsed response type: ${typeof parsedResponse}, isArray: ${Array.isArray(parsedResponse)}`);

            for (let i = 1; i < variableParts.length; i++) {
                const part = variableParts[i].trim();
                const numericKey = Number(part);

                if (!isNaN(numericKey) && Array.isArray(parsedResponse)) {
                    // ✅ Handle array index
                    parsedResponse = parsedResponse[numericKey];
                    console.log(`[parseApiResponse] Array index [${numericKey}]:`, parsedResponse);
                } else {
                    parsedResponse = parsedResponse?.[part];
                    console.log(`[parseApiResponse] Key "${part}":`, parsedResponse);
                }

                if (parsedResponse === undefined || parsedResponse === null) {
                    console.log(`[parseApiResponse] Path "${part}" not found — available keys:`, 
                        parsedResponse !== null ? Object.keys(parsedResponse || {}) : 'null');
                    return value;
                }
            }

            const resolvedValue = parsedResponse !== undefined ? String(parsedResponse) : value;
            console.log(`[parseApiResponse] Resolved "${value}" → "${resolvedValue}"`);
            return resolvedValue;
        } catch (e) {
            console.log(`[parseApiResponse] JSON.parse failed for "${apiResponseParameterName}":`, (e as any).message);
            return value;
        }
    }
}