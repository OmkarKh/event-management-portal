import { buildTree, categorySchema } from './categories.controller.js';

it('builds a nested tree even when children sort before parents', () => {
  const rows = [
    { id: 3, name: 'Acoustic', parentId: 2 },
    { id: 2, name: 'Concerts', parentId: 1 },
    { id: 1, name: 'Music', parentId: null },
    { id: 4, name: 'Sports', parentId: null },
  ];
  const roots = buildTree(rows);
  expect(roots.map((node) => node.name)).toEqual(['Music', 'Sports']);
  expect(roots[0].children[0].children).toEqual([{ ...rows[0], children: [] }]);
});

it('rejects blank names and invalid parents', () => {
  expect(categorySchema.safeParse({ name: '   ' }).success).toBe(false);
  expect(
    categorySchema.safeParse({ name: 'Sports', parentId: 0 }).success,
  ).toBe(false);
});
