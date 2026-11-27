import { lookupAddresses } from "../src/data/addressSearch.js";

export async function GET(request) {
  try {
    const query = new URL(request.url).searchParams.get("q") || "";
    return Response.json(await lookupAddresses(query));
  } catch {
    return Response.json([]);
  }
}
