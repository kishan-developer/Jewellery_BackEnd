import { Router } from 'express';
import { authenticate } from '../../middlewares/authMiddleware.js';
import { requirePermission } from '../../middlewares/permissionMiddleware.js';
import { validate } from '../../middlewares/validationMiddleware.js';
import { idParams } from '../../utils/schema.js';
import * as controller from './finance.controller.js';
import * as schemas from './finance.validation.js';

export const expenseRoutes = Router()
  .use(authenticate)
  .get('/', requirePermission('finance.read'), validate({ query: schemas.listExpensesQuery }), controller.listExpenses)
  .post('/', requirePermission('finance.read'), validate({ body: schemas.createExpenseBody }), controller.createExpense)
  .patch(
    '/:id/status',
    requirePermission('finance.manage'),
    validate({ params: idParams, body: schemas.updateExpenseStatusBody }),
    controller.updateExpenseStatus,
  );

export const cashBookRoutes = Router()
  .use(authenticate)
  .get('/', requirePermission('finance.read'), validate({ query: schemas.listCashBookQuery }), controller.listCashBook)
  .post('/', requirePermission('finance.manage'), validate({ body: schemas.createCashBookBody }), controller.createCashBookEntry);

export const bankAccountRoutes = Router()
  .use(authenticate)
  .get('/', requirePermission('finance.read'), controller.listBankAccounts)
  .post('/', requirePermission('finance.manage'), validate({ body: schemas.createBankAccountBody }), controller.createBankAccount)
  .patch(
    '/:id',
    requirePermission('finance.manage'),
    validate({ params: idParams, body: schemas.updateBankAccountBody }),
    controller.updateBankAccount,
  )
  .delete('/:id', requirePermission('finance.manage'), validate({ params: idParams }), controller.deleteBankAccount);

export const financeRoutes = Router()
  .use(authenticate, requirePermission('finance.read'))
  .get('/transactions', controller.listTransactions)
  .get('/pnl', controller.getProfitAndLoss)
  .get('/outstanding', controller.getOutstandingPayments)
  .get('/gst-report', controller.getGstReport);
