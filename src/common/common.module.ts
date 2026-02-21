import { Module, Global } from '@nestjs/common';
import { AccessControlService } from './test-executor/service/access-control.service';
import { AzurePipelineService } from './test-executor/service/azure-pipeline.service';

@Global()
@Module({
    providers: [AccessControlService, AzurePipelineService],
    exports: [
        AccessControlService,
        AzurePipelineService,
    ]
})
export class CommonModule { }
