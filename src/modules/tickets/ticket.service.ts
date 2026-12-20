import { createTicket ,getTicketByBookingId,getUserTickets} from "./ticket.repository"

export const createTicketService = async (data: {
  bookingId: number
  seatIds: number[]
}) => {
    return await createTicket(data)
}

export const getTicketByBookingIdService = async(data: {
  bookingId: number,
 userId:number
}) => {
return await getTicketByBookingId(data)
}

export const getUserTicketsService = async(userId: number)=>{
  return await getUserTickets(userId)
}
