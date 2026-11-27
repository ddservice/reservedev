import type { OptionalAiEnricher } from '@reserve/contracts';

class NoopAiEnricher implements OptionalAiEnricher {
  public readonly provider = 'none' as const;

  async classifyListingTitle(): Promise<null> {
    return null;
  }
}

export function getOptionalAiEnricher(): OptionalAiEnricher {
  // Runtime AI is strictly optional and disabled by default (AI_PROVIDER=none).
  return new NoopAiEnricher();
}
