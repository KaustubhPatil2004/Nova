import { Module, Global } from '@nestjs/common';
import { AccessControlService } from './test-executor/service/access-control.service';

@Global()
@Module({
    providers: [AccessControlService],
    exports: [AccessControlService]
})
export class CommonModule { }
