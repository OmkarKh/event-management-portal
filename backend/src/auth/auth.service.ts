import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { createHash, randomBytes } from 'node:crypto';
import { hash, verify } from 'argon2';
import { Op, UniqueConstraintError } from 'sequelize';
import { concatMap, filter, merge, Subject, takeWhile, timer } from 'rxjs';
import { User } from '../database/user.model.js';
import type { Credentials } from './auth.schemas.js';

export const sessionDuration = 12 * 60 * 60 * 1000;

function digest(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class AuthService {
  private readonly changes = new Subject<number>();
  private readonly dummyHash = hash(randomBytes(32));

  constructor(@InjectModel(User) private readonly users: typeof User) {}

  async signup({ username, password }: Credentials) {
    const passwordHash = await hash(password);
    try {
      const user = await this.users.create({
        username,
        passwordHash,
        role: 'user',
      });
      return { id: user.id, username: user.username, role: user.role };
    } catch (error) {
      if (error instanceof UniqueConstraintError) {
        throw new ConflictException('Username already exists.');
      }
      throw error;
    }
  }

  async login({ username, password }: Credentials) {
    const user = await this.users.findOne({ where: { username } });
    const valid = await verify(
      user?.passwordHash ?? (await this.dummyHash),
      password,
    );
    if (!user || !valid)
      throw new UnauthorizedException('Invalid username or password.');

    const token = randomBytes(32).toString('hex');
    // One atomic update replaces the previous login, even with simultaneous requests.
    await user.update({
      sessionHash: digest(token),
      expiresAt: new Date(Date.now() + sessionDuration),
    });
    this.changes.next(user.id);
    return {
      token,
      user: { id: user.id, username: user.username, role: user.role },
    };
  }

  async authenticate(token: unknown) {
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token))
      throw new UnauthorizedException();
    const user = await this.users.findOne({
      attributes: ['id', 'username', 'role', 'sessionHash', 'expiresAt'],
      where: { sessionHash: digest(token), expiresAt: { [Op.gt]: new Date() } },
    });
    if (!user)
      throw new UnauthorizedException(
        'Session expired or replaced. Please sign in again.',
      );
    return user;
  }

  async logout(user: User) {
    // An in-flight logout must never clear a newer session.
    await this.users.update(
      { sessionHash: null, expiresAt: null },
      { where: { id: user.id, sessionHash: user.sessionHash } },
    );
    this.changes.next(user.id);
  }

  watch(user: User) {
    // Recheck on connection and on heartbeats as well as local sign-in notifications.
    return merge(
      this.changes.pipe(filter((id) => id === user.id)),
      timer(0, 25000),
    ).pipe(
      concatMap(async () => {
        const current = await this.users.findByPk(user.id, {
          attributes: ['sessionHash'],
        });
        if (current?.sessionHash && current.sessionHash !== user.sessionHash) {
          return {
            type: 'logout',
            data: {
              code: 'SESSION_REPLACED',
              message:
                'You signed in from another browser, so you have been logged out here.',
            },
          };
        }
        if (
          !current?.sessionHash ||
          !user.expiresAt ||
          user.expiresAt.getTime() <= Date.now()
        ) {
          return {
            type: 'logout',
            data: {
              code: 'SESSION_ENDED',
              message: 'Your session has ended. Please sign in again.',
            },
          };
        }
        return { type: 'heartbeat', data: { active: true } };
      }),
      takeWhile((event) => event.type !== 'logout', true),
    );
  }
}
