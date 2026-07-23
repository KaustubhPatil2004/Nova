import { Module } from '@nestjs/common';
import { HelpController } from './controller/help.controller';
import { HelpService } from './service/help.service';

/**
 * Self-contained Help Center module.
 *
 * It imports nothing from the rest of the app and registers no database models — it only wires its
 * own controller and service. Adding it to AppModule therefore has zero effect on existing modules.
 * `HelpService` is exported in case another module ever wants to reuse the help content programmatically.
 */
@Module({
  controllers: [HelpController],
  providers: [HelpService],
  exports: [HelpService],
})
export class HelpModule {}
