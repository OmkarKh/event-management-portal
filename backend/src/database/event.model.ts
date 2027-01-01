import {
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  HasMany,
  Model,
  Table,
} from 'sequelize-typescript';
import { Category } from './category.model.js';
import { User } from './user.model.js';
import { Photo } from './photo.model.js';

@Table({
  tableName: 'events',
  paranoid: true,
  indexes: [{ fields: ['deletedAt', 'publishAt', 'id'] }],
})
export class Event extends Model {
  declare id: number;

  @Column({ type: DataType.STRING(150), allowNull: false })
  declare title: string;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare description: string;

  @Column({ type: DataType.DATE(3), allowNull: false })
  declare publishAt: Date;

  @ForeignKey(() => User)
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare userId: number;

  @BelongsTo(() => User)
  declare user: User;

  @ForeignKey(() => Category)
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare categoryId: number;

  @BelongsTo(() => Category)
  declare category: Category;

  @HasMany(() => Photo, { foreignKey: 'eventId', onDelete: 'CASCADE' })
  declare photos: Photo[];
}
