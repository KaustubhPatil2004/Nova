import { Module, Global } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { loadEnv } from 'src/config/env.configuration';

loadEnv();

@Global()
@Module({
  imports: [
    MongooseModule.forRootAsync({
      useFactory: () => {
        const uri = process.env.MONGO_URI;
        if (!uri || (!uri.startsWith('mongodb://') && !uri.startsWith('mongodb+srv://'))) {
          throw new Error(`Invalid MONGO_URI: "${uri}"`);
        }
        return { uri };
      },
    }),
  ],
  exports: [MongooseModule],
})
export class MongoModule {}