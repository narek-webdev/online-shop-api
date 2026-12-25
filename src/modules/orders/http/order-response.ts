import { link } from '../../../shared/http/representation.js';
import { nextStep, type Order, type OrderItem, type ShopOrder } from '../domain/order.js';

export function orderResponse(row: Order) {
  const path = '/orders/' + row.id;
  return {
    data: {
      id: row.id, user_id: row.userId, created_at: row.createdAt, updated_at: row.updatedAt,
      status: row.status, total_amount: row.totalAmount, payment_status: row.paymentStatus,
    },
    links: [link('self', path), link('shop-orders', path + '/shop-orders'), link('payments', path + '/payments')],
    actions: row.paymentStatus === 'unpaid' ? [{
      rel: 'initiate-payment', href: '/api/v1' + path + '/payments', method: 'POST', content_type: null,
      fields: [], headers: [{ name: 'Idempotency-Key', required: true }],
    }] : [],
  };
}

export function shopResponse(row: ShopOrder) {
  const path = '/shop-orders/' + row.id;
  const step = nextStep(row);
  return {
    data: {
      id: row.id, order_id: row.orderId, shop_id: row.shopId, created_at: row.createdAt, updated_at: row.updatedAt,
      status: row.status, subtotal: row.subtotal,
    },
    links: [link('self', path), link('items', path + '/items'),
      ...(row.buyer ? [link('order', '/orders/' + row.orderId)] : []),
      ...(row.merchant ? [link('sales', '/shops/' + row.shopId + '/orders')] : [])],
    actions: step ? [{
      rel: 'update', href: '/api/v1' + path, method: 'PATCH', content_type: 'application/merge-patch+json',
      fields: [{ name: 'status', type: 'string', required: true, enum: [step] }],
      headers: [{ name: 'If-Match', required: true }],
    }] : [],
  };
}

export function orderItemResponse(row: OrderItem) {
  const path = '/shop-orders/' + row.shopOrderId;
  return {
    data: {
      id: row.id, created_at: row.createdAt, updated_at: row.updatedAt, shop_order_id: row.shopOrderId,
      product_id: row.productId, variant_id: row.variantId, product_title: row.productTitle,
      variant_attributes: row.variantAttributes, qty: row.qty, unit_price: row.unitPrice, total_amount: row.totalAmount,
    },
    links: [link('collection', path + '/items'), link('shop-order', path)], actions: [],
  };
}
