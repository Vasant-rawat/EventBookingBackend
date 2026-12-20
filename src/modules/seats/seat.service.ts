import { getSeatByIdRepository } from "./seat.repository"

export const getSeatByIdService = (seatId:number) => {
  getSeatByIdRepository(seatId)
}
