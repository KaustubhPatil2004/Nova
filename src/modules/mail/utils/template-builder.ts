import { TemplateDataDto, TestCaseResult } from "../dtos/template-data.dto";

export function buildSuiteReportTemplate(data: TemplateDataDto): string {

    const testCaseRows = data.testCases.map((tc: TestCaseResult) => `
    <tr>
        <td style="border-bottom:1px solid #eee;">${tc.name}</td>
        <td style="border-bottom:1px solid #eee; color:${tc.status.toLocaleLowerCase() === 'passed' ? '#28a745' : '#dc3545'}; font-weight:600;">
            ${tc.status}
        </td>
        <td style="border-bottom:1px solid #eee;">
            <a href="${tc.reportUrl}" style="color:#1976d2; text-decoration:none;">
                View
            </a>
        </td>
    </tr>
  `).join('');

    return `
    <!DOCTYPE html>
        <html>
            <head>
                <meta charset="UTF-8">
                <title>NOVA Suite Execution Report</title>
            </head>
            <body style="margin:0; padding:0; background-color:#f4f6f9; font-family:Segoe UI, Arial, sans-serif;">
                <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f6f9; padding:30px 0;">
                    <tr>
                        <td align="center">
                            <table width="850" cellpadding="0" cellspacing="0" style="background:#ffffff; border-radius:6px; box-shadow:0 2px 8px rgba(0,0,0,0.08);">
                                <!-- HEADER -->
                                <tr>
                                    <td style="background:#1f2d3d; padding:20px 30px; border-radius:6px 6px 0 0;">
                                        <h2 style="color:#ffffff; margin:0; font-weight:600;">
                                            NOVA - NO Code Visual Automation
                                        </h2>
                                        <p style="color:#cfd8dc; margin:5px 0 0 0; font-size:14px;">
                                            Suite Execution Report
                                        </p>
                                    </td>
                                </tr>

                                <!-- SUMMARY SECTION -->
                                <tr>
                                    <td style="padding:30px;">
                                    <table width="100%" cellpadding="0" cellspacing="0">
                                        <tr>
                                            <td width="50%" style="padding-bottom:15px;">
                                                <b>Suite Name:</b><br>
                                                <span style="color:#2c3e50;">${data.suiteName}</span>
                                            </td>
                                            <td width="50%" style="padding-bottom:15px;">
                                                <b>Build ID:</b><br>
                                                <span style="color:#2c3e50;">${data.buildId}</span>
                                            </td>
                                        </tr>
                                        <tr>
                                            <td width="50%" style="padding-bottom:15px;">
                                                <b>Status:</b><br>
                                                    <span style="color:${data.status.toLowerCase() === 'passed' ? '#28a745' : '#dc3545'}; font-weight:600;">
                                                    ${data.status}
                                                </span>
                                            </td>
                                            <td width="50%" style="padding-bottom:15px;">
                                                <b>Trigger:</b><br>
                                                <span>${data.triggerType}</span>
                                            </td>
                                        </tr>
                                        <tr>
                                            <td width="50%" style="padding-bottom:15px;">
                                                <b>Total Test Cases:</b><br>
                                                ${data.testCases.length}
                                            </td>
                                            <td width="50%" style="padding-bottom:15px;">
                                                <b>Passed / Failed:</b><br>
                                                <span style="color:#28a745;">${data.passed}</span> /
                                                <span style="color:#dc3545;">${data.failed}</span>
                                            </td>
                                        </tr>
                                        <tr>
                                            <td width="50%" style="padding-bottom:15px;">
                                                <b>Team:</b><br>
                                                ${data.team}
                                            </td>
                                            <td width="50%" style="padding-bottom:15px;">
                                                <b>Squad:</b><br>
                                                ${data.squad}
                                            </td>
                                        </tr>

                                    </table>
                                    </td>
                                </tr>
                                <tr>
                                    <td style="padding:0 30px 30px 30px;">
                                        <h3 style="color:#2c3e50;">Execution Distribution</h3>
                                        <table width="100%" cellpadding="0" cellspacing="0">
                                            <tr>
                                                <td style="background:#e9ecef; height:20px; border-radius:4px; overflow:hidden;">
                                                    <!-- Passed Portion -->
                                                    <div style="width:${(data.passed / data.testCases.length) * 100}%; background:#28a745; height:20px; float:left;"></div>
                                                    <!-- Failed Portion -->
                                                    <div style="width:${(data.failed / data.testCases.length) * 100}%; background:#dc3545; height:20px; float:left;"></div>
                                                </td>
                                            </tr>
                                        </table>
                                        <p style="font-size:13px; margin-top:8px;">
                                            <span style="color:#28a745;">■ Passed ${data.passed}</span> &nbsp;&nbsp;
                                            <span style="color:#dc3545;">■ Failed ${data.failed}</span>
                                        </p>

                                    </td>
                                </tr>
                                <!-- VIEW FULL REPORT BUTTON -->
                                <tr>
                                    <td align="center" style="padding:0 30px 30px 30px;">
                                        <a href="${data.detailedReportUrl}" 
                                        style="background:#1976d2; color:#ffffff; text-decoration:none; padding:12px 28px; 
                                        border-radius:4px; font-weight:600; display:inline-block;">
                                        View Detailed Execution Report
                                        </a>
                                    </td>
                                </tr>

                                <!-- TEST CASE TABLE -->
                                <tr>
                                    <td style="padding:0 30px 30px 30px;">
                                        <h3 style="margin-bottom:15px; color:#2c3e50;">Test Case Results</h3>
                                        <table width="100%" cellpadding="10" cellspacing="0" style="border-collapse:collapse; font-size:14px;">
                                            <tr style="background:#f1f3f5; text-align:left;">
                                                <th style="border-bottom:1px solid #ddd;">Test Case Name</th>
                                                <th style="border-bottom:1px solid #ddd;">Status</th>
                                                <th style="border-bottom:1px solid #ddd;">Report</th>
                                            </tr>
                                            ${testCaseRows}
                                        </table>

                                    </td>
                                </tr>

                                <!-- FOOTER -->
                                <tr>
                                    <td style="background:#f8f9fa; padding:15px 30px; border-radius:0 0 6px 6px; 
                                    font-size:12px; color:#6c757d; text-align:center;">
                                        This is an automated notification from NOVA Platform.<br>
                                        © ${new Date().getFullYear()} NOVA - NO Code Visual Automation
                                    </td>
                                </tr>

                            </table>
                        </td>
                    </tr>
                </table>
            </body>
        </html>
    `;
}

