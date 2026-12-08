import { afterEach, describe, expect, it } from 'vitest';

import { buildChoiceLocalizations, buildSlashLocalizations } from '../src/helpers/slash-localizations';
import { LocaleRegistry } from '../src/registry/locale-registry';
import { PluralResolver } from '../src/resolvers/plural-resolver';
import { I18nService } from '../src/service/i18n.service';
import { MemoryStore } from '../src/stores/memory.store';

describe('I18n fallback locales', () => {
  afterEach(() => {
    LocaleRegistry.reset();
    PluralResolver.reset();
  });

  it('looks up the requested locale, configured alternatives, and then the default', () => {
    LocaleRegistry.initialize('en-US', {
      'en-US': { title: 'Title', action: 'Save', defaultOnly: 'Default' },
      'pt-BR': { title: 'Título', action: 'Salvar' },
      'pt-PT': { title: 'Título em Portugal' },
    });
    const service = new I18nService();
    service.bind(new MemoryStore(), { 'pt-PT': ['pt-XX', 'pt-BR'] });

    expect(service.t('title', 'pt-PT')).toBe('Título em Portugal');
    expect(service.t('action', 'pt-PT')).toBe('Salvar');
    expect(service.t('defaultOnly', 'pt-PT')).toBe('Default');
    expect(service.t('missing', 'pt-PT')).toBe('missing');
  });

  it('uses the plural rules of the locale that contains the translated key', () => {
    LocaleRegistry.initialize('en-US', {
      'en-US': { files_other: '{{count}} files' },
      fr: { files_one: '{{count}} fichier', files_other: '{{count}} fichiers' },
    });
    const service = new I18nService();
    service.bind(new MemoryStore(), { 'en-GB': ['fr'] });

    expect(service.tp('files', 'en-GB', 0)).toBe('0 fichier');
    expect(service.tp('files', 'en-CA', 0)).toBe('0 files');
  });

  it('handles Object.prototype property names safely in locale lookups', () => {
    LocaleRegistry.initialize('en-US', {
      'en-US': { title: 'Title', files_one: '1 file', files_other: '{{count}} files' },
    });
    const service = new I18nService();
    service.bind(new MemoryStore(), { 'pt-PT': ['pt-BR'] });

    expect(service.t('title', 'toString')).toBe('Title');
    expect(service.t('title', 'constructor')).toBe('Title');
    expect(service.t('title', '__proto__')).toBe('Title');
    expect(service.tp('files', 'toString', 2)).toBe('2 files');
  });

  it('resolves user and guild preferences for fallback-alias locales without dedicated files', async () => {
    LocaleRegistry.initialize('en-US', {
      'en-US': { greeting: 'Hello' },
      'pt-BR': { greeting: 'Olá' },
    });
    LocaleRegistry.setFallbackLocales({ 'pt-PT': ['pt-BR'] });

    const store = new MemoryStore();
    const service = new I18nService();
    service.bind(store, { 'pt-PT': ['pt-BR'] });

    await service.setUserLocale('u1', 'pt-PT');

    expect(await service.resolveLocale('u1')).toBe('pt-PT');
    expect(await service.getUserLocale('u1')).toBe('pt-PT');
    expect(await service.tUser('u1', 'greeting')).toBe('Olá');
  });

  it('includes fallback-aliased locales in slash and choice localizations without emitting unrelated defaults', () => {
    LocaleRegistry.initialize('en-US', {
      'en-US': {
        commands: {
          ping: { name: 'ping', description: 'Check latency' },
          choice: 'English',
        },
      },
      'es-ES': {
        commands: {
          ping: { name: 'latencia', description: 'Ver latencia' },
          choice: 'Español',
        },
      },
    });
    LocaleRegistry.setFallbackLocales({ 'es-419': ['es-ES'] });

    const slash = buildSlashLocalizations({
      name: 'commands.ping.name',
      description: 'commands.ping.description',
    });

    expect(slash.name_localizations).toEqual({
      'es-ES': 'latencia',
      'es-419': 'latencia',
    });
    expect(slash.description_localizations).toEqual({
      'es-ES': 'Ver latencia',
      'es-419': 'Ver latencia',
    });
    expect(slash.name_localizations['en-US']).toBeUndefined();
    expect(slash.name_localizations.fr).toBeUndefined();

    expect(buildChoiceLocalizations('commands.choice')).toEqual({
      'es-ES': 'Español',
      'es-419': 'Español',
    });
  });
});
