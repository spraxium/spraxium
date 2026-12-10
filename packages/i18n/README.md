# @spraxium/i18n

`@spraxium/i18n` provides an internationalization plugin for Spraxium bots. JSON translation files are organized by reference and locale code, loaded from disk by `ReferenceLoader`, and flattened into `LocaleRegistry` at boot. User and guild locale preferences are stored in `MemoryStore` by default or in any custom `I18nStore` registered through `I18nStoreRegistry`. `I18nService` resolves translations synchronously (`t`, `tp`) or per user/guild (`tUser`, `tpUser`), handles `{{variable}}` interpolation, respects `fallbackLocales`, and delegates plural selection to `Intl.PluralRules` or custom `pluralRules`.

The package also provides Discord localization helpers (`buildSlashLocalizations`, `buildOptionLocalizations`, `buildChoiceLocalizations`) and optional `@spraxium/components` localization builders (`buildLocalizedButton`, `buildLocalizedSelect`, `buildLocalizedModal`, `buildLocalizedEmbed`, `buildLocalizedV2`).

## Installation

```bash
npm install @spraxium/i18n
```

## Usage

```typescript
import { Injectable } from '@spraxium/common';
import { I18nService } from '@spraxium/i18n';

@Injectable()
export class GreetService {
  constructor(private readonly i18n: I18nService) {}

  greet(locale: string, name: string): string {
    return this.i18n.t('commands.greet.hello', locale, { name });
  }
}
```

`locales/commands/en-US.json`:

```json
{
  "greet": {
    "hello": "Hello, {{name}}!"
  }
}
```

```typescript
// spraxium.config.ts: i18n config lives here, not in the module import
import { defineConfig } from '@spraxium/core';

export default defineConfig({
  plugins: {
    '@spraxium/i18n': {
      defaultLocale: 'en-US',
      references: [{ name: 'commands', path: './locales/commands' }],
      fallbackLocales: {
        'pt-PT': ['pt-BR'],
      },
    },
  },
});
```

## Links

[npm](https://www.npmjs.com/package/@spraxium/i18n) · [GitHub](https://github.com/spraxium/spraxium) · [Discord Locales](https://discord.com/developers/docs/reference#locales) · [i18n Guide](https://spraxium.com/en/guide/i18n-overview)

## License

Apache 2.0
