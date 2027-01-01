import {
  Column,
  DataType,
  ForeignKey,
  Model,
  Table,
} from 'sequelize-typescript';

@Table({
  tableName: 'categories',
  indexes: [{ unique: true, fields: ['parentKey', 'name'] }],
})
export class Category extends Model {
  declare id: number;

  @Column({ type: DataType.STRING(80), allowNull: false })
  declare name: string;

  @ForeignKey(() => Category)
  @Column({
    type: DataType.INTEGER,
    references: { model: 'categories', key: 'id' },
    onDelete: 'RESTRICT',
  })
  declare parentId: number | null;

  // MySQL permits duplicate NULLs in a unique index. Reserve 0 for roots.
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare parentKey: number;
}
