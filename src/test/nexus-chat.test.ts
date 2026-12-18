import { describe, expect, it } from "vitest";

import {
  cleanModelText,
  isExpectedFreeTextModel,
  NEXUS_MODEL_ID,
  nexusChatInputSchema,
  redactPersonalData,
  selectOfficialSources,
  stripUnverifiedLinks,
} from "@/lib/nexus-chat";

describe("NEXUS chat input", () => {
  it("requires informed consent before sending a question", () => {
    const input = { consent: false, messages: [{ role: "user", content: "¿Qué es un cirro?" }] };
    expect(nexusChatInputSchema.safeParse(input).success).toBe(false);
    expect(nexusChatInputSchema.safeParse({ ...input, consent: true }).success).toBe(true);
  });

  it("requires the final message to be the user's question", () => {
    const result = nexusChatInputSchema.safeParse({
      consent: true,
      messages: [{ role: "assistant", content: "Las nubes son..." }],
    });
    expect(result.success).toBe(false);
  });
});

describe("privacy before OpenRouter", () => {
  it("redacts contact details, credentials and identification numbers", () => {
    const result = redactPersonalData(
      "Mi correo es ana@example.com, teléfono +57 301 555 8899, documento 123456789 y contraseña: secreto123",
    );
    expect(result).not.toContain("ana@example.com");
    expect(result).not.toContain("301 555 8899");
    expect(result).not.toContain("123456789");
    expect(result).not.toContain("secreto123");
  });

  it("separates irrelevant sensitive attributes from the prompt", () => {
    expect(redactPersonalData("Soy mujer y mi nacionalidad es colombiana")).not.toContain("colombiana");
    expect(redactPersonalData("Soy mujer y mi nacionalidad es colombiana")).not.toContain("mujer");
  });
});

describe("verified model and references", () => {
  const catalogModel = {
    id: NEXUS_MODEL_ID,
    pricing: { prompt: "0", completion: "0" },
    architecture: { inputModalities: ["text"], outputModalities: ["text"] },
  };

  it("accepts only the exact free NVIDIA text model", () => {
    expect(isExpectedFreeTextModel(catalogModel)).toBe(true);
    expect(isExpectedFreeTextModel({ ...catalogModel, id: "openai/other:free" })).toBe(false);
    expect(isExpectedFreeTextModel({ ...catalogModel, pricing: { prompt: "0.001", completion: "0" } })).toBe(false);
  });

  it("uses real official references for cloud questions and none for unrelated text", () => {
    const sources = selectOfficialSources("¿Por qué las nubes son blancas?");
    expect(sources[0]?.url).toBe("https://weather.metoffice.gov.uk/learn-about/weather/types-of-weather/clouds/why-are-clouds-white");
    expect(selectOfficialSources("Cuéntame un chiste")).toEqual([]);
  });

  it("removes links invented by the model", () => {
    expect(stripUnverifiedLinks("Fuente: https://inventada.example/nube")).not.toContain("inventada.example");
    expect(stripUnverifiedLinks("[Atlas](https://inventada.example)")).toBe("Atlas");
  });

  it("presents model markdown as clean readable text", () => {
    expect(cleanModelText("## Nubes\nLas **nubes** dispersan `toda` la luz.")).toBe("Nubes\nLas nubes dispersan toda la luz.");
  });
});
