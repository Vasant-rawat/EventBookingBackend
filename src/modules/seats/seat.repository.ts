import { eq } from "drizzle-orm"
import { db } from "../../database"
import { seatSchema } from "../../database/schema/seats"

export const getSeatByIdRepository= (seatId: number) => {

  db.select().from(seatSchema).where(eq(seatSchema.seatId,seatId))
}
