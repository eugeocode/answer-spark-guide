import { createServerFn } from "@tanstack/react-start";
import { getRequestIP } from "@tanstack/react-start/server";

import { nexusChatInputSchema } from "./nexus-chat";

export const askNexusQuestion = createServerFn({ method: "POST" })
  .inputValidator((data) => nexusChatInputSchema.parse(data))
  .handler(async ({ data }) => {
    const { generateNexusReply } = await import("./nexus-chat.server");
    return generateNexusReply(data, process.env["OPENROUTER_API_KEY"], getRequestIP() ?? "anonymous");
  });
