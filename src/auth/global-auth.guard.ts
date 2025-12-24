import { Injectable, CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtAuthGuard } from './jwt-auth.guard';

@Injectable()
export class GlobalAuthGuard extends JwtAuthGuard implements CanActivate {
  constructor(private reflector: Reflector) {
    super();
  }

  canActivate(context: ExecutionContext) {
    // Check if route is marked as public
    const isPublic = this.reflector.getAllAndOverride<boolean>('isPublic', [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    // Check for excluded routes
    const request = context.switchToHttp().getRequest();
    const excludedRoutes = ['/health', '/health-check'];
    
    if (excludedRoutes.some(route => request.url.includes(route))) {
      return true;
    }

    // Apply JWT authentication
    return super.canActivate(context);
  }
}