import {
  StandardSchemaValidationPipe,
  type INestApplication,
} from '@nestjs/common';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';

export function configure(app: INestApplication) {
  const origin = process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173';
  app.setGlobalPrefix('api');
  app.enableCors({ origin, credentials: true });
  app.use(cookieParser());
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (
      !['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
      req.headers.origin &&
      req.headers.origin !== origin
    ) {
      return res.status(403).json({ message: 'Untrusted origin.' });
    }
    next();
  });
  app.useGlobalPipes(new StandardSchemaValidationPipe());
}
