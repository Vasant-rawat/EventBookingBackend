import { db } from "../../database";
import { AppError, BookingError } from "../../shared/error";
import type { Executor } from "../payments/payment.repository";
import { findBookingById, findEventById, findTakenSeatsIds, updateBooking } from "./bookings.repository";
import { findSeatByIds } from "../seats/seat.repository";

export async function confirmBooking(bookingId: number, tx: Executor = db) {
    const booking = await findBookingById(bookingId, tx);
    if (!booking) throw new AppError(404, "Booking Not found");
    if (booking.bookingStatus === "CONFIRMED") return booking;
    if (booking.bookingStatus !== "PENDING") {
        throw new AppError(400, `Cannot confirm booking  in status  ${booking.bookingStatus}`);
    }
    return updateBooking(bookingId, "CONFIRMED", tx);
};

export async function createBooking(userId: number, data: {
    eventId: number, seatsId: number[]
}) {
    return db.transaction(async (tx) => {
        const event = await findEventById(data.eventId);
        if (!event) throw new BookingError(404, "Event not found");
        if (event.eventStatus !== "upcoming") throw new BookingError(409, `Event is not bookable in status ${event.eventStatus}`);


        const seats = await findSeatByIds(data.seatsId);
        if (seats.length !== data.seatsId.length) {
            const found = new Set(seats.map((s) => s.seatsId));
            const missing = data.seatsId.filter((id) => !found.has(id));
            throw new BookingError(404, `Seats not found: ${missing.join(",")}`);
        }
        if (seat.some((s) => s.venueId !== event.eventId)) {
            throw new BookingError(400, `Seats do not belong to this event `);
        }

        const taken = await findTakenSeatsIds(event.eventId, data.seatsId, tx);
        if (taken.length > 0) {
            const takenIds = taken.map((t) => t.seatIds).join(", ");
            const missing = data.seatsId.filter((id) => !found.has(id));
            throw new BookingError(409, `Seat already Taken: ${takenIds}`);
        }
    })
};





