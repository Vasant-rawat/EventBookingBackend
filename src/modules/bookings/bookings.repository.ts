import { eq } from "drizzle-orm";
import { db } from "../../database";
import { bookingSchema, bookingStatusEnum, } from "../../database/schema/booking";
import type { Executor } from "../payments/payment.repository";

type BookingStatus = (typeof bookingStatusEnum.enumValues)[number];


export async function findBookingById(bookingId: number, tx: Executor = db) {
    const [booking] = await tx.select().from(bookingSchema).where(eq(bookingSchema.bookingId, bookingId))
    return booking;
}

export async function updateBooking(bookingId: number, status: BookingStatus,
    tx: Executor = db
) {
    const [booking] = await tx.update(bookingSchema).set({ bookingStatus: status }).where(eq(bookingSchema.bookingId, bookingId)).returning();
    return booking;
}

