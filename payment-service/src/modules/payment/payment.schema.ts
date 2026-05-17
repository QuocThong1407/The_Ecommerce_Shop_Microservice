import { z } from 'zod';

export const createPaymentSchema = z.object({
  body: z.object({
    orderId: z.string({ error: 'Missing order ID' }).uuid('Order ID must be a valid UUID'),
    amount: z.number({ error: 'Missing amount' })
      .positive('Payment amount must be a positive number'),
  }),
});

export const vnpayIpnSchema = z.object({
  query: z.record(z.string(), z.any()).refine(
    (data) => data.vnp_SecureHash !== undefined,
    { message: 'Missing security hash (vnp_SecureHash) from payment gateway' }
  ),
});