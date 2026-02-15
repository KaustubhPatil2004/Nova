import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';

export function loadEnv(): void {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const envFilePath = path.resolve(process.cwd(), `.env.${nodeEnv}`);
  console.log(`PAT ENV Varible: ${process.env.AZURE_PAT}`);

  // Check if env file exists
  if (fs.existsSync(envFilePath)) {
    const result = dotenv.config({ path: envFilePath });

    if (result.error) {
      console.error(`Failed to load ${envFilePath}:`, result.error);
      process.exit(1);
    }

    console.log(`Loaded environment variables from ${envFilePath}`);
  } else {
    console.warn(`Env file ${envFilePath} not found, using system environment variables`);
  }
}
