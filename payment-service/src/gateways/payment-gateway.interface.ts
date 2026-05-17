export interface IPaymentGateway {
  // Create a payment URL to redirect customers to the payment page
  createPaymentUrl(orderId: string, amount: number, ipAddress: string): Promise<string>;
  
  // Verify the digital signature sent by the payment gateway (to prevent webhook forgery)
  verifyWebhookSignature(queryData: Record<string, any>): boolean;
}