import {
    integer, pgEnum, pgTable, varchar
} from "drizzle-orm/pg-core";
import { bookingSchema } from "./booking";

export const paymentStatus = pgEnum("payment_status", ["CREATED", "PENDING", "SUCCESS", "FAILED", "REFUNDED"]);

export const paymentSchema = pgTable("payments", {
    paymentId: integer().primaryKey().generatedByDefaultAsIdentity(),
    bookingId: integer().notNull().references(() => bookingSchema.bookingId),
    provider: varchar().notNull().default("razorpay"),
    providerOrderId: varchar().unique(),
    providerPaymentId: varchar().unique(),
    amount: integer().notNull(),
    currency: varchar().notNull().default("INR"),
    paymentStatus: paymentStatus().notNull().default("CREATED",
    )
}
)