export function addUserTemplate(data: { userName: string; email: string; password: string, squad: string, team: string, adminEmail: string }): string {

    return `
    <!DOCTYPE html>
    <html>
        <head>
            <meta charset="UTF-8">
            <title>NOVA Account Created</title>
        </head>
        <body style="margin:0; padding:0; background-color:#f4f6f9; font-family:Segoe UI, Arial, sans-serif;">
            <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f6f9; padding:30px 0;">
                <tr>
                    <td align="center">
                        <table width="700" cellpadding="0" cellspacing="0" 
                               style="background:#ffffff; border-radius:6px; box-shadow:0 2px 8px rgba(0,0,0,0.08);">
                            
                            <!-- HEADER -->
                            <tr>
                                <td style="background:#1f2d3d; padding:20px 30px; border-radius:6px 6px 0 0;">
                                    <h2 style="color:#ffffff; margin:0; font-weight:600;">
                                        NOVA - NO Code Visual Automation
                                    </h2>
                                    <p style="color:#cfd8dc; margin:5px 0 0 0; font-size:14px;">
                                        Welcome to NOVA Platform
                                    </p>
                                </td>
                            </tr>

                            <!-- BODY -->
                            <tr>
                                <td style="padding:30px; color:#2c3e50; font-size:14px; line-height:1.6;">
                                    
                                    <p style="margin-top:0;">
                                        Hello <b>${data.userName}</b>,
                                    </p>

                                    <p>
                                        Your account has been successfully created on the 
                                        <b>NOVA Platform</b>. Below are your login credentials and 
                                        assigned details.
                                    </p>

                                    <!-- USER DETAILS -->
                                    <table width="100%" cellpadding="12" cellspacing="0" 
                                           style="background:#f8f9fa; border-radius:6px; margin:20px 0; font-size:14px;">
                                        <tr>
                                            <td width="35%" style="font-weight:600;">Username:</td>
                                            <td>${data.userName}</td>
                                        </tr>
                                        <tr>
                                            <td style="font-weight:600;">Email:</td>
                                            <td>${data.email}</td>
                                        </tr>
                                        <tr>
                                            <td style="font-weight:600;">Password:</td>
                                            <td style="color:#dc3545; font-weight:600;">
                                                ${data.password}
                                            </td>
                                        </tr>
                                        <tr>
                                            <td style="font-weight:600;">Team:</td>
                                            <td>${data.team}</td>
                                        </tr>
                                        <tr>
                                            <td style="font-weight:600;">Squad:</td>
                                            <td>${data.squad}</td>
                                        </tr>
                                    </table>

                                    <!-- LOGIN BUTTON -->
                                    <div style="text-align:center; margin:30px 0;">
                                        <a href="https://nova.healthrx.co.in/login" 
                                           style="background:#1976d2; color:#ffffff; text-decoration:none; 
                                                  padding:12px 28px; border-radius:4px; 
                                                  font-weight:600; display:inline-block;">
                                            Login to NOVA
                                        </a>
                                    </div>

                                    <p style="font-size:13px; color:#6c757d;">
                                        If you did not expect this account creation email, 
                                        please contact ${data.adminEmail}.
                                    </p>

                                </td>
                            </tr>

                            <!-- FOOTER -->
                            <tr>
                                <td style="background:#f8f9fa; padding:15px 30px; border-radius:0 0 6px 6px; 
                                           font-size:12px; color:#6c757d; text-align:center;">
                                    This is an automated notification from NOVA Platform.<br>
                                    © ${new Date().getFullYear()} NOVA - NO Code Visual Automation
                                </td>
                            </tr>

                        </table>
                    </td>
                </tr>
            </table>
        </body>
    </html>
    `;
}

