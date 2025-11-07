import { Module } from '@nestjs/common';
import { LocatorController } from './controller/locator.controller';
import { LocatorService } from './services/locator.service';
import { LocatorSchema, LocatorsSchema } from './schema/locators.schema';
import { MongooseModule } from '@nestjs/mongoose';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: LocatorsSchema.name, schema: LocatorSchema }
    ])
  ],
  controllers: [LocatorController],
  providers: [
    LocatorService,
  ],
  exports: [LocatorService],
})
export class LocatorModule { }