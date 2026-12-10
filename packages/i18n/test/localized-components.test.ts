import 'reflect-metadata';
import {
  Button,
  ButtonService,
  COMPONENT_METADATA_KEYS,
  Embed,
  EmbedField,
  EmbedWhen,
  LinkButton,
  ModalChoice,
  ModalComponent,
  ModalInput,
  ModalRadioGroup,
  SelectOption,
  SelectService,
  StringSelect,
  V2Container,
  V2Row,
  V2Section,
  V2Service,
  splitCustomId,
  type SpraxiumContext,
  type V2ChildDef,
  type V2TextDisplayConfig,
} from '@spraxium/components';
import { MessageFlags } from 'discord.js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { buildLocalizedButton } from '../src/components/button.localized';
import { ComponentsRuntime } from '../src/components/components-runtime';
import { buildLocalizedEmbed } from '../src/components/embed.localized';
import { buildLocalizedModal, resolveModalI18n } from '../src/components/modal.localized';
import { buildLocalizedSelect, resolveSelectI18n } from '../src/components/select.localized';
import { buildLocalizedV2 } from '../src/components/v2.localized';
import { LocaleRegistry } from '../src/registry/locale-registry';

function createContext(id: string): SpraxiumContext<unknown> {
  return {
    id,
    data: {},
    set: async () => {},
    get: async () => undefined,
    delete: async () => {},
  } as unknown as SpraxiumContext<unknown>;
}

