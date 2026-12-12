// Filename: api-routes.js
// Initialize express router
import express from 'express';
import path from "path"
import { settings } from "../config/settings.js"
let dashboardRouter = express.Router();


// Route /assets to static files
dashboardRouter.use('/assets', express.static(path.resolve("Blockly-for-Dwenguino", "dashboards", "assets" )))


// Every other path under /dashboard is a page of the dashboard app, which routes on the client.
dashboardRouter.get("/{*splat}", (req, res) => {
  res.render("dashboard.ejs", {
    base_url: settings.serverUrl,
    classroom: settings.classroomFeatures,
  });
});



export default dashboardRouter;
