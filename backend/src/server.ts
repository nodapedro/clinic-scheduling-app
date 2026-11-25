import "dotenv/config";
import express from "express";
import helmet from "helmet";

const app = express();

app.disable("x-powered-by");

app.use(helmet());
app.use(express.json({ limit: "20kb" }));

app.get("/api/health", (_request, response) => {
  response.status(200).json({
    status: "ok",
    service: "clinic-scheduling-api",
    timestamp: new Date().toISOString(),
  });
});

const port = Number(process.env.PORT ?? 3000);

app.listen(port, () => {
  console.info(`API listening at http://localhost:${port}`);
});
