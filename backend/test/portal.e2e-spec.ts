import { randomUUID } from 'node:crypto';
import { type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { hash } from 'argon2';
import sharp from 'sharp';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configure } from '../src/configure.js';
import { Category } from '../src/database/category.model.js';
import { Event } from '../src/database/event.model.js';
import { Photo } from '../src/database/photo.model.js';
import { User } from '../src/database/user.model.js';

const suffix = randomUUID().slice(0, 8);
const password = randomUUID();
let app: INestApplication;
let base: string;
let admin: User, owner: User;
let adminCookie: string, userCookie: string;
const categories: number[] = [];

async function login(user: User) {
  const response = await request(base)
    .post('/auth/login')
    .send({ username: user.username, password })
    .expect(200);
  expect(response.body).toEqual({
    id: user.id,
    username: user.username,
    role: user.role,
  });
  return response.headers['set-cookie'][0].split(';')[0];
}

beforeAll(async () => {
  if (!process.env.DB_NAME?.endsWith('_test'))
    throw new Error('Use a dedicated DB_NAME ending in _test.');
  app = await NestFactory.create(AppModule, {
    logger: ['error'],
    abortOnError: false,
  });
  configure(app);
  await app.listen(0, '127.0.0.1');
  base = (await app.getUrl()) + '/api';
  const passwordHash = await hash(password);
  admin = await User.create({
    username: 'admin' + suffix,
    role: 'admin',
    passwordHash,
  });
  owner = await User.create({ username: 'user' + suffix, passwordHash });
  adminCookie = await login(admin);
  userCookie = await login(owner);
}, 30000);

afterAll(async () => {
  if (!app) return;
  try {
    if (owner)
      await Event.destroy({ where: { userId: owner.id }, force: true });
    if (admin)
      await Event.destroy({ where: { userId: admin.id }, force: true });
    for (const id of categories.reverse())
      await Category.destroy({ where: { id } });
    if (owner) await owner.destroy();
    if (admin) await admin.destroy();
  } finally {
    await app.close();
  }
});

it('registers only regular users and accepts their credentials at login', async () => {
  const username = 'signup' + suffix;
  const signup = (body: object) =>
    request(base).post('/auth/signup').send(body);
  await signup({ username, password, role: 'admin' }).expect(400);
  await signup({ username, password: 'short' }).expect(400);
  await signup({ username: 'bad name', password }).expect(400);

  const response = await signup({ username, password }).expect(201);
  const account = await User.findOne({
    where: { username },
    rejectOnEmpty: true,
  });
  try {
    expect(response.body).toEqual({ id: account.id, username, role: 'user' });
    expect(response.headers['set-cookie']).toBeUndefined();
    expect(account.passwordHash).toMatch(/^\$argon2/);
    await signup({ username, password }).expect(409);
    await signup({ username, password }).expect(429);
    await login(account);
  } finally {
    await account.destroy();
  }
});

it('limits category changes to admins and rejects duplicate roots', async () => {
  const name = 'Music' + suffix;
  await request(base)
    .post('/categories')
    .set('Cookie', userCookie)
    .send({ name })
    .expect(403);
  const create = (data: object) =>
    request(base).post('/categories').set('Cookie', adminCookie).send(data);
  const root = await create({ name }).expect(201);
  categories.push(root.body.id);
  await create({ name }).expect(409);
  const child = await create({ name: 'Jazz', parentId: root.body.id }).expect(
    201,
  );
  categories.push(child.body.id);
  const tree = await request(base)
    .get('/categories')
    .set('Cookie', userCookie)
    .expect(200);
  expect(tree.body).toContainEqual({
    ...root.body,
    children: [{ ...child.body, children: [] }],
  });
});

it('prevents visitors and other users from deleting an event', async () => {
  const category = await Category.create({
    name: 'Private' + suffix,
    parentKey: 0,
  });
  categories.push(category.id);
  const event = await Event.create({
    userId: admin.id,
    categoryId: category.id,
    title: 'Test',
    description: 'Details',
    publishAt: new Date(),
  });
  const path = '/events/' + event.id + '?mode=temporary&confirm=true';
  await request(base).delete(path).expect(401);
  await request(base).delete(path).set('Cookie', userCookie).expect(404);
  expect(await Event.findByPk(event.id)).not.toBeNull();
});

