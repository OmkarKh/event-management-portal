import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  StreamableFile,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/sequelize';
import { DateTime } from 'luxon';
import { Op, type WhereAttributeHash } from 'sequelize';
import type { Sequelize } from 'sequelize-typescript';
import { Category } from '../database/category.model.js';
import { Event } from '../database/event.model.js';
import { Photo } from '../database/photo.model.js';
import { User } from '../database/user.model.js';
import type { CreateEvent, ListOptions } from './events.schemas.js';
import { preparePhotos } from './photos.js';

// A numeric scope restricts private listings and media to that owner.
type Scope = 'public' | 'admin' | number;

export function publicationFilter(
  status: ListOptions['status'],
  now: Date,
): WhereAttributeHash {
  switch (status) {
    case 'published':
      return { publishAt: { [Op.lte]: now } };
    case 'waiting':
      return { publishAt: { [Op.gt]: now } };
    case 'deleted':
      return { deletedAt: { [Op.ne]: null } };
    default:
      return {};
  }
}

@Injectable()
export class EventsService {
  constructor(
    @InjectConnection() private readonly db: Sequelize,
    @InjectModel(Event) private readonly events: typeof Event,
    @InjectModel(Category) private readonly categories: typeof Category,
    @InjectModel(Photo) private readonly photos: typeof Photo,
  ) {}

  async create(body: CreateEvent, files: Express.Multer.File[], user: User) {
    if (
      !(await this.categories.findByPk(body.categoryId, { attributes: ['id'] }))
    )
      throw new BadRequestException('Category does not exist.');
    const photos = await preparePhotos(files);
    return this.db.transaction(async (transaction) => {
      const event = await this.events.create(
        { ...body, userId: user.id },
        { transaction },
      );
      await this.photos.bulkCreate(
        photos.map((photo) => ({ ...photo, eventId: event.id })),
        { transaction },
      );
      return { id: event.id, ...body, photoCount: photos.length };
    });
  }

  async publishedCategories() {
    const rows = await this.events.findAll({
      attributes: ['categoryId'],
      where: publicationFilter('published', new Date()),
      group: ['categoryId'],
      raw: true,
    });
    return this.categories.findAll({
      attributes: ['id', 'name'],
      where: { id: rows.map((row) => row.categoryId) },
      order: [['name', 'ASC']],
    });
  }

  async list(
    { timeZone, page, limit, status, categoryId, search, sort }: ListOptions,
    scope: Scope = 'public',
  ) {
    const now = new Date();
    const admin = scope === 'admin';
    const direction = sort === 'oldest' ? 'ASC' : 'DESC';
    const path = admin
      ? 'admin/events'
      : scope === 'public'
        ? 'events'
        : 'events/mine';
    const query = {
      where: {
        ...publicationFilter(scope === 'public' ? 'published' : status, now),
        ...(typeof scope === 'number' && { userId: scope }),
        ...(categoryId && { categoryId }),
        ...(search && {
          title: { [Op.like]: '%' + search.replace(/[\\%_]/g, '\\$&') + '%' },
        }),
      },
      paranoid: !admin || status !== 'deleted',
    };
    const [total, events] = await Promise.all([
      this.events.count(query),
      this.events.findAll({
        ...query,
        limit,
        offset: (page - 1) * limit,
        order: [
          ['publishAt', direction],
          ['id', direction],
        ],
        include: [
          { model: Category, attributes: ['id', 'name', 'parentId'] },
          {
            model: Photo,
            separate: true,
            attributes: admin ? ['id', 'filename', 'bytes'] : ['id'],
            order: [['id', 'ASC']],
          },
          ...(admin
            ? [{ model: User, attributes: ['id', 'username', 'role'] }]
            : []),
        ],
      }),
    ]);

    const items = events.map((event) => ({
      id: event.id,
      title: event.title,
      description: event.description,
      category: event.category,
      publishAt: event.publishAt,
      publishAtLocal: DateTime.fromJSDate(event.publishAt, {
        zone: timeZone,
      }).toISO(),
      photos: event.photos.map((photo) => ({
        id: photo.id,
        url: `/api/${path}/${event.id}/photos/${photo.id}`,
        ...(admin && {
          filename: photo.filename,
          bytes: photo.bytes,
          mimeType: 'image/webp',
        }),
      })),
      ...(admin && { user: event.user, deletedAt: event.deletedAt }),
      ...(scope !== 'public' && {
        status: event.deletedAt
          ? 'deleted'
          : event.publishAt <= now
            ? 'published'
            : 'waiting',
      }),
    }));
    return { items, total, page, limit, timeZone };
  }

  async photo(id: number, photoId: number, scope: Scope = 'public') {
    const event = await this.events.findOne({
      attributes: ['id'],
      paranoid: scope !== 'admin',
      where: {
        id,
        ...(typeof scope === 'number' && { userId: scope }),
        ...publicationFilter(
          scope === 'public' ? 'published' : 'all',
          new Date(),
        ),
      },
      include: [
        {
          model: Photo,
          attributes: ['data'],
          where: { id: photoId },
          required: true,
        },
      ],
    });
    if (!event) throw new NotFoundException('Photo not found.');
    return new StreamableFile(event.photos[0].data, { type: 'image/webp' });
  }

  async remove(id: number, mode: 'temporary' | 'permanent', user: User) {
    const permanent = mode === 'permanent';
    if (permanent && user.role !== 'admin')
      throw new ForbiddenException(
        'Only admins may permanently delete events.',
      );
    const removed = await this.events.destroy({
      where: user.role === 'admin' ? { id } : { id, userId: user.id },
      force: permanent,
    });
    if (!removed) throw new NotFoundException('Event not found.');
  }

  async restore(id: number) {
    const [restored] = await this.events.update(
      { deletedAt: null },
      { where: { id, deletedAt: { [Op.ne]: null } }, paranoid: false },
    );
    if (!restored) throw new NotFoundException('Deleted event not found.');
  }
}
