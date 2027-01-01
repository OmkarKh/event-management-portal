import { Op } from 'sequelize';
import {
  createEventSchema,
  deleteSchema,
  listSchema,
} from './events.schemas.js';
import { publicationFilter } from './events.service.js';
import { preparePhotos } from './photos.js';

const event = {
  title: ' Meet ',
  description: 'Intro',
  categoryId: '1',
  publishAt: '2027-06-01T04:00:00.123+05:30',
};
it('stores an offset timestamp as an exact UTC instant', () => {
  const parsed = createEventSchema.parse(event);
  expect(parsed.publishAt.toISOString()).toBe('2027-05-31T22:30:00.123Z');
  expect(parsed.title).toBe('Meet');
  expect(parsed.categoryId).toBe(1);
});
it.each([
  '2027-02-29T15:00Z',
  '2027-01-01T11:00',
  '2027-01-01T11:00+01:99',
  'yesterday',
])('rejects invalid or ambiguous time %s', (publishAt) => {
  expect(createEventSchema.safeParse({ ...event, publishAt }).success).toBe(
    false,
  );
});
it('places the exact cutoff in published only', () => {
  const now = new Date();
  expect(publicationFilter('published', now)).toEqual({
    publishAt: { [Op.lte]: now },
  });
  expect(publicationFilter('waiting', now)).toEqual({
    publishAt: { [Op.gt]: now },
  });
});
it('rejects admin filters on the public route, invalid zones and unbounded page sizes', () => {
  for (const query of [
    { status: 'waiting' },
    { timeZone: 'Mars/Olympus' },
    { limit: '101' },
    { limit: ['1'] },
  ]) {
    expect(listSchema.safeParse(query).success).toBe(false);
  }
  expect(listSchema.parse({})).toEqual({ timeZone: 'UTC', page: 1, limit: 20 });
});
it('requires an explicit delete mode and confirmation', () => {
  expect(deleteSchema.safeParse({ mode: 'permanent' }).success).toBe(false);
  expect(deleteSchema.safeParse({ confirm: 'true' }).success).toBe(false);
});
it('rejects missing photos and disguised text', async () => {
  await expect(preparePhotos([])).rejects.toThrow('at least one');
  await expect(
    preparePhotos([
      {
        buffer: Buffer.from('text'),
        mimetype: 'image/png',
      } as Express.Multer.File,
    ]),
  ).rejects.toThrow('valid');
});