it('enforces publication, photo visibility, time zones and deletion', async () => {
  const png = await sharp({
    create: { width: 8, height: 8, channels: 3, background: 'blue' },
  })
    .png()
    .toBuffer();
  const category = await Category.create({
    name: 'Art' + suffix,
    parentId: null,
    parentKey: 0,
  });
  categories.push(category.id);
  const create = (time: string) =>
    request(base)
      .post('/events')
      .set('Cookie', userCookie)
      .field('title', 'Show')
      .field('description', 'Details')
      .field('categoryId', String(category.id))
      .field('publishAt', time)
      .attach('photos', png, 'one.png')
      .attach('photos', png, 'two.png');
  await create('2099-01-01T12:00').expect(400);
  const future = await create('2099-01-01T12:00:00.123+05:30').expect(201);
  const id = future.body.id;
  const first = (rows: { id: number }[]) => rows.find((row) => row.id === id);
  const adminList = async (status: string) =>
    (
      await request(base)
        .get('/admin/events')
        .set('Cookie', adminCookie)
        .query({ status })
        .expect(200)
    ).body.items;
  const visible = async () =>
    (
      await request(base)
        .get('/events')
        .query({ timeZone: 'America/New_York' })
        .expect(200)
    ).body.items;
  await request(base)
    .get('/admin/events')
    .set('Cookie', userCookie)
    .expect(403);
  await request(base).get('/events?status=waiting').expect(400);
  expect(first(await visible())).toBeUndefined();
  const filter = { search: 'how', categoryId: category.id, sort: 'oldest' };
  await request(base).get('/events/mine').expect(401);
  const mine = await request(base)
    .get('/events/mine')
    .query(filter)
    .set('Cookie', userCookie)
    .expect(200);
  expect(mine.body.items).toMatchObject([{ id, status: 'waiting' }]);
  const privatePhoto = mine.body.items[0].photos[0].url.slice(4);
  await request(base).get(privatePhoto).set('Cookie', userCookie).expect(200);
  await request(base).get(privatePhoto).set('Cookie', adminCookie).expect(404);
  const other = await request(base)
    .get('/events/mine')
    .query(filter)
    .set('Cookie', adminCookie)
    .expect(200);
  expect(other.body.total).toBe(0);
  const publicCategories = async () =>
    (await request(base).get('/events/categories').expect(200)).body;
  expect(
    (await publicCategories()).some(
      (row: { id: number }) => row.id === category.id,
    ),
  ).toBe(false);
  const waiting = first(await adminList('waiting')) as {
    id: number;
    publishAt: string;
    user: unknown;
    photos: { url: string }[];
  };
  expect(waiting.publishAt).toBe('2099-01-01T06:30:00.123Z');
  expect(waiting.user).toEqual({
    username: owner.username,
    id: owner.id,
    role: 'user',
  });
  expect(waiting.photos).toHaveLength(2);
  expect(waiting.photos[0]).not.toHaveProperty('data');
  const path = waiting.photos[0].url.replace('/api/admin', '');
  await request(base).get(path).expect(404);
  await request(base)
    .get('/admin' + path)
    .set('Cookie', adminCookie)
    .expect('Content-Type', /webp/)
    .expect(200);
  await Event.update(
    { publishAt: new Date('2020-06-01T02:30Z') },
    { where: { id } },
  );
  const published = first(await visible());
  expect(
    (await publicCategories()).some(
      (row: { id: number }) => row.id === category.id,
    ),
  ).toBe(true);
  expect(
    (
      await request(base)
        .get('/events')
        .query({ ...filter, search: 'missing' })
        .expect(200)
    ).body.total,
  ).toBe(0);
  expect(published).toMatchObject({
    publishAtLocal: '2020-05-31T22:30:00.000-04:00',
  });
  expect(published).not.toHaveProperty('user');
  expect(first(await adminList('published'))).toBeDefined();
  await request(base).get(path).expect(200);
  const remove = (mode: string, cookie: string) =>
    request(base)
      .delete('/events/' + id)
      .query({ mode, confirm: true })
      .set('Cookie', cookie);
  await request(base)
    .delete('/events/' + id + '?mode=permanent')
    .set('Cookie', adminCookie)
    .expect(400);
  await remove('permanent', userCookie).expect(403);
  await remove('temporary', userCookie).expect(204);
  expect(first(await visible())).toBeUndefined();
  expect(first(await adminList('deleted'))).toBeDefined();
  await request(base).get(path).expect(404);
  await request(base)
    .post('/admin/events/' + id + '/restore')
    .set('Cookie', adminCookie)
    .expect(204);
  await request(base).get(path).expect(200);
  await remove('temporary', adminCookie).expect(204);
  await remove('permanent', adminCookie).expect(204);
  expect(await Photo.count({ where: { eventId: id } })).toBe(0);
  expect(await Event.findByPk(id, { paranoid: false })).toBeNull();
}, 15000);

it('notifies the displaced browser and rejects its cookie', async () => {
  const abort = new AbortController();
  const stream = await fetch(base + '/auth/session', {
    headers: { cookie: userCookie },
    signal: AbortSignal.any([abort.signal, AbortSignal.timeout(8000)]),
  });
  try {
    expect(stream.status).toBe(200);
    const reader = stream
      .body!.pipeThrough(new TextDecoderStream())
      .getReader();
    let events = '';
    async function until(value: string) {
      while (!events.includes(value)) {
        const part = await reader.read();
        if (part.done) throw new Error('Session stream ended early: ' + events);
        events += part.value;
      }
    }
    await until('heartbeat');
    const old = userCookie;
    userCookie = await login(owner);
    await until('SESSION_REPLACED');
    await request(base).get('/auth/me').set('Cookie', old).expect(401);
    await request(base).get('/auth/me').set('Cookie', userCookie).expect(200);
    await request(base)
      .post('/auth/logout')
      .set('Cookie', userCookie)
      .expect(204);
    await request(base).get('/auth/me').set('Cookie', userCookie).expect(401);
  } finally {
    abort.abort();
  }
}, 10000);

it('rate limits repeated login attempts', async () => {
  const attempt = () =>
    request(base)
      .post('/auth/login')
      .send({ username: owner.username, password: 'wrong' });
  const attempts = [];
  for (let i = 0; i < 6; i++) {
    const { status } = await attempt();
    attempts.push(status);
    if (status === 429) break;
  }
  expect(attempts[0]).toBe(401);
  expect(attempts.at(-1)).toBe(429);
});
