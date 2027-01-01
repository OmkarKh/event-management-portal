import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { SequelizeModule } from '@nestjs/sequelize';
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { User } from './user.model.js';
import { Category } from './category.model.js';
import { Event } from './event.model.js';
import { Photo } from './photo.model.js';

const settings = z.object({
  DB_HOST: z.string().min(1).default('127.0.0.1'),
  DB_PORT: z.coerce.number().int().min(1).max(65535).default(3306),
  DB_NAME: z.string().min(1),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string(),
  DB_PUBLIC_KEY_PATH: z.string().optional(),
  DB_CA_PATH: z.string().optional(),
  DB_SYNC: z.enum(['true', 'false']).default('false'),
});

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    SequelizeModule.forRootAsync({
      useFactory: async () => {
        await ConfigModule.envVariablesLoaded;
        const db = settings.parse(process.env);
        return {
          dialect: 'mysql' as const,
          host: db.DB_HOST,
          port: db.DB_PORT,
          username: db.DB_USER,
          password: db.DB_PASSWORD,
          database: db.DB_NAME,
          dialectOptions: {
            ...(db.DB_PUBLIC_KEY_PATH && {
              serverPublicKey: readFileSync(db.DB_PUBLIC_KEY_PATH, 'utf8'),
            }),
            ...(db.DB_CA_PATH && {
              ssl: {
                ca: readFileSync(db.DB_CA_PATH, 'utf8'),
                rejectUnauthorized: true,
                verifyIdentity: true,
              },
            }),
          },
          timezone: '+00:00',
          logging: false,
          autoLoadModels: true,
          define: { charset: 'utf8mb4', collate: 'utf8mb4_unicode_ci' },
          synchronize: db.DB_SYNC === 'true',
          retryAttempts: 2,
        };
      },
    }),
    SequelizeModule.forFeature([User, Category, Event, Photo]),
  ],
  exports: [SequelizeModule],
})
export class DatabaseModule {}
