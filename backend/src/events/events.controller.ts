import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import type { z } from 'zod';
import { AdminGuard, AuthGuard, CurrentUser } from '../auth/auth.guard.js';
import type { User } from '../database/user.model.js';
import {
  adminListSchema,
  createEventSchema,
  deleteSchema,
  idSchema,
  listSchema,
  type CreateEvent,
  type ListOptions,
} from './events.schemas.js';
import { EventsService } from './events.service.js';
import { uploadLimits } from './photos.js';

@Controller('events')
export class EventsController {
  constructor(@Inject(EventsService) private readonly events: EventsService) {}

  @Get()
  list(@Query({ schema: listSchema }) options: z.infer<typeof listSchema>) {
    return this.events.list({ ...options, status: 'published' });
  }

  @Get('categories')
  publishedCategories() {
    return this.events.publishedCategories();
  }

  @Get('mine')
  @UseGuards(AuthGuard)
  mine(
    @Query({ schema: listSchema }) options: z.infer<typeof listSchema>,
    @CurrentUser() user: User,
  ) {
    return this.events.list({ ...options, status: 'all' }, user.id);
  }

  @Get('mine/:id/photos/:photoId')
  @UseGuards(AuthGuard)
  myPhoto(
    @Param('id', { schema: idSchema }) id: number,
    @Param('photoId', { schema: idSchema }) photoId: number,
    @CurrentUser() user: User,
  ) {
    return this.events.photo(id, photoId, user.id);
  }

  @Get(':id/photos/:photoId')
  photo(
    @Param('id', { schema: idSchema }) id: number,
    @Param('photoId', { schema: idSchema }) photoId: number,
  ) {
    return this.events.photo(id, photoId);
  }

  @Post()
  @UseGuards(AuthGuard)
  @UseInterceptors(
    FilesInterceptor('photos', uploadLimits.files, { limits: uploadLimits }),
  )
  create(
    @Body({ schema: createEventSchema }) body: CreateEvent,
    @UploadedFiles() files: Express.Multer.File[],
    @CurrentUser() user: User,
  ) {
    return this.events.create(body, files, user);
  }

  @Delete(':id')
  @UseGuards(AuthGuard)
  @HttpCode(204)
  remove(
    @Param('id', { schema: idSchema }) id: number,
    @Query({ schema: deleteSchema }) options: z.infer<typeof deleteSchema>,
    @CurrentUser() user: User,
  ) {
    return this.events.remove(id, options.mode, user);
  }
}

@Controller('admin/events')
@UseGuards(AuthGuard, AdminGuard)
export class AdminEventsController {
  constructor(@Inject(EventsService) private readonly events: EventsService) {}

  @Get()
  list(@Query({ schema: adminListSchema }) options: ListOptions) {
    return this.events.list(options, 'admin');
  }

  @Get(':id/photos/:photoId')
  photo(
    @Param('id', { schema: idSchema }) id: number,
    @Param('photoId', { schema: idSchema }) photoId: number,
  ) {
    return this.events.photo(id, photoId, 'admin');
  }

  @Post(':id/restore')
  @HttpCode(204)
  restore(@Param('id', { schema: idSchema }) id: number) {
    return this.events.restore(id);
  }
}
