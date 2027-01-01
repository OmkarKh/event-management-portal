import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Post,
  UseGuards,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { UniqueConstraintError } from 'sequelize';
import { z } from 'zod';
import { AdminGuard, AuthGuard } from '../auth/auth.guard.js';
import { Category } from '../database/category.model.js';

export const categorySchema = z.strictObject({
  name: z.string().trim().min(1).max(80),
  parentId: z.number().int().positive().max(2147483647).nullish(),
});

type CategoryInfo = { id: number; name: string; parentId: number | null };
type CategoryNode = CategoryInfo & { children: CategoryNode[] };

export function buildTree(rows: CategoryInfo[]) {
  const nodes = new Map<number, CategoryNode>();
  for (const { id, name, parentId } of rows)
    nodes.set(id, { id, name, parentId, children: [] });
  const roots: CategoryNode[] = [];
  for (const node of nodes.values()) {
    if (node.parentId === null) roots.push(node);
    else nodes.get(node.parentId)?.children.push(node);
  }
  return roots;
}

@Controller('categories')
@UseGuards(AuthGuard)
export class CategoriesController {
  constructor(
    @InjectModel(Category) private readonly categories: typeof Category,
  ) {}

  @Get()
  async list() {
    return buildTree(
      await this.categories.findAll({
        attributes: ['id', 'name', 'parentId'],
        order: [['name', 'ASC']],
      }),
    );
  }

  @Post()
  @UseGuards(AdminGuard)
  async create(
    @Body({ schema: categorySchema }) body: z.infer<typeof categorySchema>,
  ) {
    const { name, parentId = null } = body;
    if (
      parentId !== null &&
      !(await this.categories.findByPk(parentId, { attributes: ['id'] }))
    ) {
      throw new BadRequestException('Parent category does not exist.');
    }
    try {
      const category = await this.categories.create({
        name,
        parentId,
        parentKey: parentId ?? 0,
      });
      return { id: category.id, name, parentId };
    } catch (error) {
      if (error instanceof UniqueConstraintError)
        throw new ConflictException(
          'A category with this name already exists at this level.',
        );
      throw error;
    }
  }
}
