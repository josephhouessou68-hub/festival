const { handleApi } = require("../lib/api");

module.exports = async function handler(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  if (url.pathname === "/api" || url.pathname === "/api/index") {
    const rewrittenPath = url.searchParams.get("path");
    if (rewrittenPath) {
      url.pathname = `/api/${rewrittenPath.replace(/^\/+/, "")}`;
      url.search = "";
    }
  }

  await handleApi(req, res, url);
};
