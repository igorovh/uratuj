// Opens the game in working mode (?roboczy): pick several songs per year for the shortened list.
// Every change goes to src/data/short-list.json through the /api/curate dev endpoint.
import { createServer } from "vite";

const port = Number(process.env.PORT ?? 3026);
const server = await createServer({
  server: {
    port,
    strictPort: true,
    open: process.env.CURATE_NO_OPEN ? undefined : "/?roboczy",
  },
});
await server.listen();
console.log(`Tryb roboczy: http://localhost:${port}/?roboczy`);
console.log("Ctrl+C kończy. Wybór zapisuje się w src/data/short-list.json.");
