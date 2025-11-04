import { Module } from '@nestjs/common';
import { IseController } from './controller/ise.controller';
import { IseService } from './services/ise.service';
import { PlaywrightService } from './services/playwright.service';
import { ScreenshotService } from './services/screenshot.service';
import { FileUploadService } from './services/file-upload.service';
import { IseGateway } from './gateway/ise.gateway';

@Module({
  imports: [],
  controllers: [IseController],
  providers: [
    IseService,
    PlaywrightService,
    ScreenshotService,
    FileUploadService,
    IseGateway,
  ],
  exports: [IseService],
})
export class IseModule {}