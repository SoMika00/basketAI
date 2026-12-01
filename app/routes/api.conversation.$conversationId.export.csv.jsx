/*
 * API route for exporting a conversation transcript as CSV.
 * GET /api/conversation/:conversationId/export.csv
 */
import { json } from "@remix-run/node";
import { getConversationHistory } from "../db.server";

/**
 * Helper to generate CORS headers consistent with other API routes.
 */
function corsHeaders(request) {
  const origin = request.headers.get("Origin") || "*";
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Accept",
    "Access-Control-Max-Age": "86400",
  };
}

/**
 * Escapes a CSV field per RFC 4180.
 * Wraps the value in double quotes when it contains a comma, quote, or newline,
 * and doubles any embedded double quotes.
 *
 * @param {string} value - The raw field value
 * @returns {string} The escaped CSV field
 */
function escapeCsvField(value) {
  const str = value == null ? "" : String(value);
  if (/[,"\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Loader function for GET requests and OPTIONS preflight.
 */
export async function loader({ request, params }) {
  // Handle CORS preflight
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(request) });
  }

  const { conversationId } = params;

  if (!conversationId) {
    return json(
      { error: "Missing conversationId parameter" },
      { status: 400, headers: corsHeaders(request) }
    );
  }

  try {
    const url = new URL(request.url);
    const download = url.searchParams.get("download") === "1";

    const messages = await getConversationHistory(conversationId);

    const header = ["role", "content", "created_at"];
    const rows = messages.map((message) => [
      message.role,
      message.content,
      new Date(message.createdAt).toISOString(),
    ]);

    const csv = [header, ...rows]
      .map((row) => row.map(escapeCsvField).join(","))
      .join("\n");

    const headers = {
      ...corsHeaders(request),
      "Content-Type": "text/csv; charset=utf-8",
    };

    if (download) {
      headers["Content-Disposition"] = `attachment; filename="conversation-${conversationId}.csv"`;
    }

    return new Response(csv, { status: 200, headers });
  } catch (error) {
    console.error("Error exporting conversation CSV:", error);
    return json(
      { error: "Failed to export conversation CSV" },
      { status: 500, headers: corsHeaders(request) }
    );
  }
}

export const action = async ({ request }) => {
  // Disallow non-GET methods except OPTIONS handled above.
  return new Response(JSON.stringify({ error: "Method not allowed" }), {
    status: 405,
    headers: { "Content-Type": "application/json", ...corsHeaders(request) },
  });
};

export default function ConversationExportCsvRoute() {
  // This route is API only; no UI component needed.
  return null;
}
