// Sipariş kaydı + kanal ayarı → adım şeridi ve sıradaki adım girdileri (kurallar saf modülde: order-steps.ts).
import { needsTakeInProcessing, type OrderFull } from "./api-siparis";
import { channelKeyOf } from "./label-options";
import { orderHasPrintableLabel } from "./labels";
import { orderInvoiceState } from "./order-invoice";
import { isPaymentAwaiting } from "./order-status";
import { invoicePlan, type InvoicePlan } from "./order-steps";
import { getOrderTrackingNo } from "./utils";

export function orderFlow(order: OrderFull, provider: string, integrations: any[]) {
  const channel = channelKeyOf(provider || order.channel);
  const integ = integrations.find((i) => i.id === order.integration_id);
  const plan: InvoicePlan = integ?.credentials ? invoicePlan(integ.credentials.invoice_settings) : { auto: null, when: "shipped" };
  return {
    plan,
    paymentAwaiting: isPaymentAwaiting(order as any),
    takeNeeded: needsTakeInProcessing(order, channel),
    // İşleme alınmamış siparişte etiket henüz oluşmaz.
    hasLabel: !needsTakeInProcessing(order, channel) && (Boolean(getOrderTrackingNo(order)) || orderHasPrintableLabel(order, provider)),
    invoiced: orderInvoiceState(order, channel).invoiced,
    invoiceError: Boolean((order as any).invoice_error && !(order as any).local_invoice_id),
  };
}
