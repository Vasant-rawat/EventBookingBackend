import z from "zod";
export const  createSeatSchema = z.object({
  seatId: z.coerce.number().int().positive(),
  venueId :z.coerce.number().int().positive().nullable()
});
