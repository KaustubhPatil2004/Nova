// Register tsconfig paths before any imports
import 'tsconfig-paths/register';

import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './src/app.module';
import { loadEnv } from './src/config/env.configuration';
import * as fs from 'fs';
import * as yaml from 'js-yaml';

async function generateSwaggerDocs() {
  // Load environment variables
  loadEnv();
  
  // Create NestJS application
  const app = await NestFactory.create(AppModule, {
    logger: ['error', 'warn'], // Reduce logging during generation
  });

  // Swagger configuration
  const config = new DocumentBuilder()
    .setTitle('Automation NOVA Backend API')
    .setDescription('API documentation for Automation NOVA Backend - Test automation platform with Playwright integration')
    .setVersion('1.0.0')
    .addTag('health', 'Health check endpoints')
    .addTag('users', 'User management')
    .addTag('context', 'Context/scope management for test actions')
    .addTag('locators', 'UI element locators management')
    .addTag('test-actions', 'Test action management')
    .addTag('test-cases', 'Test case management')
    .addTag('test-reports', 'Test execution reports and history')
    .addTag('ise', 'Interactive Session Editor - Browser automation')
    .addTag('websocket', 'WebSocket events for real-time updates')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        name: 'JWT',
        description: 'Enter JWT token',
        in: 'header',
      },
      'JWT-auth',
    )
    .addServer('http://localhost:3000', 'Local Development')
    .addServer('https://automation-nova-be-qa-uat.example.com', 'QA/UAT Environment')
    .addServer('https://automation-nova-be-prod.example.com', 'Production Environment')
    .build();

  // Generate Swagger document
  const document = SwaggerModule.createDocument(app, config);

  // Write swagger.json
  fs.writeFileSync(
    './swagger.json',
    JSON.stringify(document, null, 2),
    { encoding: 'utf8' }
  );
  console.log('✅ swagger.json generated successfully');

  // Write swagger.yaml
  const yamlDocument = yaml.dump(document, {
    indent: 2,
    lineWidth: -1,
    noRefs: true,
  });
  fs.writeFileSync('./swagger.yaml', yamlDocument, { encoding: 'utf8' });
  console.log('✅ swagger.yaml generated successfully');

  // Close the application
  await app.close();
  
  console.log('\n📝 Swagger documentation files generated:');
  console.log('   - swagger.json');
  console.log('   - swagger.yaml');
  console.log('\n💡 You can import these files into:');
  console.log('   - Postman');
  console.log('   - Insomnia');
  console.log('   - API documentation tools');
}

// Run the generator
generateSwaggerDocs()
  .then(() => {
    console.log('\n✅ Swagger generation completed successfully!');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Error generating Swagger docs:', error);
    process.exit(1);
  });

