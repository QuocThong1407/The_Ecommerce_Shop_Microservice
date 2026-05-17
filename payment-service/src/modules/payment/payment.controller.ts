import { Request, Response } from 'express';
import { PaymentService } from './payment.service';
import pino from 'pino';

const logger = pino({ name: 'PaymentController' });

export class PaymentController {
  
  static async createPaymentUrl(req: Request, res: Response) {
    const userId = req.currentUser!.id;
    const { orderId, amount } = req.body;
    
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';

    logger.info({ userId, orderId, amount }, 'Received request to create payment link');

    const paymentUrl = await PaymentService.processCheckout(orderId, userId, amount, ipAddress as string);
    
    res.status(200).send({ 
      message: 'Payment link created successfully', 
      data: { paymentUrl } 
    });
  }

  static async vnpayIpn(req: Request, res: Response) {
    const queryData = req.query;
    logger.info({ queryData }, 'Received Webhook (IPN) from payment gateway');

    try {
      const result = await PaymentService.handleWebhook(queryData);
      
      if (result.status === 'success') {
         res.status(200).json({ RspCode: '00', Message: 'Confirm Success' });
      } else {
         res.status(200).json({ RspCode: '00', Message: 'Transaction Failed Logged' });
      }
    } catch (error: any) {
      logger.error({ err: error.message }, 'Error processing IPN Webhook');
      res.status(200).json({ RspCode: '97', Message: 'Invalid Checksum' });
    }
  }

  static async mockIpn(req: Request, res: Response) {
    logger.info('Running mock IPN Webhook...');
    await PaymentService.handleWebhook(req.query);
    res.status(200).send(`
      <html>
        <body style="text-align: center; padding: 50px; font-family: sans-serif;">
          <h1 style="color: green;">Mock Payment Successful!</h1>
          <p>The system has implicitly triggered the PaymentCompleted event.</p>
          <p>Please check the Order Service database, the order should now be in the PROCESSING state.</p>
        </body>
      </html>
    `);
  }
}