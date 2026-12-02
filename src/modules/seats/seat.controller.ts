import type { Request, Response } from "express";
import { createSeatSchema } from "./seat.validation";
import { getSeatByIdService } from "./seat.service";

const getSeatIdController = (req: Request, res: Response) => {
  const result = createSeatSchema.safeParse(req.body);
  if (result.error) {
    res.status(400).json({
      message: "Some Error has Occured",
      data: result.error.message,
    });
  }

  if (result.success) {
    const seat = getSeatByIdService(result.data.seatId);
    res.status(400).json({
      message: "data is fetched successfully",
      data: seat,
    });
  }
};
