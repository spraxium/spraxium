import { afterEach, describe, expect, it } from 'vitest';

import { LocaleRegistry } from '../src/registry/locale-registry';
import { I18nService } from '../src/service/i18n.service';
import { MemoryStore } from '../src/stores/memory.store';

describe('I18n fallback locales', () => {
  afterEach(() => LocaleRegistry.reset());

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
});
