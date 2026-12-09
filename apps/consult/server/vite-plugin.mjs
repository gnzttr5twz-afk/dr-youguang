export function clinicApi() {
  return {
    name: "clinic-api",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const pathname = req.url?.split("?")[0] ?? "";
        if (!pathname.startsWith("/api/")) return next();
        try {
          const { handle } = await import("./handler.mjs");
          await handle(req, res);
        } catch {
          res.statusCode = 500;
          res.setHeader("content-type", "application/json; charset=utf-8");
          res.end(JSON.stringify({ ok: false, error: "server_error" }));
        }
      });
    },
  };
}
