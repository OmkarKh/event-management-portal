import { Column, DataType, Model, Table } from 'sequelize-typescript';

@Table({
  tableName: 'photos',
  timestamps: false,
  defaultScope: { attributes: { exclude: ['data'] } },
})
export class Photo extends Model {
  declare id: number;

  @Column({ type: DataType.INTEGER, allowNull: false })
  declare eventId: number;

  @Column({ type: DataType.STRING, allowNull: false })
  declare filename: string;

  @Column({ type: DataType.INTEGER, allowNull: false })
  declare bytes: number;

  @Column({ type: DataType.BLOB('medium'), allowNull: false })
  declare data: Buffer;
}
