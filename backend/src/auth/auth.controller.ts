import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Post,
  Res,
  Sse,
  UseGuards,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Response } from 'express';
import type { User } from '../database/user.model.js';
import { AuthGuard, CurrentUser } from './auth.guard.js';
import {
  credentials,
  signupCredentials,
  type Credentials,
} from './auth.schemas.js';
import { AuthService, sessionDuration } from './auth.service.js';

const cookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict' as const,
  path: '/',
});

@Controller('auth')
export class AuthController {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  @Post('signup')
  @UseGuards(ThrottlerGuard)
  signup(@Body({ schema: signupCredentials }) body: Credentials) {
    return this.auth.signup(body);
  }

  @Post('login')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  async login(
    @Body({ schema: credentials }) body: Credentials,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { user, token } = await this.auth.login(body);
    res.cookie('session', token, {
      ...cookieOptions(),
      maxAge: sessionDuration,
    });
    return user;
  }

  @Get('me')
  @UseGuards(AuthGuard)
  me(@CurrentUser() user: User) {
    return { id: user.id, username: user.username, role: user.role };
  }

  @Sse('session')
  @UseGuards(AuthGuard)
  watch(@CurrentUser() user: User) {
    return this.auth.watch(user);
  }

  @Post('logout')
  @HttpCode(204)
  @UseGuards(AuthGuard)
  async logout(
    @CurrentUser() user: User,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.auth.logout(user);
    res.clearCookie('session', cookieOptions());
  }
}
