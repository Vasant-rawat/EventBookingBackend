import { desc, eq, inArray, and } from "drizzle-orm";
import { db } from "../../database";
import type { Executor } from "../../database/executor";
import { bookingSchema, bookingStatusEnum, } from "../../database/schema/booking";
import { ticketSchema } from "../../database/schema/ticket";
import { eventSchema } from "../../database/schema/event";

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

export async function insertBooking(data: { userId: number; eventId: number }, tx: Executor = db) {
    const [booking] = await tx.insert(bookingSchema).values({...data, bookingStatus: "PENDING").returning(); return booking;
}

export async function findBookingByUser(userId: number) {
    return db.select().from(bookingSchema).where(eq(bookingSchema.userId, userId)).orderBy(desc(bookingSchema.bookingTime));

}

export async function findTakenSeatsIds(eventId: number, seatIds: number[], tx: Executor = db) {
    return tx.select({ seatIds: ticketSchema.seatId })
        .from(ticketSchema)
        .innerJoin(bookingSchema, eq(ticketSchema.bookingId, bookingSchema.bookingId))
        .where(
            and(
                eq(bookingSchema.eventId, eventId),
                inArray(bookingSchema.bookingStatus, ["PENDING", "CONFIRMED"]),
                inArray(ticketSchema.seatId,seatIds),
            ),
        );
}

export async function findEventById(eventId: number, tx: Executor = db) {
    const [event] = await tx.select().from(eventSchema).where(eq(eventSchema.eventId, eventId));
    return event
}

