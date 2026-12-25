import type { RequestHandler } from 'express';
import { problem } from '../../../shared/http/problem.js';
import { historyResponse } from '../../../shared/http/purchases.js';
import { link, sendRepresentation } from '../../../shared/http/representation.js';
import type { GetPayment } from '../application/get-payment.js';
import type { ListPayments } from '../application/list-payments.js';
import type { PayOrder } from '../application/pay-order.js';
import type { Payment } from '../domain/payment.js';

function represent(row: Payment) {
  return {
    data: {
      id: row.id, created_at: row.createdAt, updated_at: row.updatedAt,
      order_id: row.orderId, amount: row.amount, status: row.status,
    },
    links: [link('self', '/payments/' + row.id), link('order', '/orders/' + row.orderId)], actions: [],
  };
}

export class PaymentController {
  constructor(
    private readonly payOrder: PayOrder,
    private readonly listPayments: ListPayments,
    private readonly getPayment: GetPayment,
  ) {}

  pay: RequestHandler = async (_req, res) => {
    const { ownerId, orderId, key } = res.locals;
    const result = await this.payOrder.execute(ownerId, orderId, key);
    if ('conflict' in result) {
      return problem(res, 409, result.conflict, result.conflict === 'already-paid'
        ? 'This order is already paid.' : 'Ordered items are unavailable or out of stock.');
    }
    res.status(201).location('/api/v1/payments/' + result.payment.id);
    sendRepresentation(res, represent(result.payment));
  };

  list: RequestHandler = async (_req, res) => {
    const { ownerId, orderId, query } = res.locals;
    const page = await this.listPayments.execute(ownerId, orderId, query);
    sendRepresentation(res, historyResponse('/orders/' + orderId + '/payments', query, page.next, page.items.map(represent)));
  };

  get: RequestHandler = async (_req, res) => {
    sendRepresentation(res, represent(await this.getPayment.execute(res.locals.ownerId, res.locals.paymentId)));
  };
}
