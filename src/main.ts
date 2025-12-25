import { NestFactory, Reflector } from '@nestjs/core';
import { WsAdapter } from '@nestjs/platform-ws';
import { AppModule } from './app.module';
import { loadEnv } from './config/env.configuration';
import { ValidationPipe } from '@nestjs/common';
import { GlobalAuthGuard } from './auth/global-auth.guard';


loadEnv();

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Configure CORS based on environment
  const corsOrigins = process.env.NODE_ENV === 'production'
    ? [
      process.env.FRONTEND_URL || 'https://nova.healthrx.co.in',
      'https://healthrx.co.in',
      'http://localhost:5173',
      'http://127.0.0.1:5173',
    ]
    : [
      'http://localhost:3000',   // React dev server
      'http://localhost:8080',   // Alternative frontend port
      'http://localhost:5173',   // Vite dev server
      'http://localhost:4200',   // Angular dev server
      'http://127.0.0.1:3000',   // Local IP variations
      'http://127.0.0.1:8080',
      'http://127.0.0.1:5173',
    ];

  app.enableCors({
    origin: corsOrigins,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'Accept',
      'Origin',
      'X-Requested-With',
      'Access-Control-Allow-Headers'
    ],
    credentials: true, // Allow cookies/credentials
    optionsSuccessStatus: 200, // For legacy browser support
  });
  const reflector = app.get(Reflector);
  app.useGlobalGuards(new GlobalAuthGuard(reflector));

  app.useGlobalPipes(new ValidationPipe({
    transform: true,
    whitelist: true,
    transformOptions: {     // ✅ Add this
      enableImplicitConversion: true,
    },
  }));

  app.useWebSocketAdapter(new WsAdapter(app));
  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
