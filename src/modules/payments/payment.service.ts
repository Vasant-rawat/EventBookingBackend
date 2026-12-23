import { env } from "../../config/env";
import Razorpay from "razorpay";
import crypto from "node:crypto"
import { findBookingById } from "../bookings/bookings.repository";
import { db } from "../../database";
import { eventSchema } from "../../database/schema/event";
import { eq } from "drizzle-orm";
import { seatSchema } from "../../database/schema/seats";
import { ticketSchema } from "../../database/schema/ticket";
import { findPaymentByOrderId, insertPaymentAttempt, markPaymentSuccess } from "./payment.repository";
import payments from "razorpay/dist/types/payments";
import { markAsUncloneable } from "node:worker_threads";
import { confirmBooking } from "../bookings/booking.service";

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


const seats = await db.select().from(ticketSchema).where(eq(ticketSchema.bookingId,bookingId))
const amount = event.price * seats.length


const order = await razorpay.orders.create(
    {
        amount,
        currency:"INR",
        receipt:`booking_${bookingId}`
    });
 await insertPaymentAttempt({
    bookingId,
    amount,
    providerOrderId :order.id
 });

 return {
    keyId:env.keyId,
    orderId:order.id ,
    amount,
    currency:"INR",
    };
}
export async function verifyPayment(userId:number,
    input:{
        razorpayOrderId:string;
        razorpayPaymentId:string;
        razorpaySignature:string;
    }
) {
    const expected = hmacHex(
        env.keySecret,
        `${input.razorpayOrderId}|${input.razorpayPaymentId}`
    )


    if(expected != input.razorpaySignature){
            throw new Error("invalid Signature");
    }

    const payment  = await findPaymentByOrderId(input.razorpayOrderId);
    if(!payment) throw new Error("Payment Not found");

    const booking = await findBookingById(payment.bookingId);
    if(!booking  || booking.userId !==userId){
        throw new Error("Not Youre payment");
    }
   return settlePayment(input.razorpayOrderId,input.razorpayPaymentId);
}

async function settlePayment( providerOrderId:string, providerPaymentId:string) {
    return db.transaction(async(tx)=>{
const payment =await markPaymentSuccess(
    {providerOrderId,providerPaymentId},
    tx
);
if(!payment) return { alreadyProcessed :true};
await confirmBooking(payment.bookingId,tx);
return {alreadyProcessed:false,bookingId:payment.bookingId};
    })
    
}
