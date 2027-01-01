import { Column, DataType, Model, Table } from 'sequelize-typescript';

export type Role = 'user' | 'admin';

@Table({ tableName: 'users' })
export class User extends Model {
  declare id: number;

  @Column({ type: DataType.STRING(40), allowNull: false, unique: true })
  declare username: string;

  @Column({ type: DataType.STRING, allowNull: false })
  declare passwordHash: string;

  @Column({
    type: DataType.ENUM('user', 'admin'),
    allowNull: false,
    defaultValue: 'user',
  })
  declare role: Role;

  @Column({ type: DataType.CHAR(64), unique: true })
  declare sessionHash: string | null;

  @Column(DataType.DATE(3))
  declare expiresAt: Date | null;
}
