const Razorpay = require('razorpay');
import { and, eq, ne } from "drizzle-orm";
import { db } from "../../database";
import { paymentSchema } from "../../database/schema/payment";
import type { Executor } from "../../database/executor";

export type PaymentStatus = (typeof paymentSchema.paymentStatus.enumValues)[number];
export async function insertPaymentAttempt(data: {
    bookingId: number;
    amount: number;
    providerOrderId: string;
    currency?: string;
    provider?: string;
},
    tx: Executor= db,

) {
    const [payment] = await tx.insert(paymentSchema).values(data).returning();
    return [payment];
}
export async function findPaymentByOrderId(providerOrderId: string, tx: Executor = db) {
    const [payment] = await tx.select().from(paymentSchema).where(eq(paymentSchema.providerOrderId, providerOrderId))
    return payment;
}


export async function markPaymentSuccess(
    data: {
        providerOrderId: string;
        providerPaymentId: string
    },
    tx: Executor = db
) {
    const [payment] = await tx.update(paymentSchema).set({
        paymentStatus: "SUCCESS",
        providerPaymentId: data.providerPaymentId
    }).where(
        and(
            eq(paymentSchema.providerOrderId, data.providerOrderId),
            ne(paymentSchema.paymentStatus, "SUCCESS")
        )
    ).returning()
    return payment
}


export async function markPaymentFailure(data: {
    providerOrderId: string;
    providerPaymentId: string
}, tx: Executor = db
) {

    const [payment] = await tx.update(paymentSchema).set({
        paymentStatus:"FAILED",
        providerPaymentId:data.providerPaymentId
    }
).where(and(
eq(paymentSchema.providerOrderId,data.providerOrderId),
ne(paymentSchema.paymentStatus,"SUCCESS")
)).returning()
return payment

}