describe('Localized component builders', () => {
  const originalRuntime = ComponentsRuntime.getLoaded();

  afterEach(() => {
    ComponentsRuntime.setModule(originalRuntime);
    LocaleRegistry.reset();
    vi.restoreAllMocks();
  });

  it('throws an actionable error when optional @spraxium/components peer is unavailable', async () => {
    ComponentsRuntime.setModule(null);

    class Dummy {}

    expect(() => buildLocalizedButton({ input: Dummy, locale: 'en-US' })).toThrow(/@spraxium\/components/);
    await expect(buildLocalizedSelect({ selectClass: Dummy, locale: 'en-US' })).rejects.toThrow(
      /@spraxium\/components/,
    );
    expect(() => buildLocalizedModal({ modalClass: Dummy, locale: 'en-US' })).toThrow(
      /@spraxium\/components/,
    );
    expect(() => buildLocalizedEmbed({ embedClass: Dummy, locale: 'en-US' })).toThrow(
      /@spraxium\/components/,
    );
    await expect(
      buildLocalizedV2({
        containerClass: Dummy,
        locale: 'en-US',
        v2Service: new V2Service(new ButtonService(), new SelectService()),
      }),
    ).rejects.toThrow(/@spraxium\/components/);

    expect(resolveSelectI18n({ placeholder: 'missing' }, 'en-US')).toEqual({});
    expect(resolveModalI18n({ title: 'missing' }, 'en-US')).toEqual({});
  });

  it('buildLocalizedButton resolves fallbackLocales, uses ~ctx: format, ignores link buttons, and guards length', () => {
    LocaleRegistry.initialize('en-US', {
      'en-US': { buttons: { confirm: 'Confirm', empty: '' } },
      'pt-BR': { buttons: { confirm: 'Confirmar' } },
      'pt-PT': { buttons: { other: 'Outro' } },
    });
    LocaleRegistry.setFallbackLocales({ 'pt-PT': ['pt-BR'] });

    @Button({
      customId: 'confirm_btn',
      label: 'Fallback Label',
      style: 'success',
      i18n: { label: 'buttons.confirm' },
    })
    class ConfirmButton {}

    @Button({
      customId: 'empty_btn',
      label: 'Static Label',
      i18n: { label: 'buttons.empty' },
    })
    class EmptyTranslationButton {}

    @LinkButton({
      url: 'https://spraxium.com',
      label: 'Docs',
    })
    class DocsButton {}

    const row = buildLocalizedButton({
      input: [ConfirmButton, EmptyTranslationButton, DocsButton],
      locale: 'pt-PT',
      context: createContext('flow-123'),
    });

    const components = row.toJSON().components;
    expect(components).toHaveLength(3);

    const first = components[0] as unknown as { label?: string; custom_id?: string };
    expect(first.label).toBe('Confirmar');
    expect(first.custom_id).toBe('confirm_btn~ctx:flow-123');
    expect(splitCustomId(first.custom_id ?? '')).toEqual({
      baseId: 'confirm_btn',
      contextId: 'flow-123',
      payloadId: undefined,
      inlineParams: undefined,
    });

    const second = components[1] as unknown as { label?: string };
    expect(second.label).toBe('Static Label');

    const third = components[2] as unknown as { url?: string; custom_id?: string };
    expect(third.url).toBe('https://spraxium.com');
    expect(third.custom_id).toBeUndefined();

    expect(() =>
      buildLocalizedButton({
        input: ConfirmButton,
        locale: 'en-US',
        context: createContext('x'.repeat(95)),
      }),
    ).toThrow(/100-character limit/);
  });

  it('buildLocalizedSelect localizes dynamicOptions, encodes ~ctx:, and omits missing placeholder in resolveSelectI18n', async () => {
    LocaleRegistry.initialize('en-US', {
      'en-US': {
        select: { placeholder: 'Pick one', optLabel: 'Option A', optDesc: 'Description A' },
      },
      'pt-BR': {
        select: { placeholder: 'Escolha um', optLabel: 'Opção A', optDesc: 'Descrição A' },
      },
    });

    expect(resolveSelectI18n({ placeholder: 'missing.key' }, 'pt-BR')).toEqual({});
    expect('placeholder' in resolveSelectI18n({ placeholder: 'missing.key' }, 'pt-BR')).toBe(false);

    @StringSelect({
      customId: 'dyn_select',
      placeholder: 'Default',
      i18n: { placeholder: 'select.placeholder' },
      dynamicOptions: async () => [
        {
          label: 'Static A',
          value: 'a',
          description: 'Static Desc',
          i18n: { label: 'select.optLabel', description: 'select.optDesc' },
        },
      ],
    })
    class DynamicLocalizedSelect {}

    const row = await buildLocalizedSelect({
      selectClass: DynamicLocalizedSelect,
      locale: 'pt-BR',
      data: { userId: '1' },
      context: createContext('ctx-9'),
    });

    const selectJson = row.toJSON().components[0] as unknown as {
      custom_id: string;
      placeholder?: string;
      options: Array<{ label: string; description?: string; value: string }>;
    };

    expect(selectJson.custom_id).toBe('dyn_select~ctx:ctx-9');
    expect(selectJson.placeholder).toBe('Escolha um');
    expect(selectJson.options).toEqual([{ label: 'Opção A', value: 'a', description: 'Descrição A' }]);
  });

  it('buildLocalizedModal supports inherited @ModalComponent metadata and omits missing title in resolveModalI18n', () => {
    LocaleRegistry.initialize('en-US', {
      'en-US': { modal: { title: 'Feedback', name: 'Name', choiceA: 'Choice A', choiceB: 'Choice B' } },
      'pt-BR': { modal: { title: 'Avaliação', name: 'Nome', choiceA: 'Escolha A', choiceB: 'Escolha B' } },
    });

    expect(resolveModalI18n({ title: 'missing.key' }, 'pt-BR')).toEqual({});
    expect('title' in resolveModalI18n({ title: 'missing.key' }, 'pt-BR')).toBe(false);

    @ModalComponent({ id: 'feedback', title: 'Fallback', i18n: { title: 'modal.title' } })
    class BaseFeedbackModal {
      @ModalInput({ label: 'Fallback Name', i18n: { label: 'modal.name' } })
      name!: string;

      @ModalRadioGroup({ label: 'Rating' })
      @ModalChoice({ label: 'Fallback Choice', value: 'a', i18n: { label: 'modal.choiceA' } })
      @ModalChoice({ label: 'Fallback Choice B', value: 'b', i18n: { label: 'modal.choiceB' } })
      rating!: string;
    }

    class ChildFeedbackModal extends BaseFeedbackModal {}

    const modal = buildLocalizedModal({ modalClass: ChildFeedbackModal, locale: 'pt-BR' });
    const json = modal.toJSON();

    expect(json.title).toBe('Avaliação');
    expect(JSON.stringify(json)).toContain('Nome');
    expect(JSON.stringify(json)).toContain('Escolha A');
    expect(JSON.stringify(json)).toContain('Escolha B');
  });

  it('buildLocalizedEmbed preserves author/footer icon_url, avoids field index drift, and evaluates @EmbedWhen once', () => {
    LocaleRegistry.initialize('en-US', {
      'en-US': {
        embed: {
          title: 'Stats',
          author: 'Bot Author',
          footer: 'Bot Footer',
          fieldTwo: 'Second Field',
        },
      },
      'pt-BR': {
        embed: {
          title: 'Estatísticas',
          author: 'Autor do Bot',
          footer: 'Rodapé do Bot',
          fieldTwo: 'Segundo Campo',
        },
      },
    });

    const whenSpy = vi.fn(() => true);

    @Embed({
      title: 'Fallback Title',
      description: (d: unknown) => `Dynamic ${(d as { count: number }).count}`,
      author: {
        name: 'Fallback Author',
        iconUrl: 'https://example.com/author.png',
        url: 'https://example.com',
      },
      footer: {
        text: 'Fallback Footer',
        iconUrl: 'https://example.com/footer.png',
      },
      i18n: {
        title: 'embed.title',
        description: 'embed.title',
        authorName: 'embed.author',
        footerText: 'embed.footer',
      },
    })
    class StatsEmbed {
      @EmbedField<{ reason: string }>({ name: 'Reason', value: (d) => d.reason })
      reason!: never;

      @EmbedWhen(whenSpy)
      @EmbedField({
        name: 'Fallback Second',
        value: 'Static Value',
        i18n: { name: 'embed.fieldTwo' },
      })
      second!: never;
    }

    const embed = buildLocalizedEmbed({
      embedClass: StatsEmbed,
      locale: 'pt-BR',
      data: { count: 7, reason: '' },
    });

    expect(embed.data.title).toBe('Estatísticas');
    expect(embed.data.description).toBe('Dynamic 7');
    expect(embed.data.author).toEqual({
      name: 'Autor do Bot',
      icon_url: 'https://example.com/author.png',
      url: 'https://example.com',
    });
    expect(embed.data.footer).toEqual({
      text: 'Rodapé do Bot',
      icon_url: 'https://example.com/footer.png',
    });
    expect(embed.data.fields).toHaveLength(1);
    expect(embed.data.fields?.[0]).toMatchObject({
      name: 'Segundo Campo',
      value: 'Static Value',
    });
    expect(whenSpy).toHaveBeenCalledTimes(1);
  });

  it('buildLocalizedV2 works asynchronously with real V2Service without mutating shared metadata', async () => {
    LocaleRegistry.initialize('en-US', {
      'en-US': {
        v2: {
          text: 'Hello V2',
          section: 'Section EN',
          btn: 'Click EN',
          selectPlaceholder: 'Select EN',
          selectOpt: 'Opt EN',
        },
      },
      'pt-BR': {
        v2: {
          text: 'Olá V2',
          section: 'Seção PT',
          btn: 'Clique PT',
          selectPlaceholder: 'Selecione PT',
          selectOpt: 'Opção PT',
        },
      },
    });

    @Button({
      customId: 'v2_btn',
      label: 'Static Btn',
      i18n: { label: 'v2.btn' },
    })
    class V2ActionButton {}

    @StringSelect({
      customId: 'v2_select',
      placeholder: 'Static Select',
      i18n: { placeholder: 'v2.selectPlaceholder' },
    })
    @SelectOption({
      label: 'Static Opt',
      value: 'opt1',
      i18n: { label: 'v2.selectOpt' },
    })
    class V2LocalizedSelect {}

    @V2Container({ accentColor: '#5865f2' })
    class LocalizedPanel {
      @V2Section({
        text: 'Static Section',
        button: V2ActionButton,
        i18n: { text: 'v2.section' },
      })
      section!: never;

      @V2Row({ components: [V2LocalizedSelect] })
      selectRow!: never;
    }

    const existingChildren =
      (Reflect.getMetadata(COMPONENT_METADATA_KEYS.V2_CHILDREN, LocalizedPanel) as
        | Array<V2ChildDef>
        | undefined) ?? [];
    existingChildren.unshift({
      type: 'textDisplay',
      propertyKey: 'intro',
      order: -1,
      config: { content: 'Static Intro', i18n: { content: 'v2.text' } } as V2TextDisplayConfig,
    });
    Reflect.defineMetadata(COMPONENT_METADATA_KEYS.V2_CHILDREN, existingChildren, LocalizedPanel);

    const v2Service = new V2Service(new ButtonService(), new SelectService());

    const [ptReply, enReply] = await Promise.all([
      buildLocalizedV2({
        containerClass: LocalizedPanel,
        locale: 'pt-BR',
        v2Service,
        context: createContext('v2-ctx'),
      }),
      buildLocalizedV2({
        containerClass: LocalizedPanel,
        locale: 'en-US',
        v2Service,
        context: createContext('v2-ctx'),
      }),
    ]);

    expect(ptReply.flags).toBe(MessageFlags.IsComponentsV2);
    const ptSerialized = JSON.stringify(ptReply.components[0].toJSON());
    const enSerialized = JSON.stringify(enReply.components[0].toJSON());

    expect(ptSerialized).toContain('Olá V2');
    expect(ptSerialized).toContain('Seção PT');
    expect(ptSerialized).toContain('Clique PT');
    expect(ptSerialized).toContain('Selecione PT');
    expect(ptSerialized).toContain('Opção PT');
    expect(ptSerialized).toContain('v2_btn~ctx:v2-ctx');

    expect(enSerialized).toContain('Hello V2');
    expect(enSerialized).toContain('Section EN');
    expect(enSerialized).toContain('Click EN');
    expect(enSerialized).toContain('Select EN');
    expect(enSerialized).toContain('Opt EN');

    const originalChildren = Reflect.getMetadata(
      COMPONENT_METADATA_KEYS.V2_CHILDREN,
      LocalizedPanel,
    ) as Array<{ type: string; config: { text?: string; content?: string } }>;
    expect(originalChildren.find((c) => c.type === 'section')?.config.text).toBe('Static Section');
    expect(originalChildren.find((c) => c.type === 'textDisplay')?.config.content).toBe('Static Intro');
  });
});
