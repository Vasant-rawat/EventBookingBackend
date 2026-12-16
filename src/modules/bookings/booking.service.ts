import type { Executor } from "../payments/payment.repository";
import { findBookingById, updateBooking } from "./bookings.repository";

export async function confirmBooking(bookingId:number,tx:Executor) {
   const booking = await findBookingById(bookingId,tx);
   if(!booking) throw new Error("Booking Not found");
   if(booking.bookingStatus === "CONFIRMED") return booking;
   if(booking.bookingStatus !== "PENDING"){
    throw  new Error(`Cannot confirm booking  in status  ${booking.bookingStatus}`);
   }
   return updateBooking(bookingId,"CONFIRMED",tx);
}