import { NextResponse, type NextRequest } from "next/server";

// AI training crawlers: refused at the door. Same list as the
// Disallow group in app/robots.txt (minus Google-Extended and
// Applebot-Extended, which are robots.txt tokens, not crawlers).
// robots.txt asks; this enforces. Search engines and AI tools that
// answer a question and link back (OAI-SearchBot, ChatGPT-User,
// PerplexityBot, Claude-User, Googlebot...) are not on the list.
//
// The matcher only invokes this proxy when the user agent names one
// of these crawlers, so ordinary readers never run it.
const TRAINING_BOTS =
  /GPTBot|ClaudeBot|anthropic-ai|CCBot|meta-externalagent|FacebookBot|Bytespider|Amazonbot|cohere-ai|cohere-training-data-crawler|AI2Bot|Diffbot|ImagesiftBot|Omgilibot|Timpibot/i;

export function proxy(request: NextRequest) {
  const ua = request.headers.get("user-agent") ?? "";
  if (TRAINING_BOTS.test(ua) && request.nextUrl.pathname !== "/robots.txt") {
    return new NextResponse("AI training on this site is not permitted. See /robots.txt.\n", {
      status: 403,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    {
      source: "/:path*",
      has: [
        {
          type: "header",
          key: "user-agent",
          value:
            ".*(GPTBot|ClaudeBot|anthropic-ai|CCBot|meta-externalagent|FacebookBot|Bytespider|Amazonbot|cohere-ai|cohere-training-data-crawler|AI2Bot|Diffbot|ImagesiftBot|Omgilibot|Timpibot).*",
        },
      ],
    },
  ],
};
