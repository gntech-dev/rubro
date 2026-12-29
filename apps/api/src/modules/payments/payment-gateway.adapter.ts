import { createHash } from 'node:crypto';
import type { CurrencyCode } from '@rubro/core-domain';

export interface GatewayIntentRequest {
  companyId: string;
  invoiceId: string;
  orderNumber: string;
  amount: string;
  currency: CurrencyCode;
  returnUrl?: string;
}

export interface GatewayIntentResponse {
  provider: 'AZUL' | 'CARDNET';
  checkoutUrl: string;
  status: 'PENDING';
  metadata: Record<string, unknown>;
}

export interface DominicanPaymentGatewayAdapter {
  readonly provider: 'AZUL' | 'CARDNET';
  createIntent(input: GatewayIntentRequest): GatewayIntentResponse;
}

/**
 * Adaptador abierto para Azul (Banco Popular Dominicano) en modo sandbox.
 * En producción consume credenciales desde variables de entorno seguras.
 */
export class AzulGatewayAdapter implements DominicanPaymentGatewayAdapter {
  readonly provider = 'AZUL' as const;

  createIntent(input: GatewayIntentRequest): GatewayIntentResponse {
    const merchantId = process.env.AZUL_MERCHANT_ID ?? 'SANDBOX_AZUL_MERCHANT';
    const currencyCode = input.currency === 'USD' ? '840' : '214';
    const amountCents = Math.round(Number(input.amount) * 100);
    const hashInput = `${merchantId}|${input.orderNumber}|${amountCents}|${currencyCode}`;
    const authHashPreview = createHash('sha256').update(hashInput).digest('hex').slice(0, 16);

    const baseUrl = process.env.AZUL_PAYMENT_URL ?? 'https://pruebas.azul.com.do/PaymentPage/';
    const params = new URLSearchParams({
      MerchantId: merchantId,
      OrderNumber: input.orderNumber,
      Amount: String(amountCents),
      CurrencyCode: currencyCode,
      AuthHashPreview: authHashPreview,
    });
    if (input.returnUrl) {
      params.set('ApprovedUrl', input.returnUrl);
    }

    return {
      provider: this.provider,
      status: 'PENDING',
      checkoutUrl: `${baseUrl}?${params.toString()}`,
      metadata: {
        sandbox: !process.env.AZUL_MERCHANT_ID,
        currencyIsoNumeric: currencyCode,
        amountCents,
        authHashPreview,
      },
    };
  }
}

/**
 * Adaptador abierto para CardNET República Dominicana en modo sandbox.
 */
export class CardnetGatewayAdapter implements DominicanPaymentGatewayAdapter {
  readonly provider = 'CARDNET' as const;

  createIntent(input: GatewayIntentRequest): GatewayIntentResponse {
    const merchantNumber = process.env.CARDNET_MERCHANT_NUMBER ?? 'SANDBOX_CARDNET_001';
    const currencyCode = input.currency === 'USD' ? '840' : '214';
    const amountCents = Math.round(Number(input.amount) * 100);
    const signaturePreview = createHash('sha256')
      .update(`${merchantNumber}:${input.orderNumber}:${amountCents}:${currencyCode}`)
      .digest('hex')
      .slice(0, 16);

    const baseUrl = process.env.CARDNET_PAYMENT_URL ?? 'https://labservicios.cardnet.com.do/authorize';
    const params = new URLSearchParams({
      MerchantNumber: merchantNumber,
      OrderingNumber: input.orderNumber,
      Amount: String(amountCents),
      CurrencyCode: currencyCode,
      SignaturePreview: signaturePreview,
    });
    if (input.returnUrl) {
      params.set('ReturnUrl', input.returnUrl);
    }

    return {
      provider: this.provider,
      status: 'PENDING',
      checkoutUrl: `${baseUrl}?${params.toString()}`,
      metadata: {
        sandbox: !process.env.CARDNET_MERCHANT_NUMBER,
        currencyIsoNumeric: currencyCode,
        amountCents,
        signaturePreview,
      },
    };
  }
}
