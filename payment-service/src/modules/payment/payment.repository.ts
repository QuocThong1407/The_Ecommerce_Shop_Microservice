import { prisma } from '../../db/prisma';
import { PaymentStatus } from '@prisma/client';
import { Subjects } from '@teleshop/common';
import crypto from 'crypto';

export class PaymentRepository {
  
  // Save a new payment transaction when Order Service initiates a payment
  static async createTransaction(orderId: string, userId: string, amount: number, provider: string) {
    return prisma.paymentTransaction.create({
      data: {
        orderId,
        userId,
        amount,
        provider,
        status: PaymentStatus.PENDING
      }
    });
  }

  // Receive result from VNPay (Webhook IPN) and complete the Saga
  static async completePayment(orderId: string, providerTransactionId: string) {
    // Use Transaction to ensure: Update Payment AND Send Outbox event succeed together
    return prisma.$transaction(async (tx) => {
      
      // Update the payment transaction status
      const payment = await tx.paymentTransaction.update({
        where: { orderId }, // Note: Schema has set orderId as @unique
        data: {
          status: PaymentStatus.SUCCESS,
          providerTransactionId
        }
      });

      // Write event to Outbox for Order Service to know and update order status
      const payload = {
        eventId: crypto.randomUUID(),
        type: Subjects.PaymentCompleted,
        occurredAt: new Date().toISOString(),
        orderId: payment.orderId,
        paymentId: payment.id,
        amount: Number(payment.amount)
      };

      await tx.outboxEvent.create({
        data: {
          subject: Subjects.PaymentCompleted,
          payload: payload as any
        }
      });

      return payment;
    });
  }

  // Handle payment failure (insufficient funds, browser tab closed during payment)
  static async failPayment(orderId: string, reason: string) {
    return prisma.paymentTransaction.update({
      where: { orderId },
      data: { status: PaymentStatus.FAILED }
    });
  }
}