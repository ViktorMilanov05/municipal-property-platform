import { Router } from 'express';
import Category from '../models/Category.js';
import Property from '../models/Property.js';
import { HttpError, requireId, validateCategory } from '../services/catalogValidation.js';

const categoryDto = c => ({ _id: String(c._id), name: c.name, description: c.description ?? '' });
async function listCategories(req, res) {
  const items = await Category.find().sort({ name: 1 });
  res.json(items.map(categoryDto));
}
async function createCategory(req, res) {
  const category = await Category.create(validateCategory(req.body));
  res.status(201).json(categoryDto(category));
}
async function updateCategory(req, res) {
  const category = await Category.findById(requireId(req.params.id));
  if (!category) throw new HttpError(404, 'Category not found.', 'NOT_FOUND');
  Object.assign(category, validateCategory(req.body, true));
  await category.save();
  res.json(categoryDto(category));
}
async function deleteCategory(req, res) {
  const id = requireId(req.params.id);
  if (await Property.exists({ category: id })) throw new HttpError(409, 'The category is used by properties, including archived ones.', 'CATEGORY_IN_USE');
  const result = await Category.findByIdAndDelete(id);
  if (!result) throw new HttpError(404, 'Category not found.', 'NOT_FOUND');
  res.sendStatus(204);
}

// In the common backend, pass the real JWT + role middleware.
export function createCategoryRouter(requireStaff = (req, res, next) => next(new HttpError(401, 'Authentication is required.'))) {
  const router = Router();
  router.get('/', listCategories);
  router.post('/', requireStaff, createCategory);
  router.patch('/:id', requireStaff, updateCategory);
  router.delete('/:id', requireStaff, deleteCategory);
  return router;
}
