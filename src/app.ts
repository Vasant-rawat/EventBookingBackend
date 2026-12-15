import express from "express";
import userRoutes from "./modules/users/user.routes";
import eventRoutes from "./modules/events/events.routes";
import venueRoutes from "./modules/venue/venue.routes";
import ticketRoutes from "./modules/tickets/ticket.route"
const app = express();

app.set("view engine","ejs");

app.use(express.json());

app.use("/api/v1/user", userRoutes);
app.use("/api/v1/events", eventRoutes);

app.use("/api/v1/venues", venueRoutes);
app.use("/api/v1/ticket", ticketRoutes);

export default app;
