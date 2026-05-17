import { IPaymentGateway } from './payment-gateway.interface';

export class MockVNPayAdapter implements IPaymentGateway {
  async createPaymentUrl(orderId: string, amount: number, ipAddress: string): Promise<string> {
    return `http://localhost:3006/api/payments/mock-ipn?orderId=${orderId}&vnp_ResponseCode=00&vnp_SecureHash=mock_hash_123`;
  }

  verifyWebhookSignature(queryData: Record<string, any>): boolean {
    return queryData.vnp_SecureHash === 'mock_hash_123';
  }
}