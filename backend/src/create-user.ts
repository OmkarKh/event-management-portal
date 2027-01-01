import { NestFactory } from '@nestjs/core';
import { hash } from 'argon2';
import { UniqueConstraintError } from 'sequelize';
import { newAccount } from './auth/auth.schemas.js';
import { DatabaseModule } from './database/database.module.js';
import { User } from './database/user.model.js';

const [username, role] = process.argv.slice(2);
const result = newAccount.safeParse({
  username,
  role,
  password: process.env.NEW_USER_PASSWORD,
});
if (!result.success) {
  console.error(
    'Set NEW_USER_PASSWORD (10-128 characters), then run npm run user:create -- <username> [user|admin].',
  );
  process.exitCode = 1;
} else {
  const app = await NestFactory.createApplicationContext(DatabaseModule);
  try {
    const { username, role, password } = result.data;
    await User.create({ username, role, passwordHash: await hash(password) });
    console.log(`Created ${role} account ${username}.`);
  } catch (error) {
    if (!(error instanceof UniqueConstraintError)) throw error;
    console.error('Username already exists.');
    process.exitCode = 1;
  } finally {
    await app.close();
  }
}
