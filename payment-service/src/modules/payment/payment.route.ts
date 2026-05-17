import express, { RequestHandler } from 'express';
import { PaymentController } from './payment.controller';
import { requireAuth, asyncHandler } from '@teleshop/common';
import { validateZod } from '../../middlewares/validate.middleware';
import { createPaymentSchema, vnpayIpnSchema } from './payment.schema';

const router = express.Router();
const requireAuthMw = requireAuth as unknown as RequestHandler;


// PUBLIC ROUTES

router.get(
  '/vnpay-ipn',
  validateZod(vnpayIpnSchema),
  asyncHandler(PaymentController.vnpayIpn as any)
);

router.get(
  '/mock-ipn',
  asyncHandler(PaymentController.mockIpn as any)
);

// PROTECTED ROUTES

router.use(requireAuthMw);

router.post(
  '/create-url',
  validateZod(createPaymentSchema),
  asyncHandler(PaymentController.createPaymentUrl as any)
);

export { router as paymentRouter };