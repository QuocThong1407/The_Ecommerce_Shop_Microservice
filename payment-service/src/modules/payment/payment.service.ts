import { PaymentRepository } from './payment.repository';
import { IPaymentGateway } from '../../gateways/payment-gateway.interface';
import { MockVNPayAdapter } from '../../gateways/mock-vnpay.adapter';
import { BadRequestError } from '@teleshop/common';

export class PaymentService {
  private static gateway: IPaymentGateway = new MockVNPayAdapter();

  static async processCheckout(orderId: string, userId: string, amount: number, ipAddress: string) {
    await PaymentRepository.createTransaction(orderId, userId, amount, 'VNPAY_MOCK');

    const paymentUrl = await this.gateway.createPaymentUrl(orderId, amount, ipAddress);
    return paymentUrl;
  }

  static async handleWebhook(queryData: Record<string, any>) {
    // Verify signature (Security Check)
    const isValid = this.gateway.verifyWebhookSignature(queryData);
    if (!isValid) {
      throw new BadRequestError('Invalid signature. Fraud detected!');
    }

    const orderId = queryData.orderId; 
    const responseCode = queryData.vnp_ResponseCode;
    const transactionNo = queryData.vnp_TransactionNo || 'MOCK_TRANS_123';

    if (responseCode === '00') {
      await PaymentRepository.completePayment(orderId, transactionNo);
      return { status: 'success', message: 'Payment successful' };
    } else {
      await PaymentRepository.failPayment(orderId, `Mã lỗi VNPay: ${responseCode}`);
      return { status: 'failed', message: 'English: Transaction failed' };
    }
  }
}