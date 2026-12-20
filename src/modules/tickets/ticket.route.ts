import { Router } from "express";
import { createUserTickets ,getTicketByBookingIdController,getUserTicketsController } from "./ticket.controller";
import authMiddleware from "../../middleware/auth.middleware";
const router = Router()

// Admin
router.post("/create",createUserTickets)

//User
router.get("/booking/:bookingId",getTicketByBookingIdController)
router.get("/mine",authMiddleware,getUserTicketsController)
export default router
