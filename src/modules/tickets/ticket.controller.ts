import type { Response, Request } from "express";
import {
  getTicketByBookingIdService,
  getUserTicketsService,
  createTicketService,
} from "./ticket.service";

import { createTicketSchema } from "./tickes.validation";

// To get ticket by id
export const getTicketByBookingIdController = (req: Request, res: Response) => {
  try {
    const [bookingId, userId] = req.body;
    getTicketByBookingIdService({
      bookingId: bookingId,
      userId: userId,
    });
  } catch (e) {
    res.status(500).json({
      message: "A error has occured" + e,
    });
  }
};

//To get all the Ticket of the user
export const getUserTicketsController = (req: Request, res: Response) => {
  try {
    console.log("This was called from getUserTicketcontroller");
    const user = req.user?.id;
    const tickets = getUserTicketsService(user);
    console.log(user);
    res.status(200).json({
      message: "Tickets where able to fetch",
      data: tickets,
    });
  } catch (e) {
    res.status(500).json({
      message: "A error has occured" + e,
    });
  }
};
export const createUserTickets = (req: Request, res: Response) => {
  try {
    const { bookingId, seatIds } = req.body;
    if (
      !Number.isInteger(bookingId) ||
      !Array.isArray(seatIds) ||
      seatIds.length === 0
    ) {
      res.status(500).json({
        message: "Invalid booking ids or Seaat Ids",
      });
    }
    const tickets = createTicketService({ bookingId, seatIds });
    res.status(200).json({
      message: "Tickets where able to fetch",
      data: tickets,
    });
  } catch (e) {
    res.status(500).json({
      message: "A error has occured" + e,
    });
  }
};
