import { Module } from '@nestjs/common';
import { IseController } from './controller/ise.controller';
import { IseService } from './services/ise.service';
import { PlaywrightService } from './services/playwright.service';
import { ScreenshotService } from './services/screenshot.service';
import { FileUploadService } from './services/file-upload.service';
import { IseGateway } from './gateway/ise.gateway';
import { LocatorService } from '../locators/services/locator.service';
import { LocatorSchema, LocatorsSchema } from '../locators/schema/locators.schema';
import { MongooseModule } from '@nestjs/mongoose';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: LocatorsSchema.name, schema: LocatorSchema }
    ])
  ],
  controllers: [IseController],
  providers: [
    IseService,
    PlaywrightService,
    ScreenshotService,
    FileUploadService,
    LocatorService,
    IseGateway,
  ],
  exports: [IseService],
})
export class IseModule { }