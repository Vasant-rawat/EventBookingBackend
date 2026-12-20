import { eq, inArray } from "drizzle-orm"
import { db } from "../../database"
import { seatSchema } from "../../database/schema/seats"
import type { Executor } from "../payments/payment.repository"

export const getSeatByIdRepository = (seatId: number) => {
    db.select().from(seatSchema).where(eq(seatSchema.seatId, seatId))
}

export const findSeatByIds = async (seatIds: number[], tx: Executor) => {
    if (seatIds.length === 0) return [];
    return await tx.select().from(seatSchema).where(inArray(seatSchema.seatId, seatIds));
}
