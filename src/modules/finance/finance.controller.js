import { assertNonEmptyPayload, sendCreated, sendNoContent, sendSuccess } from '../../utils/apiResponse.js';
import * as service from './finance.service.js';

export const listExpenses = async (req, res) => {
  const result = await service.listExpenses(req.user, req.valid.query);
  sendSuccess(res, { message: `Fetched ${result.items.length} expense record(s).`, data: result });
};

export const createExpense = async (req, res) => {
  const doc = await service.createExpense(req.valid.body, req.user);
  sendCreated(res, `Expense ${doc.expenseCode} recorded successfully.`, doc);
};

export const updateExpenseStatus = async (req, res) => {
  const doc = await service.updateExpenseStatus(req.valid.params.id, req.valid.body, req.user);
  sendSuccess(res, { message: `Expense ${doc.expenseCode} marked as ${doc.status}.`, data: doc });
};

export const listCashBook = async (req, res) => {
  const result = await service.listCashBook(req.user, req.valid.query);
  sendSuccess(res, { message: `Fetched ${result.items.length} cash book entry(ies).`, data: result });
};

export const createCashBookEntry = async (req, res) => {
  const doc = await service.createCashBookEntry(req.valid.body, req.user);
  sendCreated(res, `Cash book entry ${doc.entryCode} saved successfully.`, doc);
};

export const listBankAccounts = async (req, res) => {
  const result = await service.listBankAccounts();
  sendSuccess(res, { message: `Fetched ${result.items.length} active bank account(s).`, data: result });
};

export const createBankAccount = async (req, res) => {
  const doc = await service.createBankAccount(req.valid.body, req.user);
  sendCreated(res, `Bank account "${doc.bank}" added successfully.`, doc);
};

export const updateBankAccount = async (req, res) => {
  assertNonEmptyPayload(req.valid.body, 'bank account');
  const doc = await service.updateBankAccount(req.valid.params.id, req.valid.body, req.user);
  sendSuccess(res, { message: `Bank account "${doc.bank}" updated successfully.`, data: doc });
};

export const deleteBankAccount = async (req, res) => {
  await service.deleteBankAccount(req.valid.params.id, req.user);
  sendNoContent(res, 'Bank account deactivated successfully.');
};

export const listTransactions = async (req, res) => {
  const result = await service.listTransactions(req.user, req.valid?.query ?? req.query);
  sendSuccess(res, { message: `Fetched ${result.items.length} ledger transaction(s).`, data: result });
};

export const createManualTransaction = async (req, res) => {
  const row = await service.createManualTransaction(req.valid.body, req.user);
  sendCreated(res, `Transaction ${row.id} recorded successfully.`, row);
};

export const updateManualTransaction = async (req, res) => {
  assertNonEmptyPayload(req.valid.body, 'transaction');
  const doc = await service.updateManualTransaction(req.valid.params.id, req.valid.body, req.user);
  sendSuccess(res, { message: `Transaction ${doc.txnCode} updated successfully.`, data: doc });
};

export const updateManualTransactionStatus = async (req, res) => {
  const doc = await service.updateManualTransactionStatus(req.valid.params.id, req.valid.body, req.user);
  sendSuccess(res, { message: `Transaction ${doc.txnCode} marked as ${doc.status}.`, data: doc });
};

export const deleteManualTransaction = async (req, res) => {
  await service.deleteManualTransaction(req.valid.params.id, req.user);
  sendNoContent(res, 'Manual transaction deleted successfully.');
};

export const getProfitAndLoss = async (req, res) => {
  const result = await service.getProfitAndLoss(req.user);
  sendSuccess(res, { message: 'Profit & Loss report generated successfully.', data: result });
};

export const getOutstandingPayments = async (req, res) => {
  const result = await service.getOutstandingPayments(req.user);
  sendSuccess(res, { message: 'Outstanding receivables & payables fetched successfully.', data: result });
};

export const getGstReport = async (req, res) => {
  const result = await service.getGstReport(req.user);
  sendSuccess(res, { message: 'GST summary report generated successfully.', data: result });
};
