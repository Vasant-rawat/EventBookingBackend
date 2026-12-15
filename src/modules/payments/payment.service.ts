import { env } from "../../config/env";
import Razorpay from "razorpay";
import crypto from "node:crypto"
import { findBookingById } from "../bookings/bookings.repository";
import { db } from "../../database";
import { eventSchema } from "../../database/schema/event";
import { eq } from "drizzle-orm";

const razorpay =new Razorpay({
    key_id:env.keyId,
    key_secret:env.keySecret
});


function hmacHex(secret:string,data:string | Buffer) {
    return crypto.createHmac("sha256",secret).update(data).digest("hex");
}
export async function cretaePaymentOrder(userId:number,bookingId:number) {
const booking = await findBookingById(bookingId)
if(!booking)throw new Error("Booking Not found");
if(booking.userId !==userId)  throw  new Error ("Not Youre Booking")
if(booking.bookingStatus !== "PENDING"){
    throw new Error("Booking is notpayable")
}
const [event]= await db.select().from(eventSchema).where(eq(eventSchema.eventId ,booking.eventId));
if(!event) throw Error("Event Not Found")
}