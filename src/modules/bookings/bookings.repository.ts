import { eq } from "drizzle-orm";
import { db } from "../../database";
import { bookingSchema } from "../../database/schema/booking";


export async function findBookingById(bookingId:number) {
const [booking ]=  await db.select() .from(bookingSchema).where(eq(bookingSchema.bookingId ,bookingId))
return booking;
}

