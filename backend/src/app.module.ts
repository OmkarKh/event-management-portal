import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module.js';
import { AuthModule } from './auth/auth.module.js';
import { CategoriesController } from './categories/categories.controller.js';
import {
  EventsController,
  AdminEventsController,
} from './events/events.controller.js';
import { EventsService } from './events/events.service.js';

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [CategoriesController, EventsController, AdminEventsController],
  providers: [EventsService],
})
export class AppModule {}
