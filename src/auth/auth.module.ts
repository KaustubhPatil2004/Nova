import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { JwtStrategy } from './jwt.strategy';
import { UsersModule } from '../modules/users/users.module';

@Module({
  imports: [
    PassportModule,
    JwtModule.register({
      secret: process.env['JWT-SECRET'],
      signOptions: { expiresIn: '24h' },
    }),
    UsersModule,
  ],
  providers: [JwtStrategy],
  exports: [JwtStrategy],
})
export class AuthModule {}