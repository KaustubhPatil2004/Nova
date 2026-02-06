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
import { TestExecutorModule } from 'src/common/test-executor/test-executor.module';
import { TestActionsModule } from '../test-actions/test-actions.module';
import { ApiModule } from '../api/api.module';
import { FileStorageModule } from '../file-storage/file-storage.module';
import { ResourcesModule } from '../resources/resources.module';
import { TestCaseModule } from '../test-case/test-case.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: LocatorsSchema.name, schema: LocatorSchema }
    ]),
    TestExecutorModule,
    TestActionsModule, // Import the module that provides TestActionsService
    ApiModule, 
    FileStorageModule,
    ResourcesModule,
    TestCaseModule,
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