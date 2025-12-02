import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { TestExecutionLog, TestExecutionLogSchema } from "./schema/test-execution-log.schema";
import { TestReportService } from "./service/test-report.service";
import { TestReportController } from "./controller/test-report.controller";
import { TestExecutionLogService } from "./service/test-execution-log.service";

@Module({
    imports:[
        MongooseModule.forFeature([
            { name: TestExecutionLog.name, schema: TestExecutionLogSchema}
        ]),
    ],
    controllers:[TestReportController],
    providers:[TestReportService, TestExecutionLogService],
    exports:[TestReportService, TestExecutionLogService]
})
export class TestReportModule { }